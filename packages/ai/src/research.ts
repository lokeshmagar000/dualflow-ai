/**
 * Step 1: research a topic on the web, then turn the notes into
 * (a) a list of checked facts with sources and
 * (b) one shared visual plan that BOTH language videos will use.
 */
import { z } from "zod/v4";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type Anthropic from "@anthropic-ai/sdk";
import { claude, currentModel, fallbackOptions, webSearchTool } from "./client";
import { claudeCost, type CostLine } from "./cost";
import { isMockAI, mockResearch } from "./mock";
import { claudeKeySet, geminiKeySet, withGeminiBackup } from "./provider";
import { askGemini, askGeminiJson, type GeminiResult } from "./gemini";
import { chapterPlanOn, contentRules, fullResearchStrict, hookShortsOn, NEUTRAL_RULES, onSubjectOn, personRulesOn, personShortsOn, pivotAndEndingRules, retentionRulesOn, shortFactsOn, subjectRulesOn, videoStyle } from "@dualflow/shared";
import { fetchPersonPack, fetchTopicPack, personPackNotes, type PersonPack } from "./person-facts";
import { fetchShortPack, shortPackNotes, usedPages, withRealLinks, type ShortPack } from "./short-facts";
import { subjectPlanRules } from "./subject-prompts";
import { personFromNotes } from "./topic-person";
import type { TopicSource } from "./politics";

export const ResearchSchema = z.object({
  summary: z.string().describe("3-5 sentence summary of what the video should explain"),
  facts: z
    .array(
      z.object({
        claim: z.string().describe("One clear, checkable fact in English"),
        sourceUrl: z.string().describe("URL of the page that supports the fact, or empty string"),
      }),
    )
    .describe("5-10 facts, each supported by a source"),
  visualPlan: z
    .array(
      z.object({
        purpose: z.enum(["hook", "point", "example", "open_loop", "payoff", "loop_back", "call_to_action"]),
        idea: z
          .string()
          .describe("The ONE thing the narrator says in this scene, as one short English sentence with the real fact or number"),
        visualQuery: z
          .string()
          .describe(
            "2-4 English words for stock footage that SHOWS what this scene says: a concrete thing a camera can film, e.g. 'yak walking snow', 'climbers on ice ridge'. Never abstract words, text, maps, charts or famous people",
          ),
        backupQuery: z
          .string()
          .describe("1-2 simpler English words for the same picture, used if nothing is found, e.g. 'yak', 'mountain climber'"),
        altQuery: z
          .string()
          .default("")
          .describe(
            "2-4 English words for a SECOND, different view of the SAME subject (shown when the line is long), e.g. visualQuery 'hydropower dam nepal' -> altQuery 'river water turbine'; 'everest snowy peak' -> 'himalaya aerial view'",
          ),
        newsPhoto: z
          .string()
          .default("")
          .describe(
            "ONLY when the scene is about a real event or a named public person (a meeting, a signing, a visit, a speech, a disaster): English search words for a REAL news photo of it, with full names and the place, e.g. 'Narendra Modi Nepal Prime Minister Hyderabad House'. Empty string for every other scene",
          ),
        mustShow: z
          .string()
          .default("")
          .describe(
            "In plain English, exactly what the picture MUST clearly show for this scene, specific enough to reject wrong pictures, e.g. 'the national flag of Nepal: two stacked crimson triangles with a blue border' or 'red rhododendron flowers'",
          ),
        proves: z
          .string()
          .default("")
          .describe("Only when the scene states a fact: that fact in 3-8 English words (the picture must prove it, e.g. 'only 100 rhinos were left' -> one lone rhino). Empty otherwise"),
        named: z
          .string()
          .optional()
          .describe(
            "Only when this sentence names ONE specific real place, river, lake, mountain, temple, festival, plant, animal or object that viewers must SEE: its exact English name, e.g. 'Kali Gandaki river', 'Rara Lake', 'Pashupatinath temple', 'red rhododendron flower'. Empty string otherwise",
          ),
        similar: z
          .string()
          .optional()
          .describe(
            "Only when 'named' is set: 2-4 English words for a SIMILAR real picture from the same country, used if no photo of the named thing exists, e.g. 'himalayan river gorge nepal'. Empty otherwise",
          ),
        shot: z
          .string()
          .default("")
          .describe(
            "The documentary shot this scene needs, ONE of: wide (establish the place), close (a face, an animal, a dramatic moment), macro (tiny details: eyes, fur, skin, insects), aerial (from above), underwater, tracking (follow something that moves), detail (an object), map (map or globe), archive (a real old photo, painting or document)",
          ),
      }),
    )
    .describe("Ordered scenes, one spoken idea each. Shorts: 5-9 scenes (as the plan rules say). Full videos (4-5 minutes): 45-60 scenes."),
  chapters: z
    .array(
      z.object({
        title: z.string().describe("2-5 English words naming this part, e.g. 'What was signed'"),
        firstScene: z.number().int().describe("Number of the first scene of this part (1, 2, 3...)"),
        lastScene: z.number().int().describe("Number of the last scene of this part"),
      }),
    )
    .default([])
    .describe("FULL VIDEOS only (shorts: empty): 4-6 parts in order, each 35-60 seconds, together covering every scene after the hook"),
  broll: z
    .array(
      z.object({
        query: z.string().describe("2-4 English words for stock footage, always naming the topic's place or subject, e.g. 'nepali people festival', 'kathmandu durbar square', 'nepal map'"),
        mustShow: z.string().describe("Plain English: what that picture must clearly show, e.g. 'Nepali people at a festival in Nepal'"),
      }),
    )
    .default([])
    .describe(
      "6-10 extra ON-TOPIC pictures, chosen as the picture rules in the prompt say. Used between the main pictures so the video never stays on one view",
    ),
  focus: z
    .string()
    .default("")
    .describe("The exact subject of the whole video in a few English words, e.g. 'Nepal\'s national flag'. Used to keep every picture on topic"),
  grade: z
    .string()
    .default("")
    .describe(
      "The documentary colour look for the whole video, ONE of: wildlife (animals, forests), ocean (sea, underwater), mountain (Himalaya, snow), sky (space, night sky), history (old times, kings, wars), culture (festivals, temples, food), city (towns, economy, modern life), science (anything else)",
    ),
  mood: z
    .string()
    .optional()
    .describe(
      "The ONE feeling of the whole story, for the voice and the music: mystery (a secret, something unknown or sacred), pride (a record, a hero, Nepal's achievement), wonder (a surprising, fun fact), calm (nature, beauty, quiet places), tension (danger, survival, a race against time), sad (a loss, something dying out)",
    ),
  thumbnailQuery: z
    .string()
    .describe(
      "Short English stock PHOTO search phrase for the thumbnail: the main subject of the video, striking and easy to recognise, e.g. 'mount everest summit sunrise'",
    ),
  subject: z
    .string()
    .default("")
    .describe(
      "The ONE thing a camera can film that the whole video is about, in plain English, e.g. 'Indian one-horned rhinoceros', 'Mount Everest', 'the national flag of Nepal'. For a comparison video name both sides: 'map of Nepal and Chile'",
    ),
  place: z
    .string()
    .optional()
    .describe(
      "Where the subject is, in English: the country and, when the story is about one area, that area, e.g. 'Khumbu region, Nepal', 'Chitwan, Nepal', 'Nepal'. Empty when the story is not about one country",
    ),
  people: z
    .string()
    .optional()
    .describe(
      "Only when the story is about a people, community, caste or ethnic group (Sherpa, Magar, Rai, Gurung, Tharu, Newar...) or the people of one country: who the people in the pictures must be, e.g. 'Sherpa people of Nepal', 'Magar people of Nepal'. Empty otherwise",
    ),
  heroShot: z
    .object({
      query: z.string().describe("2-5 English words for stock footage of the MOST striking real picture of the subject, e.g. 'rhino walking towards camera grass'"),
      mustShow: z.string().describe("Plain English: what that picture must clearly show, as the big main subject, e.g. 'a one-horned rhinoceros, large and close'"),
    })
    .default({ query: "", mustShow: "" })
    .describe("The opening picture (frame 1, under the hook) and the thumbnail picture: the most eye-catching real shot of the subject"),
  person: z
    .string()
    .optional()
    .describe(
      "Only when the whole video is about ONE real, named person (a climber, a leader, an artist...): their full name EXACTLY as the title of their English Wikipedia article, e.g. 'Kami Rita'. Empty string for every other video",
    ),
  hookMoments: z
    .array(
      z.object({
        hookScene: z.number().int().describe("The scene whose sentence is the strongest surprise: a number, a record or a comparison that makes people stop scrolling"),
        firstScene: z.number().int().describe("First scene of the short around it (the context that explains the hook)"),
        lastScene: z.number().int().describe("Last scene of that short: the payoff that answers the hook"),
        hookText: z.string().describe("The on-screen hook for this short, under 8 English words, number or comparison first, e.g. '32 times on top of Everest'"),
      }),
    )
    .optional()
    .describe("FULL VIDEOS only (shorts: empty): 3-5 moments that each become a short. Each short starts with its hook scene, then plays the rest in order"),
});
export type Research = z.infer<typeof ResearchSchema>;

const RESEARCH_SYSTEM = `You are the research desk for a Nepali + English educational video channel.
Find accurate, recent information. Prefer official, academic and established news sources.
Only keep facts you can support with a source. If sources disagree, say so in the summary.
Never invent statistics. Write every number exactly as the source gives it (with its unit and year).
Prefer scientific bodies, museums, universities, government and UN sources for science and history.`;

/** Rules for pictures, both styles. */
const PICTURE_RULES = `- "idea" must say the actual fact (with its number), not just "talk about the history".
- "visualQuery" must show exactly what that scene talks about, as something a camera can film.
  If the fact is abstract (a number, a date, a record), show the thing it is about:
  "Everest grows 4 mm a year" -> "everest snowy peak", not "growth" or "number".
- STAY ON THE TOPIC. When the video is about one country, place or thing, put its name in every
  visualQuery that shows it: "nepal flag" (never just "flag"), "kathmandu temple" (never just "temple").
  When a line talks about the whole world or all countries, show "world map" or "globe earth",
  never one random country's flag or city.
- SUBJECT FIRST: every scene's picture shows the SUBJECT of its own sentence, so viewers see what they hear.
  Hydropower -> "hydropower dam river"; heritage -> "kathmandu durbar square temple"; mountains -> "himalaya peaks";
  water -> "river water"; sea -> "ocean waves"; trade -> "cargo trucks border"; rail -> "railway train tracks".
  When the sentence is about a person or a meeting, show the place or thing it is about
  ("new delhi parliament", "nepal india border gate", "government building flags") - never an unrelated scene.
- "altQuery" is another view of the same subject (another angle or detail), never a different subject.
- "newsPhoto": for scenes about the real event or a named leader, words to find a REAL photo of it
  (full names + place or event). The video then shows that real photo instead of stock footage.
  Leave it empty for background or topic scenes (hydropower, mountains, trade...): they get stock video.
- Make it beautiful: prefer lively, cinematic shots (aerial views, moving water, golden light, busy streets)
  over plain or static ones, as long as they show the subject.
- "mustShow" names the subject of the sentence exactly; a picture check uses it to reject wrong pictures.
- VARIETY: the viewer must never watch the same thing for long. Also list "broll": 6-10 extra pictures
  around the subject (its people, places, daily life, culture, nature, a map), all clearly on the topic.
  Example for Nepal's flag: "nepali people holding flag", "kathmandu durbar square", "nepal map",
  "himalaya village nepal", "nepali festival dance". Never another country's things.
- Always prefer real places and real people. Never pictures of one object alone on a plain background.
- Stock sites have no famous people, logos or charts: never ask for them.
- Use different pictures for different scenes (no two scenes with the same visualQuery).
- CINEMATIC SHOT LIST (like a wildlife / history documentary): give every scene a "shot" type and mix them.
  Open a new place with a "wide" (or "aerial") shot, use "close" for faces, animals and dramatic moments,
  "macro" for tiny details (eyes, fur, skin, feathers, insects), "underwater" for sea life, "tracking" for
  movement, "map" when the line is about where something is, "archive" for real old photos or paintings.
  The "payoff" scene gets a "close" or "macro" shot. Never the same shot type more than twice in a row.
  Put the shot into the visualQuery when it helps the search ("snow leopard face close up", "himalaya aerial").
- ACCURACY OVER VIRAL: every picture must show the real thing (right species, right place, right era).
  Never ask for AI images, drawings or cartoons as a replacement for real footage.

`;

/**
 * SUBJECT RULES (owner, 2026-12-07; SUBJECT_RULES=off removes them): the pictures follow the
 * subject, the place and the people of the story. No foreign pictures in a Nepal story.
 */
const SUBJECT_PICTURE_RULES = `
THE SUBJECT, THE PLACE AND THE PEOPLE (most important; the owner rejects videos that break these):
- "place": where the story happens. A Nepal story shows ONLY Nepal: Nepali mountains, rivers, towns, temples, people.
  Put "nepal" (or the Nepali place name) in every visualQuery of a Nepal story. Never pictures from another country.
- "people": when the story is about a people group (Sherpa, Magar, Rai, Gurung, Tharu, Newar...), every person shown
  is from that group, in Nepal: "sherpa guide khumbu nepal", "magar village women nepal". NEVER foreign tourists or
  foreign climbers, unless the sentence is about them.
- A story about one famous place shows THAT place: an Everest story shows Mount Everest, its base camp, the Khumbu icefall
  and climbers ON Everest; never another mountain. A Pashupatinath story shows Pashupatinath.
- "named": when a sentence names one real thing ("the Kali Gandaki river", "Rara Lake", "rhododendron"), give its exact
  name, so the picture switches to THAT thing when the voice says it. "similar" = a similar real picture in the same
  country, for when no photo of the named thing exists ("himalayan river gorge nepal", never a river in another country).
`;

/** Older style: hook, facts, then a call to action at the end. */
const CLASSIC_PLAN_RULES = `How to build the visual plan (the pictures must match the words):
- Each scene is ONE spoken idea: one or two short sentences, about 4-7 seconds of speech.
- Scene 1 is the hook: the most surprising fact or a question. No greeting, no "in this video".
- Then the facts, one per scene, in an order that tells a little story. The last fact is the best "wow".
- The last scene is a short call to action (follow for more facts).
${PICTURE_RULES}`;

/**
 * Style V2: a story shape that keeps people watching (see the style guide):
 * hook -> first fact fast -> open loop -> facts -> payoff (the biggest wow) -> loop line.
 */
const V2_PLAN_RULES = `How to build the visual plan (the pictures must match the words). Shorts: 7-9 scenes, 30-45 seconds in total:
- Each scene is ONE spoken idea: one short sentence, about 3-5 seconds of speech.
- Scene 1 (purpose "hook"): ONE sentence under 10 words that opens a question the video answers later.
  Use one of these shapes: break a rule ("Every flag is a rectangle. Except one."), a shocking number,
  "you were told wrong", a hidden secret, "only one / the first", or a direct "why" question.
  Never give the answer in the hook. No greeting, no "in this video", no "did you know".
- Scene 2 (purpose "point"): the first fact, fast.
- One scene in the middle (purpose "open_loop") promises more: "But that's not even the strangest part."
- Then the other facts (purpose "point" or "example").
- The second-to-last scene (purpose "payoff") is the biggest surprise: save the best fact for here.
- The last scene (purpose "loop_back") ends the story so that it leads straight back into the hook
  when the video replays (e.g. hook "Every flag is a rectangle. Except one." -> last line
  "That's why it's the only flag on Earth that breaks the rule."). NO "like and follow", no goodbye.
${PICTURE_RULES}`;

/** V3 (and the fix list): the pictures follow the subject the whole time. */
const SUBJECT_PICTURES = `PICTURES FOLLOW THE SUBJECT (most important, our viewers left when the pictures showed other things):
- "subject" = the one filmable thing the video is about. The subject is on screen in almost every scene.
  A rhino video shows rhinos: a herd in Chitwan grass, a rhino walking, a mother and calf, a mud bath, the horn close up,
  rangers on patrol, Chitwan from above. Each scene takes the shot of the subject that fits what it says.
- A side word in a sentence never gets its own picture: "bigger than a football field" or "as heavy as a car" in a rhino
  video still shows a rhino. Only a real comparison video (Nepal vs Chile) shows both sides, because both ARE the subject.
- Every fact gets a PROOF picture ("proves"): "only 100 were left" -> one lone rhino; "poachers killed them for their horns" ->
  a rhino horn close up or rangers on patrol; "now there are 752" -> a big herd. Put the subject's name in every visualQuery.
- "heroShot": the single most striking real picture of the subject. It plays under the hook on frame 1 and is the thumbnail.
- "broll": 6-10 pictures of THE SUBJECT ITSELF in other moments (other angles, actions, places, its young, people with it),
  never "things around the topic". Example for rhinos: "rhino calf mother", "rhino mud bath", "rhinos grazing grassland",
  "rhino close up eye", "chitwan national park aerial", "elephant safari rhino".`;

/**
 * CONTENT RULES V3 (views report, 2026-12-04): the winners (rhino 100 -> 752, Nepal fits inside Chile)
 * said the big number in the FIRST second and showed the real subject the whole time.
 * Same story shape as Style V2, but the hook gives the shock at once, and the pictures follow the subject.
 */
const V3_PLAN_RULES = (seed: string) => `How to build the visual plan (the pictures must match the story). Shorts: 7-9 scenes, 30-45 seconds in total:
- Each scene is ONE spoken idea: one short sentence, about 3-5 seconds of speech.
- Scene 1 (purpose "hook"): ONE sentence under 8 words that says the BIG NUMBER or COMPARISON at once, in its first 4 words:
  "100 rhinos left. Now 752." / "Nepal fits inside Chile five times." / "8 of the 14 highest peaks: Nepal."
  The shock comes first; the "how?" or "why?" comes in the next scenes. No greeting, no "in this video", no "did you know".
- Scene 2 (purpose "point"): the "how is that possible?" question or the first fact, fast.
- One scene in the middle (purpose "open_loop") turns the story (see the rule below).
- Then the other facts (purpose "point" or "example").
- The second-to-last scene (purpose "payoff") is the biggest surprise.
- The last scene (purpose "loop_back") leads straight back into the hook, so the video loops. NO "like and follow", no goodbye.
${pivotAndEndingRules(seed)}
${PICTURE_RULES}
${SUBJECT_PICTURES}
`;

/**
 * FIX LIST (owner's analytics, 2026-12-10): ONE fact, ONE payoff, 25-30 seconds (was 38-40).
 * Hook (the surprise, in the first 2 seconds) > Why > Payoff > a question people answer in about 3 words.
 * The biggest drop was at 0:04-0:06, so scene 2 must already give something new. RETENTION_RULES=off = V3 shape.
 */
const RETENTION_PLAN_RULES = `How to build the visual plan (the pictures must match the story). Shorts: 5-7 scenes, 25-30 seconds in total.
ONE fact, ONE payoff: the whole video tells one surprising fact and why it is true. No second story, no side facts.
- Each scene is ONE spoken idea: one short sentence, about 3-5 seconds of speech.
- Scene 1 (purpose "hook"): ONE sentence under 8 words that SAYS THE SURPRISE at once, in its first 4 words:
  "9% of Earth's birds live here." / "3x deeper than the Grand Canyon." / "100 rhinos left. Now 752."
  NEVER start with "Discover", "Learn", "Meet", "Explore", "Here's", "Did you know", a greeting or the topic name.
- Scene 2 (purpose "point"): WHY or HOW, fast, with a new detail (viewers decide at second 4: no slow set-up, no repeat of the hook).
- 1-2 more scenes (purpose "point" or "example"): the rest of the why, one idea each.
- The second-to-last scene (purpose "payoff"): the payoff of THIS fact, the "wow" that answers the why.
- The last scene (purpose "loop_back"): ONE short question for the comments that people can answer in about 3 words
  ("Which one would you visit?", "Guess how many?", "Have you seen one?"). No "comment below", no "like and follow", no goodbye.
- No "open_loop" scene: the video is too short for it. NEVER write "But that's not even the strangest part", "but that's not all" or "but wait".
- At most 3 numbers in the whole short. Plain words a 12-year-old knows.
HERO / LEGEND STORY (a real person from Nepal, e.g. a Sherpa climber): the same 25-30 s, as Who > What makes them a legend > Payoff.
- Hook: the record, or the record compared with everyday life ("He has stood on top of the world more times than most people
  have flown in a plane."). Scene 2 (purpose "point"): who they are, in one line. 1-2 scenes: what makes them a legend
  (the record, a rescue, a first). "payoff": one strong line that lifts the whole people ("Everest is not conquered by boots.
  It is carried by Sherpas."). Last scene: the short question ("Who is your Himalayan hero?").
- Every claim about the person MUST come from a reliable source with its sourceUrl (official records, major news, Wikipedia
  with sources). Never round up or invent counts ("40+ climbs"); if a record was broken later, say "in 2019 he became ...".
- The "who" scene sets "newsPhoto" to the person's full name + what they are (e.g. "Mingma David Sherpa mountaineer"), so a REAL
  photo of them is found. Other scenes show the mountains, ridges, rope teams and camps of the story.
${PICTURE_RULES}
${SUBJECT_PICTURES}
`;

/**
 * NEWS / POLITICS story shape (overrides the hook and ending rules above).
 * Tested ideas: a curious "why?" question as the hook, then 3 clear parts, and a neutral question at the end.
 */
function NEWS_STORY_RULES(seriesName: string) {
  const news = /news/i.test(seriesName);
  return `NEWS VIDEO SHAPE (these override the hook, open loop and ending rules above). 7-9 scenes, 30-45 seconds:
- Scene 1 (purpose "hook"): a curious, neutral "why / what / how" question under 10 words that the video answers,
  e.g. "Why did Nepal's Prime Minister fly to Delhi this week?". No hype words ("shocking", "you won't believe").
${
  news
    ? `- Then 3 parts, in order: WHAT HAPPENED (who, what, where, when: 2-3 scenes, purpose "point"),
  WHY IT MATTERS (background and numbers from the facts: 2 scenes, purpose "example"; the strongest fact is purpose "payoff"),
  WHAT HAPPENS NEXT (only what official sources or the news say: 1 scene, purpose "point").`
    : `- Then "3 things you probably didn't know" about the topic: say "number one", "number two", "number three"
  (purpose "point", "example", and "payoff" for the third and most surprising one), each with its fact and date or number.`
}
- No "open_loop" scene.
- The last scene (purpose "loop_back") asks viewers ONE neutral question for the comments, with no opinion in it,
  e.g. "Which agreement should we explain next? Tell us in the comments."
- Pictures (visualQuery): real places and things only: "kathmandu city", "nepal parliament building singha durbar",
  "new delhi india gate", "nepal flag waving", "ballot box voting", "hydropower dam nepal". Never ask for a politician.`;
}

/**
 * FULL VIDEO (4-5 minutes, wide 16:9 for YouTube): the same picture rules, a longer story shape,
 * and CHAPTERS. Each chapter is one complete idea of 35-60 seconds, so it can also be cut out
 * of the full video as a short later (no new AI writing needed).
 */
const LONG_PLAN_RULES = `How to build the visual plan for a FULL VIDEO (4-5 minutes, about 600-700 spoken English words):
- 45-60 scenes. Each scene is ONE spoken idea: one or two short sentences, about 4-6 seconds of speech.
- Scene 1 (purpose "hook"): ONE curious sentence under 12 words that the video answers. No greeting, no "in this video".
- Scene 2 (purpose "point"): in one sentence, what the viewer will learn ("Here is what was agreed, and why it matters").
- Then 4-6 CHAPTERS ("chapters" list). Each chapter is 6-11 scenes (35-60 seconds) and is ONE complete idea that would
  make sense on its own as a short: its first scene opens the idea with a mini-hook, its last scene closes it.
  Give each chapter a 2-5 word title.
- Inside chapters use purposes "point" and "example"; the most surprising fact of the whole video is purpose "payoff".
- One scene in the first half (purpose "open_loop") promises something that comes later ("And the biggest number is still to come.").
- The last 1-2 scenes (purpose "call_to_action"): a one-line summary, then ONE neutral question for the comments
  and an invitation to subscribe. They are not part of any chapter.
- Every chapter has at least 3 facts with numbers, names, places or dates. Never repeat a fact.
- broll: 12-16 extra pictures (a long video needs more variety).
${PICTURE_RULES}`;

/**
 * FULL VIDEO V2 (owner, 2026-12-14; PERSON_RULES=off removes it): a video about one person shows
 * THAT person (real photos when their name is said) and their WORK, never stock "people".
 */
const PERSON_PLAN_RULES = `
A VIDEO ABOUT ONE REAL PERSON (viewers connect with a FACE; the owner rejects person videos without one):
- Set "person" to their name EXACTLY as the title of their English Wikipedia article (e.g. "Kami Rita").
- Set "newsPhoto" to that name ONLY (no other words) on: scene 1 or 2, the FIRST scene of every chapter, the "payoff" scene
  and the last scene. Their real photo shows there.
- NEVER put the person's name in visualQuery, altQuery, backupQuery, mustShow, broll or heroShot: stock sites have no real
  people. Show their WORK and WORLD instead: the routes, places, village, tools, events and records of the story
  ("khumbu icefall ladders nepal", "everest base camp tents", "thame village nepal", "oxygen bottles climbers").
- Use the person's LATEST record as of today, with its date (records change every year). Never an old count.
- Each chapter shows a different side of the story: who they are and where they come from, the record, how hard the work is,
  family and legacy.`;

/**
 * PERSON SHORTS (owner, 2026-12-16; PERSON_SHORTS=off removes it): a SHORT about one real person follows the
 * full-video person rules too: name them exactly (so their real photos are found), show their real photo on the
 * hook and the "who" line, and never put their name in a stock search.
 */
const PERSON_SHORT_RULES = `
A SHORT ABOUT ONE REAL PERSON (a hero / legend story; viewers connect with a FACE):
- Set "person" to their name EXACTLY as the title of their English Wikipedia article (e.g. "Kami Rita"). Empty when the
  short is about a place, an animal, a people or a thing (a short about "Sherpas" in general that tells ONE person's record
  IS about that person: set it).
- Set "newsPhoto" to that name ONLY (no other words) on scene 1 (the hook) and on the scene that says who they are.
  Their real photo shows there, and it is the thumbnail picture.
- NEVER put the person's name in visualQuery, altQuery, backupQuery, mustShow, broll or heroShot: stock sites have no real
  people. The other scenes show their WORK and WORLD (their village, the route, ridges, rope teams, camps).
- Use the person's LATEST record as of today, with its date (the newest dated headline). Never an old count.
- The facts list keeps every number the short will say, each with its sourceUrl.`;

/** FULL VIDEO V2 (HOOK_SHORTS=off removes it): the moments that become shorts, each starting with its hook. */
const HOOK_MOMENT_RULES = `
HOOK MOMENTS ("hookMoments", 3-5 of them; each becomes a vertical short cut from this video):
- hookScene = a scene INSIDE a chapter whose sentence alone makes people stop scrolling: the number, record or comparison
  comes in its first words. It must NAME the person or subject (never only "he", "she", "it", "this").
- firstScene..lastScene = 5-8 scenes (25-40 seconds) of ONE chapter around the hook that make sense on their own and END on
  the payoff that answers the hook. The hook scene is inside that range. The short plays the hook scene first, then the rest in order.
- Never the same hook scene twice. "hookText" = that hook for the screen, under 8 words, number first.`;

/**
 * FULL VIDEO V2 step 4 (CHAPTER_PLAN=off removes it): each chapter is planned like a documentary
 * sequence, with a MIX of pictures (the 2026-12-11 video showed "Mount Everest" 6 times and
 * almost no real photos), and numbers the graphics can show.
 */
const CHAPTER_VISUAL_RULES = `
PICTURE PLAN FOR EACH CHAPTER (plan it like a documentary sequence):
- Open the chapter with a WIDE establishing shot of where that part of the story happens (shot "wide" or "aerial").
- Then mix: close shots of the work (hands, tools, faces of the community, shot "close" / "detail"), the places
  of the story (each "named" real place at most TWICE in the whole video), and one "archive" or "map" shot when it fits.
- Never two scenes in a row with the same visualQuery or the same named place. Every chapter shows something new.
- Each chapter has at least ONE scene that states a number, year or record from the facts (a graphic is drawn there),
  and the facts list keeps every number the video will say (a number not in the facts is rewritten later).`;

/**
 * FULL VIDEO SCRIPT (review of the Muktinath video, 2026-12-26; CHAPTER_PLAN=off removes it): the writer follows this plan
 * scene by scene, so the answer, the repeats and the odd pictures (a yak for a minister's visit) are decided here.
 */
const FULL_STORY_PLAN_RULES = `
STORY RULES FOR A FULL VIDEO (they win over the rules above):
- ANSWER EARLY: scene 3 or 4 answers the hook in one plain sentence (within the first 20 seconds). The rest of the video
  is worth watching for HOW, WHY and what nobody expects. The "open_loop" scene promises one NAMED thing that comes later.
- ONE FACT, ONE SCENE: a number, a name or a legend is told once in the whole video, even when several notes repeat it.
  One legend gets at most 2 scenes. Two sources with the same fact are ONE fact. Fewer scenes (40) are better than a repeat;
  use the room for the next step of the explanation: what happens, why it happens, what it means for people.
- No scene is about the sources ("sources disagree", "Wikipedia says"). When the notes disagree, use the best-sourced one.
- Never plan a scene that only sums up or says "this shows how special it is".
- The facts list says WHEN each number was true ("on one day in August 2026"), and says "peak" when it is a peak.
PICTURES THAT FIT THE LINE:
- The picture shows what the LINE says, not only the region. Money = "nepali rupee banknotes" (never dollars or coins of
  another country). A flood or landslide = a flooded river or a landslide on a mountain road. A visit of a leader or an
  official = the place they visited. Many visitors = a crowd or a queue of pilgrims or trekkers.
- An animal, a cart, food or fruit only when the line itself talks about it.
- "broll" pictures can land under ANY line: only the subject itself, its place and its landscape. No animals, food,
  vehicles or festivals, unless the whole video is about them.`;

/** FULL VIDEO about the news: what happened, the details, why it matters, what next. Neutral. */
const LONG_NEWS_RULES = `NEWS FULL VIDEO SHAPE (overrides the hook rule above):
- Scene 1 (purpose "hook"): a curious, neutral "why / what / how" question under 12 words. No hype words.
- Suggested chapters (adapt them to the facts): WHAT HAPPENED (who, where, when) -> THE MAIN DETAILS (numbers, agreements,
  projects; this may be 2 chapters) -> THE BACKGROUND (history and earlier numbers that explain it) ->
  WHY IT MATTERS FOR NEPALI PEOPLE (jobs, travel, prices, daily life, only from the facts) -> WHAT HAPPENS NEXT (only what official sources or the news say).
- Say who said or reported each claim ("according to India's foreign ministry").
- Pictures (visualQuery): real places and things only: "kathmandu city", "nepal parliament building singha durbar",
  "new delhi india gate", "nepal flag waving", "railway train nepal", "hydropower dam nepal". Never ask for a politician.`;

type ResearchInput = {
  title: string;
  notes?: string | null;
  format: "SHORT" | "LONG";
  /** Nepal Politics videos: the series and the real news the topic came from. */
  politics?: { seriesName: string; sources: TopicSource[] } | null;
  /**
   * PERSON SHORTS: asked before the one extra planning request (with the free fact pack) is made.
   * The worker answers false when today's free Gemini requests are nearly used up. Not set = allowed.
   */
  allowExtraRequest?: () => Promise<boolean>;
};

/** The research system prompt; politics videos add the neutral rules. */
function systemFor(input: ResearchInput) {
  return input.politics ? `${RESEARCH_SYSTEM}\n${NEUTRAL_RULES}` : RESEARCH_SYSTEM;
}

/** Politics: the facts the video may use must come with sources. */
export const MIN_POLITICS_SOURCES = 3;
export function checkPoliticsSources(research: Pick<Research, "facts">, found: { url: string }[] = []) {
  const withSource = research.facts.filter((f) => f.sourceUrl.trim()).length;
  if (Math.max(withSource, found.length) < MIN_POLITICS_SOURCES) {
    throw new Error(
      `Politics video stopped: only ${Math.max(withSource, found.length)} source(s) were found (at least ${MIN_POLITICS_SOURCES} needed). Nothing is made without sources.`,
    );
  }
  // Facts without a source are dropped: a politics video only says what a source supports.
  research.facts = research.facts.filter((f) => f.sourceUrl.trim());
}

/** The same two prompts are used by Claude and by Gemini. */
function notesPrompt(input: ResearchInput) {
  const p = input.politics;
  const news = p?.sources.length
    ? `\nThis topic comes from this REAL news (read it and other reports of the same event; never add events that are not reported):\n${p.sources
        .map((s) => `- ${s.title} (${s.publisher}${s.publishedAt ? `, ${s.publishedAt.slice(0, 10)}` : ""}) ${s.url}`)
        .join("\n")}`
    : "";
  const politics = p
    ? `\nThis is a "${p.seriesName}" video of a Nepal politics series. Use official sources first (Election Commission, parliament, the constitution, government press releases), then major news. Only write facts that a source states.`
    : "";
  const long = input.format === "LONG"
    ? `\nThis is for a FULL 4-5 minute video: collect 15-25 facts (numbers, names, dates, places, background and what happens next), each with its source.${
        personRulesOn()
          ? `\nIf the topic is about one real person: their full name as on Wikipedia, birth year and home village, every record WITH ITS DATE,
the LATEST count as of today (records change every year: search for this year's news), what their work looks like (routes, places,
tools), and 3-6 news headlines about them (newspaper name + date).`
          : ""
      }`
    : "";
  return `Research this video topic: "${input.title}".${input.notes ? `\nCreator notes: ${input.notes}` : ""}${news}${politics}${long}
Write research notes: key facts (each with its source URL), useful numbers, and anything specific to Nepal or Nepali viewers.`;
}
/** Fix list (2026-12-10): 25-30 s shorts (Style V2 + V3 rules, not news). */
function retentionShort(input: ResearchInput): boolean {
  return input.format === "SHORT" && videoStyle() === "v2" && contentRules() === "v3" && !input.politics && retentionRulesOn();
}
function planPrompt(input: ResearchInput, notes: string) {
  const long = input.format === "LONG";
  const shape = long
    ? LONG_PLAN_RULES
    : videoStyle() === "v2"
      ? contentRules() === "v3" && !input.politics
        ? retentionRulesOn()
          ? onSubjectOn() && !(personShortsOn() && personFromNotes(input.notes))
            ? subjectPlanRules(input.title)
            : RETENTION_PLAN_RULES
          : V3_PLAN_RULES(input.title)
        : V2_PLAN_RULES
      : CLASSIC_PLAN_RULES;
  const news = input.politics ? `\n${long ? LONG_NEWS_RULES : NEWS_STORY_RULES(input.politics.seriesName)}` : "";
  const subjectRules = subjectRulesOn() ? SUBJECT_PICTURE_RULES : "";
  // FULL VIDEO V2: person photos + hook moments (not for news full videos: their pictures follow the news rules).
  const v2Long = long && !input.politics ? `${personRulesOn() ? PERSON_PLAN_RULES : ""}${hookShortsOn() ? HOOK_MOMENT_RULES : ""}${chapterPlanOn() ? `${CHAPTER_VISUAL_RULES}${FULL_STORY_PLAN_RULES}` : ""}` : "";
  // PERSON SHORTS: the same person rules for a short (PERSON_SHORTS=off = before).
  const personShort = !long && !input.politics && personShortsOn() ? PERSON_SHORT_RULES : "";
  return `Topic: "${input.title}". Video format: ${input.format === "SHORT" ? (videoStyle() === "v2" ? (retentionShort(input) ? "vertical short, 25-30 seconds" : "vertical short, 30-45 seconds") : "vertical short, about 60 seconds") : "FULL VIDEO, 4-5 minutes, wide 16:9 for YouTube"}.
Using ONLY these research notes, produce the facts list${long ? " (12-20 facts for a full video)" : ""}, the visual plan${long ? " and the chapters" : ""}.

${shape}${subjectRules}${v2Long}${personShort}${input.politics ? `${news}\n${NEUTRAL_RULES}\n- Every fact MUST have its sourceUrl. Drop any fact without one.\n- Pictures: no photos of politicians (stock sites do not have them); show places, buildings, flags, maps, documents, ballot boxes, people voting.\n` : ""}
<research_notes>
${notes}
</research_notes>`;
}

/**
 * Notes already written in this run. When Gemini is busy at call 2, the whole step runs again; on 2026-12-23 that
 * asked for the same notes 8 times for 2 stories. The key is the full question, so another topic never gets them.
 */
const notesDone = new Map<string, GeminiResult>();
type NotesAsk = { system: string; prompt: string; search: boolean };

/** Ask for the notes, or use the ones an earlier failed try already got. */
async function notesOnce(ask: NotesAsk): Promise<GeminiResult> {
  const key = JSON.stringify(ask);
  const saved = notesDone.get(key);
  if (saved) {
    console.log("[research] Using the notes from the earlier try (no new AI request).");
    return saved; // its cost is still new: a try that failed never saved its costs
  }
  const notes = await askGemini(ask);
  notesDone.set(key, notes);
  return notes;
}

/**
 * FREE research with Gemini: call 1 searches Google and writes notes,
 * call 2 turns the notes into facts + the visual plan (as checked JSON).
 * Set GEMINI_SEARCH=off if your free key does not allow Google Search.
 */
async function researchWithGemini(input: ResearchInput): Promise<ResearchResult> {
  const search = (process.env.GEMINI_SEARCH ?? "on").toLowerCase() !== "off";
  const ask: NotesAsk = { system: systemFor(input), prompt: notesPrompt(input), search };
  const notes = await notesOnce(ask);
  const sourceList = notes.sources.map((s) => `- ${s.title}: ${s.url}`).join("\n");
  const allNotes = sourceList ? `${notes.text}\n\nSources found by search:\n${sourceList}` : notes.text;

  // SHORT FACTS: no web page behind the notes = put free real pages on top before the plan is made (no extra AI request).
  const shortPack = notes.sources.length === 0 ? await shortPackFor(input) : null;
  if (shortPack) {
    const checkedNotes = `${shortPackNotes(shortPack, input.title)}\n\n<notes_from_memory>\n${allNotes}\n</notes_from_memory>`;
    const plan = await planWithGemini(input, checkedNotes);
    notesDone.delete(JSON.stringify(ask)); // finished: a later remake asks again
    const facts = withRealLinks(plan.research.facts, shortPack);
    return { research: { ...plan.research, facts }, costs: [notes.cost, ...plan.costs], sources: usedPages(facts, shortPack), notes: checkedNotes, shortPack };
  }

  const plan = await planWithGemini(input, allNotes);
  notesDone.delete(JSON.stringify(ask));
  return { research: plan.research, costs: [notes.cost, ...plan.costs], sources: notes.sources, notes: allNotes };
}

/** The free pages for a normal short. Null for full videos, news and a known person (they have their own pack). */
async function shortPackFor(input: ResearchInput): Promise<ShortPack | null> {
  if (!shortFactsOn() || input.format !== "SHORT" || input.politics) return null;
  if (personShortsOn() && personFromNotes(input.notes)) return null;
  const pack = await fetchShortPack(input.title);
  console.log(
    pack
      ? `[facts] "${input.title}": using ${pack.pages.map((p) => `${p.ref} ${p.title}`).join(" | ")}`
      : `[facts] "${input.title}": no free page names this subject, so the facts come from the AI's memory (not checked).`,
  );
  return pack;
}

/** Gemini call 2 alone: research notes -> facts + visual plan. */
async function planWithGemini(input: ResearchInput, notes: string): Promise<{ research: Research; costs: CostLine[] }> {
  const plan = await askGeminiJson(ResearchSchema, { system: systemFor(input), prompt: planPrompt(input, notes) });
  return { research: plan.value, costs: [plan.cost] };
}

/**
 * `sources` = the web pages the search really used (saved for the on-screen "Source:" line).
 * `notes` = the research notes the plan was made from (PERSON SHORTS plans again with the fact pack on top).
 * `pack` = the person's free fact pack, when one was used.
 * `shortPack` = the free pages a normal short was planned with (the worker checks every number against them).
 */
type ResearchResult = { research: Research; costs: CostLine[]; sources: { url: string; title: string }[]; notes?: string; pack?: PersonPack | null; shortPack?: ShortPack | null };

export async function researchTopic(input: ResearchInput): Promise<ResearchResult> {
  const result = await researchAny(input);
  if (input.politics) {
    // Practice mode has no real sources: only the real AI must pass this check.
    if (!isMockAI()) checkPoliticsSources(result.research, result.sources);
    // Keep the news the topic came from too.
    for (const s of input.politics.sources) result.sources.unshift({ url: s.url, title: s.publisher || s.title });
  }
  return result;
}

async function researchAny(input: ResearchInput): Promise<ResearchResult> {
  // Practice mode: no API call, no cost.
  if (isMockAI()) return { research: mockResearch(input), costs: [], sources: [] };
  if (input.format === "LONG" && personRulesOn()) return researchFull(input);
  const result = await withGeminiBackup("Research", () => researchWithClaude(input), () => researchWithGemini(input));
  return input.format === "SHORT" && !input.politics && personShortsOn() ? withPersonPack(input, result) : result;
}

/**
 * PERSON SHORTS (PERSON_SHORTS=off = not used): the short is about one real person, so its facts are checked
 * against FREE real pages (Wikipedia + the newest Google News headlines) and the plan is made again with them.
 * Costs one more AI request, only for person shorts. If the pack cannot be read, or no request is left today,
 * the first plan is kept (the photo gate and the number fix still run later).
 */
async function withPersonPack(input: ResearchInput, first: ResearchResult): Promise<ResearchResult> {
  const person = (first.research.person ?? "").trim();
  if (!person) return first;
  const pack = await fetchPersonPack(person, { context: `${input.title} ${first.research.summary} ${first.research.focus ?? ""}` });
  if (!pack) {
    console.warn(`[person] No Wikipedia page or news found for "${person}": the first plan is kept.`);
    return first;
  }
  console.log(`[person] Fact pack for "${pack.title}": Wikipedia ${pack.text ? "yes" : "no"}, ${pack.headlines.length} headline(s), newest: ${pack.headlines[0]?.title ?? "-"}`);
  if (input.allowExtraRequest && !(await input.allowExtraRequest())) {
    console.warn("[person] No free AI request left today for the fact-pack plan: the first plan is kept.");
    return { ...first, pack };
  }
  const notes = `${personPackNotes(pack)}

<earlier_research_notes>
${first.notes ?? first.research.summary}
</earlier_research_notes>`;
  try {
    const again = await withGeminiBackup("Research (person facts)", () => planWithClaude(input, notes), () => planWithGemini(input, notes));
    // The person's name must stay the one the photos are searched with.
    again.research.person = (again.research.person ?? "").trim() || pack.title;
    const sources = [
      { url: pack.wikiUrl, title: `${pack.title} - Wikipedia` },
      ...pack.headlines.map((h) => ({ url: h.url, title: `${h.title} - ${h.publisher}` })),
      ...first.sources,
    ];
    return { research: again.research, costs: [...first.costs, ...again.costs], sources, notes, pack };
  } catch (err) {
    console.warn(`[person] Fact-pack plan failed (${(err as Error).message.slice(0, 200)}): the first plan is kept.`);
    return { ...first, pack };
  }
}

/**
 * FULL VIDEO V2 (PERSON_RULES=off = before): a full video is researched WITH a web search, or not at all.
 * On 2026-12-11 Gemini's free key had no Google Search, so the Kami Rita video said "30 times" (it was 32).
 * Claude (with its web search) goes first even when the dashboard chose Gemini, when a Claude key exists
 * (about $0.10 a week); Gemini is the backup. A research with no web page behind it is thrown away and the
 * step retries later: a full video one day late beats a wrong one.
 */
async function researchFull(input: ResearchInput): Promise<ResearchResult> {
  const result = claudeKeySet()
    ? await researchWithClaude(input).catch((err: Error) => {
        if (!geminiKeySet()) throw err;
        console.warn(`Research (full video): Claude did not work (${err.message?.slice(0, 200)}). Using Gemini instead.`);
        return researchWithGemini(input);
      })
    : await researchWithGemini(input);
  if (result.sources.length > 0 || fullResearchStrict()) {
    checkWebSearch(result.sources.length);
    return result;
  }
  return withTopicPack(input, result);
}

/**
 * FULL RESEARCH (FULL_RESEARCH=strict = stop instead): no AI could search the web (on 2026-12-17 the Claude
 * key was invalid and Gemini's Google Search took longer than 60 s, so the weekly video stopped).
 * The plan is made again with a FREE fact pack on top: the topic's (or person's) Wikipedia article
 * + the newest Google News headlines. Its pages become the video's sources. No article = stop as before.
 */
async function withTopicPack(input: ResearchInput, first: ResearchResult): Promise<ResearchResult> {
  const person = (first.research.person ?? "").trim();
  const pack = await fetchTopicPack(input.title, { person });
  if (!pack || !pack.text) {
    throw new Error(
      `Full video research: no web search worked and Wikipedia has no article for "${person || input.title}", so the facts could not be checked. It will try again later.`,
    );
  }
  console.log(`[facts] No web search: using the free fact pack instead (Wikipedia "${pack.title}", ${pack.headlines.length} news headline(s)).`);
  const notes = `${personPackNotes(pack)}

<earlier_research_notes>
${first.notes ?? first.research.summary}
</earlier_research_notes>`;
  const again = await withGeminiBackup("Research (fact pack)", () => planWithClaude(input, notes), () => planWithGemini(input, notes));
  if (person) again.research.person = (again.research.person ?? "").trim() || pack.title;
  const sources = [
    { url: pack.wikiUrl, title: `${pack.title} - Wikipedia` },
    ...pack.headlines.map((h) => ({ url: h.url, title: `${h.title} - ${h.publisher}` })),
  ];
  return { research: again.research, costs: [...first.costs, ...again.costs], sources, notes, pack };
}

/** A full video's research must stand on real web pages (see researchFull). */
export function checkWebSearch(pages: number): void {
  if (pages > 0) return;
  throw new Error("Full video research found no web pages (the web search did not run), so the facts could be old. It will try again later.");
}

/** Research with Claude: call 1 searches the web and writes notes, call 2 makes the checked plan. */
async function researchWithClaude(input: ResearchInput): Promise<ResearchResult> {
  const ai = claude();
  const model = currentModel();
  const costs: CostLine[] = [];

  // Call 1: search the web and write research notes (free text with sources).
  const messages: Anthropic.Beta.BetaMessageParam[] = [
    {
      role: "user",
      content: notesPrompt(input),
    },
  ];
  let notesResponse = await ai.beta.messages.create({
    model,
    max_tokens: 16000,
    ...fallbackOptions(),
    output_config: { effort: "medium" },
    system: systemFor(input),
    tools: [webSearchTool(input.format === "LONG" ? 5 : undefined)],
    messages,
  });
  costs.push(claudeCost(model, notesResponse.usage));
  const textOf = (r: typeof notesResponse) =>
    r.content.filter((b) => b.type === "text").map((b) => b.text).join("\n");
  const noteParts = [textOf(notesResponse)];
  // The web pages the search really found (for the on-screen "Source:" line).
  const sources: { url: string; title: string }[] = [];
  const keepSources = (r: typeof notesResponse) => {
    for (const block of r.content) {
      // A failed search returns an error object instead of a list: skip it.
      if (block.type !== "web_search_tool_result" || !Array.isArray(block.content)) continue;
      for (const hit of block.content) {
        if (hit.type === "web_search_result" && hit.url && !sources.some((s) => s.url === hit.url)) sources.push({ url: hit.url, title: hit.title ?? "" });
      }
    }
  };
  keepSources(notesResponse);

  // "pause_turn" means the server paused a long search loop. We send the
  // answer so far back and the server continues where it stopped (max 3 times).
  for (let i = 0; i < 3 && notesResponse.stop_reason === "pause_turn"; i++) {
    notesResponse = await ai.beta.messages.create({
      model,
      max_tokens: 16000,
      ...fallbackOptions(),
      output_config: { effort: "medium" },
      system: systemFor(input),
      tools: [webSearchTool(input.format === "LONG" ? 5 : undefined)],
      messages: [...messages, { role: "assistant", content: notesResponse.content }],
    });
    costs.push(claudeCost(model, notesResponse.usage));
    noteParts.push(textOf(notesResponse));
    keepSources(notesResponse);
  }
  if (notesResponse.stop_reason === "refusal") throw new Error("Research request was declined by the model.");

  const notes = noteParts.join("\n").trim();
  if (!notes) throw new Error("Research found nothing. Try a clearer topic.");

  // Call 2: turn the notes into structured facts and a shared visual plan.
  const plan = await planWithClaude(input, notes);
  return { research: plan.research, costs: [...costs, ...plan.costs], sources: sources.slice(0, 12), notes };
}

/** Claude call 2 alone: research notes -> facts + visual plan. */
async function planWithClaude(input: ResearchInput, notes: string): Promise<{ research: Research; costs: CostLine[] }> {
  const ai = claude();
  const model = currentModel();
  // A full video's plan (45-60 scenes) needs more room. Above ~21,000 tokens the SDK wants either
  // streaming or a timeout of our own, so we give one (the answer comes in one piece, as before).
  const long = input.format === "LONG";
  const planned = await ai.beta.messages.parse(
    {
      model,
      max_tokens: long ? 48000 : 16000,
      ...fallbackOptions(),
      output_config: { effort: "medium", format: betaZodOutputFormat(ResearchSchema) },
      system: systemFor(input),
      messages: [
        {
          role: "user",
          content: planPrompt(input, notes),
        },
      ],
    },
    long ? { timeout: 30 * 60_000 } : undefined,
  );
  if (planned.stop_reason === "refusal") throw new Error("Planning request was declined by the model.");
  if (!planned.parsed_output) throw new Error("Could not read the research plan from the model.");
  return { research: planned.parsed_output, costs: [claudeCost(model, planned.usage)] };
}
