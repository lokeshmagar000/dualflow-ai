/**
 * Step 2: write the script for ONE language.
 * Each language is written natively from the same research and the same
 * visual plan, so the Nepali script sounds natural, not translated.
 */
import { z } from "zod/v4";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import {
  compareValue,
  contentRules,
  fullCardsOn,
  personShortsOn,
  hasNumber,
  hookIsStrong,
  hookRulesOn,
  frameTextFromHook,
  LABEL_HOOK,
  YEAR_HOOK,
  judgementWordsIn,
  MAX_SHORT_CARDS,
  namesSubject, repeatsTitle,
  NEUTRAL_RULES,
  numbersOf,
  pickBestHook,
  pivotAndEndingRules,
  retentionProblems,
  firstSecondsOn,
  shortUpgradesOn,
  SHORT_MAX_GRAPHICS,
  onSubjectOn, clipFlowOn,
  retentionRulesOn,
  RETENTION_LINE_WORDS,
  RETENTION_TARGET_WORDS,
  TOO_SHORT,
  scriptProblems,
  stripLabels,
  subjectWords,
  subjectRulesOn,
  thumbnailMatchesTitle,
  pickTitle,
  titleProblems,
  titleRulesOn,
  TITLE_PROMPT,
  titleWithNepal,
  videoStyle,
  type Language,
  chapterPlanOn,
} from "@dualflow/shared";
import { SUBJECT_META_RULES, subjectPartsRules, subjectScriptRules } from "./subject-prompts";
import { isBusyError } from "./busy";
import { claude, currentModel, fallbackOptions } from "./client";
import { claudeCost, type CostLine } from "./cost";
import type { Research } from "./research";
import { isMockAI, mockScript } from "./mock";
import { withGeminiBackup } from "./provider";
import { askGeminiJson } from "./gemini";

export const ScriptSchema = z.object({
  title: z.string().describe("Video title in the target language, max 90 characters (shorter when the rules say so)"),
  titleOptions: z.array(z.string()).optional().describe("Only when the rules ask for it: 3 more titles, target language, in the way the rules say"),
  description: z.string().describe("Video description in the target language, 2-4 short paragraphs"),
  hashtags: z
    .array(z.string())
    .describe("6-10 hashtags without the # sign that people really search for this topic, most important first; Nepali videos: mix Devanagari and romanised Nepali tags"),
  thumbnailHeadline: z
    .string()
    .describe(
      "2-4 POWERFUL words for the thumbnail (5 at most), target language. NOT a sentence and NOT the title: one question OR one feeling. Put the most important word LAST (it is drawn bigger, in yellow). Patterns: a number ('3 HIDDEN SECRETS', 'सगरमाथाका ३ रहस्य'), a short question ('WHO BUILT THIS?', 'कसले बनायो?'), or a feeling ('ONLY IN NEPAL!', 'YOU DIDN'T KNOW!', 'नेपालमा मात्र!')",
    ),
  scenes: z
    .array(
      z.object({
        order: z.number().int().describe("Same number as the scene in the list (1, 2, 3...)"),
        text: z.string().describe("What the narrator says in this scene, target language"),
        parts: z
          .array(
            z.object({
              text: z.string().describe("A piece of `text`, word for word, in order. All parts together = the whole `text`"),
              visualQuery: z
                .string()
                .describe("2-4 ENGLISH words for stock footage of the thing named in THIS piece, e.g. 'yak grazing', 'himalaya forest'"),
              mustShow: z
                .string()
                .default("")
                .describe("Plain English: exactly what the picture for THIS piece must clearly show, e.g. 'the national flag of Nepal' or 'red rhododendron flowers'"),
            }),
          )
          .describe("The line cut into 1-3 pieces: start a new piece where the line names a new thing to show"),
      }),
    )
    .describe("Exactly one entry per visual plan scene, same order"),
  hookLines: z
    .array(z.string())
    .default([])
    .describe("The big hook text on the first frame, target language: 1-2 short lines, 2-4 words each, e.g. ['Only 1 flag', 'breaks the rule']. A promise or shock, not the topic name"),
  hookHighlight: z.number().int().default(0).describe("Which hook line (0 or 1) gets the marigold box: the most surprising words"),
  hookOptions: z
    .array(z.string())
    .default([])
    .describe("3 DIFFERENT spoken hook sentences for scene 1 (target language, under 8 words each, the big number or comparison in the first 4 words). Our code picks the strongest one"),
  topicChip: z.string().default("").describe("2-3 words naming the topic, target language, shown at the top after the hook, e.g. 'Nepal\'s flag'"),
  emphasis: z
    .array(z.string())
    .default([])
    .describe("Key words copied EXACTLY as they appear in the narration (one word each, no spaces): 1-2 per scene, the words that carry the surprise"),
  cards: z
    .array(
      z.object({
        order: z.number().int().describe("Scene number where the card shows"),
        kind: z
          .enum(["number", "year", "date", "time"])
          .describe("number = a count or size (counts up); year = a year (digits roll); date = a day and month (calendar flips); time = a time of day (clock hands turn)"),
        big: z
          .string()
          .describe("Short, as digits: number '1 / 193' or '8,849 m'; year '1962'; date '16 Dec 1962' (day, short month, optional year); time '5:45' (24-hour H:MM)"),
        small: z.string().describe("1-3 word label under it, target language, e.g. 'countries'"),
      }),
    )
    .default([])
    .describe("0-3 animated cards for striking numbers, years, dates or times that the narration says (at most one per scene)"),
  followText: z.string().default("").describe("Short follow message, target language, e.g. 'Follow for more facts'"),
  payoffText: z
    .string()
    .default("")
    .describe("SHORTS: 2-4 words, target language, that pop big when the 'payoff' scene starts (e.g. 'Carried by Sherpas'). Empty for full videos"),
  popText: z
    .string()
    .default("")
    .describe("SHORTS: 1-3 words, target language, that pop big on screen around second 4: strong words of scene 2 (e.g. 'Himalayan forests', 'हिमाली जङ्गल'). Empty for full videos"),
  commentQuestion: z
    .string()
    .default("")
    .describe("ONE easy question for viewers to answer in the comments, target language, answerable in 1-3 words and about this topic, e.g. 'Did you know this?' or 'Which district are you from?'"),
  newsCards: z
    .array(
      z.object({
        order: z.number().int().describe("Scene number where the card shows"),
        kind: z
          .enum(["headline", "quote", "timeline", "trip", "flags", "photo", "compare"])
          .describe(
            "headline = a real news headline as a newspaper clipping; quote = words a named person really said (from the facts); timeline = 2-4 dates in order; trip = travel from one place to another (a route); flags = the countries involved; photo = a photo of a named public person; compare = 2-3 bars comparing one record with others (full videos)",
          ),
        title: z
          .string()
          .default("")
          .describe("headline: the real headline, copied EXACTLY in its original language; quote: the quoted words; trip/flags/timeline: a 2-5 word label in the target language; photo: the person's role, target language, e.g. 'Prime Minister'"),
        by: z.string().default("").describe("headline: the paper's name; quote: who said it (name + role, target language); photo: the person's name, target language"),
        person: z.string().default("").describe("photo only: the person's full name in ENGLISH as written on Wikipedia, e.g. 'Narendra Modi'"),
        date: z.string().default("").describe("A date shown on the card, target language, e.g. '23 Nov 2026' (headline, quote, trip)"),
        from: z.string().default("").describe("trip only: start city, target language"),
        to: z.string().default("").describe("trip only: end city, target language"),
        countries: z.array(z.string()).default([]).describe("trip/flags: 2-letter country codes in order, e.g. ['np','in']"),
        points: z
          .array(z.object({ when: z.string().describe("A year or short date, e.g. '2015'"), label: z.string().describe("2-5 words, target language") }))
          .default([])
          .describe("timeline: 2-4 points, oldest first. compare: 2-3 bars, 'when' = the number as digits (e.g. '32'), 'label' = who or what (2-4 words), the main record first"),
      }),
    )
    .default([])
    .describe("NEWS / POLITICS videos and FULL videos only (otherwise empty): news graphics, at most one per scene"),
  people: z
    .array(
      z.object({
        order: z.number().int().describe("Scene number where the narration says this person's name"),
        person: z.string().describe("The person's full name in ENGLISH as written on Wikipedia, e.g. 'Narendra Modi'"),
        name: z.string().describe("The name EXACTLY as the narration says it in that scene (target language), e.g. 'मोदी' or 'Modi'"),
        role: z.string().default("").describe("1-3 word role, target language, e.g. 'प्रधानमन्त्री' / 'Prime Minister'"),
      }),
    )
    .default([])
    .describe("NEWS / POLITICS videos only: EVERY scene where a real public person (leader, official, celebrity, player) is named. Their real photo shows when the name is said."),
  mentions: z
    .array(
      z.object({
        order: z.number().int().describe("Scene number where the narration says it"),
        word: z.string().describe("ONE word of that scene's narration, copied letter for letter: the word that names it"),
        name: z.string().describe("Its English name. A person: the exact title of their English Wikipedia article. Else 1-3 plain words, the kind that lives or stands there"),
        kind: z.enum(["person", "animal", "place", "thing"]).describe("person = ONE named human only; soldiers, farmers or an army = thing"),
      }),
    )
    .default([])
    .describe("Only when the rules ask for it: other real people, animals, places or things than the video's subject that the narration names"),
  choices: z
    .array(
      z.object({
        word: z.string().describe("ONE word of the last scene, copied letter for letter: the word that names it"),
        label: z.string().describe("Its name for the screen, target language, 1-2 words, basic form without endings"),
        name: z.string().describe("Its English name. A person: the exact title of their English Wikipedia article. Else 1-3 plain words, the kind that lives or stands there: the exact species ('Chital', not 'spotted deer')"),
        kind: z.enum(["person", "animal", "place", "thing"]),
      }),
    )
    .default([])
    .describe("Only when the rules ask for it: exactly 2 entries when the last scene asks the viewer to choose between two things a camera can film, otherwise empty"),
  chapterTitles: z
    .array(z.string())
    .default([])
    .describe("FULL VIDEOS only (shorts: empty): one title per chapter, same order, target language, 2-5 words each"),
  shortHooks: z
    .array(z.string())
    .optional()
    .describe("FULL VIDEOS with hook moments only (otherwise empty): one on-screen hook per hook moment, same order, target language, under 8 words, the number or comparison first"),
});
export type Script = z.infer<typeof ScriptSchema>;

/** TITLE_RULES=v1 = the block as it is; otherwise its two title lines are replaced by the new title rules. */
function withTitleRules(block: string): string {
  return titleRulesOn() ? block.replace(/^- title:.*\n {2}No clickbait.*$/m, TITLE_PROMPT) : block;
}

/** Language-specific writing rules. The Nepali rules are what make the voice sound natural. */
const STYLE: Record<Language, string> = {
  ne: `Write in natural, everyday spoken Nepali (Devanagari script), the way a friendly Nepali YouTuber talks.
- Do NOT translate from English word by word. Think in Nepali.
- Short sentences (under 12 words). Simple words most Nepali viewers know.
- Write ALL numbers as Nepali words, because the voice reads digits badly: "३ सय" -> "तीन सय", "2025" -> "दुई हजार पच्चीस".
- Use the EXACT number from the facts, the same in the title, hook, description and narration. Never round it or change it
  ("एक सयभन्दा बढी" when the fact says 181 is wrong: say "एक सय एक्कासी" everywhere, and "१८१" in the title and thumbnail).
- English brand or technical words are fine if Nepalis really use them (मोबाइल, इन्टरनेट); write them in Devanagari.
- Use proper Unicode Devanagari with correct punctuation (।).`,
  en: `Write in clear, friendly spoken English for a global audience.
- Short sentences (under 12 words). No jargon without a quick explanation.
- Write numbers as they should be spoken ("three hundred", "twenty twenty-five").
- Use the EXACT number from the facts, the same in the title, hook, description and narration. Never round it or change it.`,
};

/** Most words in one scene, so one picture never has to cover a long speech. */
export const MAX_SCENE_WORDS: Record<Language, number> = { ne: 16, en: 20 };

/** FULL VIDEO (4-5 minutes): no loop, chapters, and a question + subscribe at the end. */
const LONG_SCRIPT_RULES = `- Scene 1 is the hook: one curious sentence under 12 words, spoken from the very first second. No greeting.
- Scene 2 says in one sentence what the viewer will learn.
- The FIRST scene of each chapter opens that chapter's idea with a mini-hook, so the chapter also works alone as a short.
  Never start a chapter with "also", "and", "secondly" or "as we said": a viewer may start watching there.
- The LAST scene of each chapter closes its idea.
- The "open_loop" scene promises something that comes later. The "payoff" scene gives the biggest surprise.
- The last scenes: a one-line summary, then ONE neutral question for the comments (the same as commentQuestion), then "subscribe for more".
- Talk like a calm, friendly news explainer: clear, warm, no shouting, no filler. Each fact only once.
- chapterTitles: one short title per chapter (same order as the chapters list), in the target language.`;

/**
 * FULL VIDEO SCRIPT (review of the Muktinath video, 2026-12-26; CHAPTER_PLAN=off removes it): the answer came after two
 * minutes, the altitude was said three times, and the voice kept saying "Wikipedia says". Not for news videos.
 */
const FULL_STORY_SCRIPT_RULES: Record<Language, string> = (() => {
  const both = `- ANSWER EARLY: the scene that answers the hook says the answer in plain words. Never "keep watching to find out".
- A number, name or fact that was already said is never said again. If a scene's idea repeats an earlier scene, say the next
  NEW detail of that idea from the facts instead.
- The voice NEVER says where a fact was read: no "Wikipedia says", "one guide says", "tour sources", "sources disagree".
  Say the fact. When the facts call it a legend or a belief, say "people believe" or "the legend says" ONCE. When they call it
  unproven or unverified, say "probably" or "scientists have not proved it yet".
- An unproven thing stays unproven to the end: the summary may not turn "probably" into a sure fact.
- TIME: a number from one day, one month or one season is told with that time ("on one day in August 2026"). Never as "now",
  "every day" or "usually" when the fact is about a peak.
- No empty scenes ("each detail shows why this place is special"): every scene tells the viewer something new.`;
  return {
    en: both,
    ne: `${both}
- A decimal number is read digit by digit after "दशमलव", each digit ONCE: 110.76 = "एक सय दस दशमलव सात छ", 8.5 = "आठ दशमलव पाँच".`,
  };
})();

const CLASSIC_SCRIPT_RULES = `- Scene 1 is a strong hook (surprise or question). No greeting, no "welcome", no "in this video".
- No filler ("did you know that..." more than once, "interestingly", "let's find out").
- Each fact only once. The last scene is a short call to action (follow for more).`;

/** Style V2: hook on the first word, an open loop, the best fact near the end, and a loop line. */
const V2_SCRIPT_RULES = `- Scene 1 is the hook: one sentence under 8 words, so it is spoken within the FIRST 2 SECONDS.
  Lead with the most surprising fact or a bold true claim (e.g. "Nepal's flag breaks a world rule."),
  so viewers stop scrolling. It opens a question the video answers later.
  No greeting, no "namaste", no "welcome", no "in this video", no "did you know", no topic introduction.
- The "open_loop" scene promises more ("But that's not even the strangest part.").
- The "payoff" scene gives the biggest surprise.
- The last ("loop_back") scene leads straight back into the hook, so the video loops when it replays.
  NO call to action, no "like and follow", no goodbye.
- No filler ("interestingly", "let's find out"). Each fact only once. Energetic, curious, spoken style.`;

/**
 * CONTENT RULES V3 (views report, 2026-12-04): the shock number in the first second, the subject on screen
 * the whole time, and a title, description, hashtags and thumbnail that all say the same promise.
 */
const V3_SCRIPT_RULES = (seed: string) => `- Scene 1 is the hook: one sentence under 8 words, spoken in the FIRST 2 SECONDS, that says the BIG NUMBER or
  COMPARISON in its first 4 words (e.g. "100 rhinos left. Now 752." / "Nepal fits inside Chile five times.").
  The shock comes first; the "how?" comes after. No greeting, no "namaste", no "did you know", no topic introduction.
- hookOptions: write 3 DIFFERENT versions of that hook sentence (all true, all from the facts). Scene 1's text is your best one.
- The "payoff" scene gives the biggest surprise.
- The last ("loop_back") scene: NO call to action, no "like and follow", no goodbye.
${pivotAndEndingRules(seed)}
- No filler ("interestingly", "let's find out"). Each fact only once. Energetic, curious, spoken style.`;

/**
 * FIX LIST (owner's analytics, 2026-12-10): the surprise in the first 2 seconds, ONE fact with ONE payoff in 25-30 s,
 * and a last line that asks a question people answer in about 3 words. Replaces V3_SCRIPT_RULES (RETENTION_RULES=off = V3).
 */
const RETENTION_SCRIPT_RULES = `- Scene 1 is the hook: one sentence under 8 words, spoken in the FIRST 2 SECONDS, that SAYS THE SURPRISE in its
  first 4 words: "9% of Earth's birds live here." / "3x deeper than the Grand Canyon." / "100 rhinos left. Now 752."
  Or compare the surprise with everyday life in the first 10 words (at most 18 words): "He has stood on top of the world
  more times than most people have flown in a plane."
  NEVER start with "Discover", "Learn", "Meet", "Explore", "Here's", "Did you know", "Namaste", a greeting or the topic name.
- hookOptions: write 3 DIFFERENT versions of that hook sentence (all true, all from the facts, all surprise-first). Scene 1's text is your best one.
- ONE fact, ONE payoff: Hook > Why > Payoff > Question. Scene 2 says WHY or HOW at once, with a new detail (viewers decide at
  second 4: never repeat the hook, never a slow set-up). The "payoff" scene gives the wow that answers the why.
- The LAST scene is ONE short question for the comments that people can answer in about 3 words, ending with "?":
  "Which one would you visit?", "Guess how many?", "Have you seen one?" (Nepali: "तपाईंले कहिल्यै देख्नुभएको छ?").
  No "comment below", no "like and follow", no goodbye, never a summary of the title. commentQuestion = this same question.
- NEVER write "But that's not even the strangest part", "but that's not all" or "but wait".
- The owner's model script (the SHAPE only: never copy its facts or numbers, use only the facts below):
  1 hook   "Nine percent of the world's bird species live in Nepal."
  2 why    "Why? In a few hours you go from tropical jungle to the highest peaks on Earth."
  3 why    "Every step up is a new home for different birds."
  4 payoff "And one of them, the spiny babbler, lives nowhere else on Earth."
  5 ask    "Have you ever seen one?"
- A HERO / LEGEND story (a real person) follows the owner's Sherpa sample: Who > What makes them a legend > Payoff line > question:
  1 hook   (the record compared with everyday life)
  2 who    "This is Mingma David Sherpa, a mountain guide from Nepal."
  3 legend the record / rescue / first, ONLY as the facts state it (never "40+" or other counts the facts do not give)
  4 payoff "Everest is not conquered by boots. It is carried by Sherpas."
  5 ask    "Who is your Himalayan hero?"
- payoffText: 2-4 words that pop big when the "payoff" scene starts (e.g. "Carried by Sherpas"), target language. A value with its unit is never cut short.
- At most 3 numbers in the WHOLE short. Plain words a 12-year-old knows (explain science with an everyday picture, not a term).
- No filler ("interestingly", "let's find out"). Each fact only once. Energetic, curious, spoken style.`;

/**
 * FIRST 8 SECONDS (2026-12-22): viewers leave while scene 2 is spoken, because it often says the hook again in
 * other words. No example facts here on purpose: the AI copies them. FIRST_SECONDS=off = not in the prompt.
 */
const SECOND_LINE_RULES = `- SCENE 2 decides if the viewer stays (seconds 3-8). Its FIRST sentence is at most 9 words and gives something NEW:
  the reason, a contrast, a danger, or somebody (a person, an animal, the mountain) DOING something the viewer can picture.
  WRONG: the hook's claim again in other words, a second number about the same thing, a definition, an "official" height or date.
  Test: cover the hook. If scene 2 tells the viewer the same thing, write it again.`;

/** Fix list: the caption is 2 lines + question + max 3 hashtags (no labels, no 10+ hashtags). */
const RETENTION_META_RULES = `Title, description, hashtags and thumbnail (they must match the video exactly):
- title: the hook's surprise with the number and the subject, like a headline: "9% of Earth's birds live in Nepal" (under 70 characters).
  No clickbait the video does not answer, no hashtags in the title, never a label like "TITLE:".
- description: EXACTLY 2 short lines and nothing else: line 1 = the key "why" fact with its number (NOT the title again),
  line 2 = the same short question as the last scene. No labels like "DESCRIPTION:", no hashtags inside it.
- hashtags: 3-5 tags that name THIS video's subject and place (e.g. birds, himalaya). Our code keeps 3: the subject, #nepal and #NamasteFacts.
  Never unrelated trending tags.
- thumbnailHeadline: 2-4 words taken from the TITLE's promise, with the number in digits ("9% OF ALL BIRDS", Nepali: "९% चराहरू").
- hookLines (the big text on frame 1): the same surprise, short, WITH the number in digits: ["9% of all birds", "live here"].`;

/** V3: the pictures inside a line stay on the subject (replaces the "start a part at every visible thing" rule). */
const V3_PARTS_RULES = (subject: string) => `Pictures inside a line ("parts"):
- The video is about: ${subject}. EVERY part shows ${subject} (other angles, actions, places, its young, people with it).
- Cut a line of more than 6 words into 2-3 parts so the picture changes, but each part is ANOTHER view of ${subject}
  that fits the words: "Only a hundred were left," = "lone rhino grassland", "hunted for their horns." = "rhino horn close up".
- A side word NEVER gets its own picture: "bigger than a football field" or "as heavy as a car" still shows ${subject}.
  Only when the video compares two things (Nepal vs Chile) can a part show the other side, because then it IS the subject.
- Each part has at least 4 words. Do not cut in the middle of a name.
- visualQuery is always in ENGLISH and always NAMES the subject ("rhino mud bath", never just "mud").
- mustShow says exactly what that picture must show, including the subject (a picture check rejects wrong pictures).`;

/** SUBJECT RULES (C): a card appears when its number is SPOKEN, so it must be written like the narration. */
const CARD_TIMING_RULES = `
  A card's "big" must be written EXACTLY as the narration says it (same digits), so it appears the moment it is spoken.
  A date card has the day and the month ("29 May 1953", "जेठ १५"); a time card has the clock time ("11:30 AM", "बिहान ४ बजे").`;

/** V3: title, description, hashtags and thumbnail all repeat the hook's promise. */
const V3_META_RULES = `Title, description, hashtags and thumbnail (they must match the video exactly):
- title: the hook's promise with the number and the subject, like a headline: "Nepal had 100 rhinos left. Now 752." (under 70 characters).
  No clickbait the video does not answer, no hashtags in the title, never a label like "TITLE:".
- description: the FIRST line repeats the hook (Facebook and TikTok show only one line). Then 2 short lines: the key fact
  with its number, and one easy question. No labels like "DESCRIPTION:", no hashtags inside it.
- hashtags: 6-8 tags that name THIS video's subject and place (e.g. rhino, onehornedrhino, chitwan, wildlife). Every tag must
  be about what the video shows; never unrelated trending tags.
- thumbnailHeadline: 2-4 words taken from the TITLE's promise, with the number in digits:
  "100 → 752 RHINOS", "NEPAL × 5 = CHILE", Nepali: "१०० → ७५२ गैँडा". The number is the most important word (put it last or make it stand out).
- hookLines (the big text on frame 1): the same shock, short, WITH the number in digits: ["100 left", "→ 752 today"].`;

type ScriptInput = {
  language: Language;
  title: string;
  format: "SHORT" | "LONG";
  research: Research;
  /** Nepal Politics video: strictly neutral words (checked after writing). */
  politics?: boolean;
  /** Added at the end of the prompt (used to ask again). */
  extraNote?: string;
  /** Politics: the real headlines the topic came from (for the "headline" news card). */
  headlines?: { title: string; publisher: string }[];
  /** PERSON SHORTS: a short about one real person (gets 1-3 documentary cards, like a full video). */
  personShort?: boolean;
  /** SHORT FACTS: numbers from the topic or the plan that no real page confirms. The script must not say them. */
  avoidNumbers?: string[];
  /** STORY NUMBER: the one number both languages say. `rule` goes into the prompt, `hookOk` checks an opening line. */
  storyNumber?: { rule: string; hookOk?: (line: string) => boolean };
  /** The topic has no number of its own, so no hook, title or retry asks for one (2026-12-29). */
  numberFree?: boolean;
  /** May a script that is ONLY too short be asked again (1 more AI request)? The worker says yes when enough free requests are left. */
  mayAskLonger?: boolean;
  /** How long to wait before asking a busy AI for the longer version again (default 30 s). */
  busyWaitMs?: number;
};

/** The same prompt is used by Claude and by Gemini. */
function scriptPrompt(input: ScriptInput): { system: string; prompt: string } {
  const { language, research } = input;
  // Each scene shows the writer what the viewer will SEE, so the words can match the picture.
  const scenesText = research.visualPlan
    .map((s, i) => `${i + 1}. [${s.purpose}] say: ${s.idea}\n   on screen: ${s.visualQuery}`)
    .join("\n");
  const factsText = research.facts.map((f) => `- ${f.claim}`).join("\n");
  const long = input.format === "LONG";
  // CONTENT RULES V3: shorts (not news) follow the views report's rules.
  const v3 = isV3(input);
  // FIX LIST (2026-12-10): 25-30 s, surprise first, question at the end (V3 shorts only).
  const fix = v3 && retentionRulesOn();
  // ON SUBJECT (ON_SUBJECT=off = the older blocks): one picture rule and no example facts. A person short keeps its own
  // rules, because its pictures must NOT name the person (stock sites have no real people).
  const clean = fix && onSubjectOn() && !input.personShort;
  const subject = research.subject?.trim() || research.focus?.trim() || input.title;
  const length =
    input.format === "SHORT"
      ? fix
        ? `The whole script must take about 25-30 seconds to speak: about ${RETENTION_TARGET_WORDS[language]} ${language === "ne" ? "Nepali" : "English"} words IN TOTAL.
Under 25 seconds is too short: write ${RETENTION_LINE_WORDS[language]} words for EACH scene between the hook and the last question (two short sentences: the point, then a detail from the facts that shows it). Never fill with empty words.`
        : videoStyle() === "v2"
        ? "The whole script must take about 30-45 seconds to speak."
        : "The whole script must take about 40-55 seconds to speak."
      : "This is a FULL VIDEO: the whole script must take about 4-5 minutes to speak (about 600-700 English words; Nepali about the same length when spoken).";
  const chaptersText = (research.chapters ?? []).length
    ? `\nChapters (write one chapterTitle for each, same order):\n${research.chapters.map((c, i) => `${i + 1}. scenes ${c.firstScene}-${c.lastScene}: ${c.title}`).join("\n")}\n`
    : "";
  // FULL VIDEO V2: each hook moment becomes a short that STARTS with its hook scene.
  const hooksText = long && (research.hookMoments ?? []).length
    ? `\nHook moments (each becomes a short that starts with its hook scene; write one shortHook for each, same order, in the target language):\n${(research.hookMoments ?? []).map((h, i) => `${i + 1}. hook = scene ${h.hookScene} (short = scenes ${h.firstScene}-${h.lastScene}): ${h.hookText}`).join("\n")}
The hook scenes are the FIRST thing a new viewer hears: write each one so it makes sense alone, with the person's or subject's
NAME (never only "he", "she", "it" or "this") and the number or comparison in its first words.\n`
    : "";

  return {
    system: `You are a scriptwriter for a bilingual (Nepali + English) educational video channel.
Only use facts from the research. Never invent numbers.
${STYLE[language]}${input.politics ? `\n${NEUTRAL_RULES}\n- Hooks may be curious but never sensational or one-sided. Attribute claims ("according to ...").` : ""}`,
    prompt: `Write the ${language === "ne" ? "NEPALI" : "ENGLISH"} narration for this video.
Topic: ${input.title}
${length}

Rules (the picture changes with every scene, so the words must fit the picture):
- Write exactly one narration entry for each scene, same order, numbered 1 to ${research.visualPlan.length}.
- Each entry says ONLY that scene's "say" idea, and talks about what is "on screen" at that moment.
  Never talk about the next scene's thing early, and never go back to an earlier one.
- Each entry: one or two short sentences, at most ${MAX_SCENE_WORDS[language]} words.
${long ? `${LONG_SCRIPT_RULES}${chapterPlanOn() && !input.politics ? `\n${FULL_STORY_SCRIPT_RULES[language]}` : ""}` : fix ? `${clean ? subjectScriptRules(input.title) : RETENTION_SCRIPT_RULES}${hookRulesOn() ? `\n- ${HOOK_SENTENCE_NOTE}` : ""}${firstSecondsOn() ? `\n${SECOND_LINE_RULES}` : ""}` : v3 ? V3_SCRIPT_RULES(input.title) : videoStyle() === "v2" ? V2_SCRIPT_RULES : CLASSIC_SCRIPT_RULES}
- Plain spoken words only: no emojis, hashtags, brackets, stage directions or "Scene 1:" labels.

${clean ? `${subjectPartsRules(subject)}

${withTitleRules(SUBJECT_META_RULES)}

` : v3 ? `${V3_PARTS_RULES(subject)}

${withTitleRules(fix ? RETENTION_META_RULES : V3_META_RULES)}

Ignore the older picture rules below where they disagree with the two blocks above.

` : ""}${clean ? "" : `Pictures inside a line ("parts"):
- Cut each line into 1-3 parts, word for word, so that the picture can change the moment
  the narrator names a new thing. In Style V2 cut every line of more than 6 words into 2-3 parts, and give
  each part a DIFFERENT picture: when a line keeps talking about one thing (for example Nepal's flag),
  mix it with related on-topic pictures (Nepali people with the flag, a map of Nepal, Kathmandu, mountains).
  Never the same picture twice in a row. Example: "Yaks live in the high Himalaya, | above the forests and jungles."
  -> part 1 "Yaks live in the high Himalaya," = "yak himalaya mountain", part 2 "above the forests and jungles." = "himalayan forest valley".
- Each part has at least 4 words. Do not cut in the middle of a name.
- This works for ANY topic: whenever the line names something a viewer could see (an animal, a place,
  a food, a building, a vehicle, a body part, a kind of person, a natural thing, an action), start a part there.
- visualQuery is always in ENGLISH, and shows exactly the thing that part names.
- visualQuery STAYS ON THE TOPIC: name the subject in it ("nepal flag", never just "flag"). A line about the
  whole world or all countries shows "world map" or "globe earth".
- mustShow says exactly what that picture must show (a picture check rejects wrong pictures).
${videoStyle() === "v2" ? "" : '- The call to action is one part, visualQuery "smartphone like button".'}

`}On-screen text (target language):
- hookLines: 1-2 short lines for the first frame (a promise or shock, 2-4 words each). hookHighlight: the line with the surprise.
- topicChip: 2-3 words naming the topic.
- emphasis: 1-2 key words per scene, copied exactly as written in the narration.
- cards: for each striking number, year, date or time in the narration (${long ? "4-8" : v3 ? `0-${MAX_SHORT_CARDS}` : "0-3"} in total), an animated card
  on that scene: kind "number" (counts up), "year" (a year stands still, it never counts up), "date" (calendar flips), "time" (clock turns).${subjectRulesOn() ? CARD_TIMING_RULES : ""}
${titleRulesOn() && !input.politics ? (v3 ? "" : `${TITLE_PROMPT}\n`) : subjectRulesOn() ? `- title: name the subject (${subject}) in its first words, in the target language, and keep the big number when the story has one.\n` : ""}- followText: ${long ? 'a short "Subscribe for more" message.' : 'a short "Follow for more facts" message. Never promise a "Part 2": there is none.'}
- commentQuestion: one easy question about this topic for the pinned comment (answerable in 1-3 words).
${fix ? (firstSecondsOn() ? "- popText: 1-3 words copied EXACTLY, letter for letter, from the first sentence of scene 2 (its strongest words). They pop big while the voice says them.\n" : "- popText: 1-3 words that pop big on screen at second 4 (the key word of the 'why' scene, target language).\n") : ""}
${input.politics ? NEWS_CARD_RULES(input) : fullCardsFor(input) ? FULL_CARD_RULES(input) : shortGraphicsFor(input) ? SHORT_GRAPHIC_RULES : "- newsCards and people: leave empty."}

${clean && clipFlowOn() ? MENTION_RULES(subject) + CHOICE_RULES : ""}
Summary:
${research.summary}

Facts you may use:
${factsText}

Scenes:
${scenesText}
${chaptersText}${hooksText}
${LANGUAGE_REMINDER[language]}${input.avoidNumbers?.length ? `\n\nNOT CONFIRMED by any page: ${input.avoidNumbers.join(", ")}. Never use these numbers anywhere (narration, title, description, hook, cards), even if the topic or a scene has them. Use a number from the facts, or say it without one.` : ""}${input.storyNumber ? `\n\n${input.storyNumber.rule}` : ""}${input.extraNote ? `\n\n${input.extraNote}` : ""}`,
  };
}

/** All the words a viewer hears or reads, for the neutral-words check. */
export function scriptText(script: Pick<Script, "title" | "description" | "scenes" | "hookLines" | "thumbnailHeadline">): string {
  return [script.title, script.description, script.thumbnailHeadline, ...(script.hookLines ?? []), ...script.scenes.map((s) => s.text)].join("\n");
}

/**
 * Said again at the very END of the prompt: the rules above are written in English, and the light
 * backup model (used when the main one is out of free quota) sometimes answered a Nepali request
 * in English (2026-11-26, banana story).
 */
const LANGUAGE_REMINDER: Record<Language, string> = {
  ne: `LANGUAGE (most important): write the narration, every part's "text", title, description, thumbnailHeadline,
hookLines, topicChip, emphasis, cards' "small", followText and commentQuestion in NEPALI (Devanagari script, e.g. "केराको बोट रूख होइन").
ONLY visualQuery and mustShow are in English. An answer in English is wrong.`,
  en: `LANGUAGE: write everything in English (visualQuery and mustShow too).`,
};

/** News graphics for Nepal News & Politics videos (stock sites have no pictures of politicians or events). */
function NEWS_CARD_RULES(input: ScriptInput) {
  const heads = (input.headlines ?? []).map((h) => `- "${h.title}" (${h.publisher})`).join("\n");
  return `- newsCards: ${input.format === "LONG" ? "6-10" : "2-5"} news graphics on the scenes where they help most (at most one per scene). Kinds:
  headline: on the scene that says what happened, copy one REAL headline EXACTLY (keep it in its original language):
${heads || "  (no headline: do not use this kind)"}
  quote: ONLY words a person really said that appear in quotation marks in the facts below. Never make up a quote.
  timeline: 2-4 dates from the facts, oldest first.
  trip: a visit or journey from the facts (from city, to city, the date, country codes).
  flags: the countries involved (2-letter codes, e.g. np, in, cn, us).
  Do NOT use "photo" in newsCards: people photos come from "people" below.
  All words on cards come from the facts. Same neutral rules.
- people: list EVERY scene where the narration names a real public person (leader, minister, official, celebrity, player).
  One entry per person per scene. "person" = full English name as on Wikipedia; "name" = the exact words the narration uses for them.
  Their real photo appears on screen at the moment the name is spoken.`;
}

/**
 * FULL VIDEO V2 step 3 (FULL_CARDS=off = none): a full video about facts or a person gets the same
 * graphics a documentary channel uses: the real headline, a timeline of the records, a record
 * comparison, a route on the map and real quotes. Everything on them comes from the facts.
 */
export function fullCardsFor(input: Pick<ScriptInput, "format" | "politics" | "personShort">): boolean {
  if (input.politics) return false;
  // PERSON SHORTS (owner, 2026-12-16; PERSON_SHORTS=off = none): a short about one person gets 1-3 of them.
  if (input.format === "SHORT") return Boolean(input.personShort) && personShortsOn();
  return input.format === "LONG" && fullCardsOn();
}

/** SHORT UPGRADES (2026-12-25; SHORT_UPGRADES=off = none): a normal short may show one comparison or timeline. */
export function shortGraphicsFor(input: Pick<ScriptInput, "format" | "politics" | "personShort">): boolean {
  return isV3(input) && !input.personShort && shortUpgradesOn();
}

const SHORT_GRAPHIC_RULES = `- newsCards: 0-${SHORT_MAX_GRAPHICS} graphic, only when ONE fact below really compares or changes; otherwise leave it empty (most videos).
  Put it on the scene that says it, never on scene 1 or the last scene, and give that scene no entry in "cards". Kinds:
  compare: 2-3 bars of the same measure. points: when = the number as digits WITH its unit, the same unit in every bar
    ("[number] m"), label = who or what (1-3 words). The video's subject first.
  timeline: 2-3 years from the facts, oldest first. points: when = the year, label = what happened (2-4 words).
  title = 2-4 words. Never the two ends of a range ("3,000-4,500 m"), never a number that is not in the facts.
  Do NOT use any other kind. Titles, labels and units in the target language.
- people: leave empty.`;

/** CLIP FLOW: the picture of another real thing cuts in on its word, then the subject's clip goes on. */
const MENTION_RULES = (subject: string) => `- mentions: 0-${MAX_MENTIONS} entries. Whenever the narration NAMES something real that is NOT ${subject} and that a camera can film (a person, another animal,
  a place, soldiers on patrol, a forest, a tool), list it: its picture is shown when the word is spoken, then ${subject} is back on screen.
  "name" is the exact one the story means: in a story about Nepal soldiers on patrol are "Nepal Army patrol", never "soldiers".
  Never add a sentence only to have one. NOT for: ${subject} itself, a figure of speech ("as heavy as a [thing]"), a number,
  a country, or a word nobody can film (success, population, the world).
`;
export const MAX_MENTIONS = 4;

/** VERSUS ENDING: both choices of "tiger or deer?" are shown side by side while the voice asks. */
const CHOICE_RULES = `- choices: when the LAST scene asks the viewer to pick ONE OF TWO real things that a camera can film ("Tiger or deer?", "Pokhara or Kathmandu?"),
  list both, in the order they are spoken. Leave it EMPTY for every other question: yes or no, a number, a year, a guess, a colour, a
  feeling, a word nobody can film, or a thing beside a part or a state of itself ("snow or summer", "its horn or its skin").
  Never change the question only to have one.
`;

/** Keep the two choices only when the last line really asks for both, in this order. All or nothing: half a "versus" is none. */
export function trueChoices(list: Script["choices"], scenes: { order: number; text: string }[]): NonNullable<Script["choices"]> {
  const last = [...scenes].sort((a, b) => a.order - b.order).at(-1)?.text.normalize("NFC") ?? "";
  if (list?.length !== 2 || !/[?？]\s*$/.test(last)) return [];
  const said = list
    .map((c) => ({ ...c, word: c.word.normalize("NFC").trim().split(/\s+/)[0] ?? "", label: c.label.normalize("NFC").replace(/\s+/g, " ").trim(), name: c.name.replace(/\s+/g, " ").trim() }))
    .map((c) => ({ ...c, at: c.word ? last.indexOf(c.word) : -1 }))
    .filter((c) => c.at >= 0 && c.name && c.label && c.label.length <= 24)
    .sort((a, b) => a.at - b.at);
  const [a, b] = said;
  if (!a || !b || a.at === b.at || a.name.toLowerCase() === b.name.toLowerCase()) return [];
  return said.map(({ at: _at, ...c }) => c);
}

/** Keep only mentions the voice really says. Of a name of two words ("King Mahendra") the first one is waited for. */
export function trueMentions(list: Script["mentions"], scenes: { order: number; text: string }[]): NonNullable<Script["mentions"]> {
  return (list ?? [])
    .map((m) => ({ ...m, word: m.word.normalize("NFC").trim().split(/\s+/)[0]!, name: m.name.replace(/\s+/g, " ").trim() }))
    .filter((m) => m.name && m.word.length > 1 && scenes.some((s) => s.order === m.order && s.text.includes(m.word)))
    .slice(0, MAX_MENTIONS);
}

/**
 * CLIP FLOW: the AI often plans "spotted deer herd" for a tiger line but forgets to list the deer in `mentions`. When that
 * picture begins with a word the line really says, the word is returned and the deer is shown there. Not for a comparison
 * ("bigger than a football field") and never for people: a person needs their own name and their own article.
 */
export function namedInLine(query: string, line: string): string | null {
  const q = query.trim();
  if (q !== q.toLowerCase() || /\b(king|queen|president|minister|prince|princess|man|men|woman|women|portrait)\b/.test(q)) return null;
  if (/\b(than|like|as|size|equal|times)\b/i.test(line)) return null;
  const first = q.split(/\s+/)[0] ?? "";
  if (first.length < 4) return null;
  const stem = first.replace(/e?s$/, "");
  return line.split(/[^\p{L}\p{M}]+/u).find((w) => w.toLowerCase().startsWith(stem) && w.length <= first.length + 2) ?? null;
}

/** PERSON SHORTS: at most 3 cards in a 25-30 s short (a card every few seconds would hide the pictures). */
export const PERSON_SHORT_MAX_CARDS = 3;

function FULL_CARD_RULES(input: ScriptInput) {
  const heads = (input.headlines ?? []).map((h) => `- "${h.title}" (${h.publisher})`).join("\n");
  if (input.format === "SHORT") {
    return `- newsCards: 1-${PERSON_SHORT_MAX_CARDS} graphics for this short about one person (at most one per scene, never on scene 1 or the last scene). Kinds:
  headline: on the scene that tells the record or big news moment, copy one of these REAL headlines EXACTLY (original language):
${heads || "  (no headline found: do not use this kind)"}
  timeline: 2-3 milestones (years or dates from the facts), oldest first, e.g. 1994 first climb -> 2026 32nd climb.
  compare: the record next to 1-2 others from the facts (points: when = the number as digits, label = who/what).
    Only numbers that are in the facts. Use it where the narration compares.
  Do NOT use "photo", "flags", "trip" or "quote". Labels in the target language; all numbers and dates come from the facts.
- people: leave empty (the person's real photos are added by our code).`;
  }
  return `- newsCards: 4-8 graphics, spread over the chapters (at most one per scene, never on scene 1). Kinds:
  headline: on the scene that tells the big news moment, copy one of these REAL headlines EXACTLY (original language):
${heads || "  (no headline found: do not use this kind)"}
  timeline: 3-4 milestones of the story (years or dates from the facts), oldest first, e.g. 1994 first climb -> 2026 32nd climb.
  compare: the main record next to 1-2 others from the facts (points: when = the number as digits, label = who/what).
    Only numbers that are in the facts. Use it where the narration compares.
  trip: a route the story follows, e.g. from "Lukla" to "Everest Base Camp" (from, to; countries only if they differ).
  quote: ONLY words a person really said that appear in quotation marks in the facts below. Never make up a quote.
  Do NOT use "photo" or "flags". Labels in the target language; all numbers and dates come from the facts.
- people: leave empty (the person's real photos are added by our code).`;
}

/** Every number written in the facts and summary, as plain digits ("8,849" -> "8849"). */
export function factNumbers(research: Pick<Research, "facts" | "summary">): Set<string> {
  const text = [research.summary, ...research.facts.map((f) => f.claim)].join(" ");
  return new Set((text.match(/\d[\d,]*(?:\.\d+)?/g) ?? []).map((n) => String(Number(n.replace(/,/g, "")))));
}

/** Share of letters in Devanagari (0-1). Latin brand names inside a Nepali line are fine. */
export function devanagariShare(text: string): number {
  const letters = text.match(/\p{L}/gu) ?? [];
  if (letters.length === 0) return 0;
  const dev = letters.filter((ch) => /[\u0900-\u097F]/.test(ch)).length;
  return dev / letters.length;
}

/** True when a Nepali script is really in Nepali (narration mostly Devanagari). */
export function looksNepali(script: Pick<Script, "scenes">): boolean {
  return devanagariShare(script.scenes.map((s) => s.text).join(" ")) >= 0.6;
}

/**
 * Clean one spoken line: remove things a voice should never read aloud
 * (labels like "Scene 2:", stage directions in brackets, emojis, hashtags, markdown stars)
 * and tidy the spaces.
 */
export function cleanLine(text: string): string {
  return text
    .normalize("NFC")
    .replace(/^\s*(scene|दृश्य)\s*[0-9०-९]+\s*[:.\-–]\s*/i, "")
    .replace(/^\s*(narrator|voice ?over|वाचक)\s*:\s*/i, "")
    .replace(/\[[^\]]*\]|\([^)]*(music|sound|pause|visual|scene|cut)[^)]*\)/gi, "")
    .replace(/#[\p{L}\p{M}\p{N}_]+/gu, "")
    .replace(/[*_~`]+/g, "")
    .replace(/\p{Extended_Pictographic}\uFE0F?/gu, "")
    .replace(/\s+([,.!?।])/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Make sure every narration line sits next to ITS picture.
 * The AI sometimes skips a scene, numbers them wrongly or adds an extra one.
 * We match lines to the plan by their order number (or position), keep the
 * plan's order, drop empty or extra lines, and store the plan's scene number
 * in `order` so the video uses the right picture for each line.
 */
export function alignScenes(scenes: SceneInput[], planLength: number): Script["scenes"] {
  const byOrder = new Map<number, Script["scenes"][number]>();
  const orders = scenes.map((s) => s.order);
  const numbersOk = new Set(orders).size === orders.length && orders.every((o) => o >= 1 && o <= planLength);
  scenes.forEach((s, i) => {
    const order = numbersOk ? s.order : i + 1;
    const parts = cleanParts(s.parts ?? []);
    // The spoken text is the parts joined together (so word times and pictures line up);
    // when the parts are missing or broken, the plain text is used with one picture.
    const text = parts.length ? parts.map((p) => p.text).join(" ") : cleanLine(s.text);
    if (order >= 1 && order <= planLength && text) byOrder.set(order, { order, text, parts });
  });
  return [...byOrder.values()].sort((a, b) => a.order - b.order);
}

type PartInput = { text: string; visualQuery: string; mustShow?: string };
type SceneInput = { order: number; text: string; parts?: PartInput[] };

/** Clean the parts; drop the parts if fewer than 2 remain (one part = one picture anyway). */
function cleanParts(parts: PartInput[]): { text: string; visualQuery: string; mustShow: string }[] {
  const clean = parts
    .map((p) => ({ text: cleanLine(p.text), visualQuery: p.visualQuery.replace(/\s+/g, " ").trim(), mustShow: (p.mustShow ?? "").trim() }))
    .filter((p) => p.text);
  if (clean.length < 2 || clean.some((p) => !p.visualQuery)) return clean.length === 1 && clean[0]!.visualQuery ? clean : [];
  return clean.slice(0, 4);
}

/** How many cards, news graphics and people photos fit: a full video has room for more. */
export function limitsFor(format: "SHORT" | "LONG") {
  return format === "LONG" ? { cards: 8, newsCards: 10, people: 16 } : { cards: 3, newsCards: 5, people: 8 };
}

/** Normalise Unicode (NFC) so the same word is always stored the same way. */
function normalise(script: Script, format: "SHORT" | "LONG" = "SHORT"): Script {
  const limits = limitsFor(format);
  const nfc = (s: string) => s.normalize("NFC");
  return {
    ...script,
    title: nfc(script.title),
    titleOptions: script.titleOptions?.map(nfc),
    description: nfc(script.description),
    thumbnailHeadline: nfc(script.thumbnailHeadline),
    hashtags: script.hashtags.map(nfc),
    scenes: script.scenes.map((s) => ({ ...s, text: nfc(s.text) })),
    hookLines: script.hookLines.map((l) => nfc(l).trim()).filter(Boolean).slice(0, 2),
    topicChip: nfc(script.topicChip).trim(),
    emphasis: script.emphasis.map((w) => nfc(w).trim()).filter(Boolean),
    cards: script.cards
      .filter((c) => c.order > 0 && c.big.trim())
      .slice(0, limits.cards)
      .map((c) => ({ ...c, big: c.big.trim(), small: nfc(c.small).trim() })),
    followText: nfc(script.followText).trim(),
    newsCards: (script.newsCards ?? [])
      .filter((c) => c.order > 0)
      .map((c) => ({
        ...c,
        title: nfc(c.title).trim(),
        by: nfc(c.by).trim(),
        date: nfc(c.date).trim(),
        from: nfc(c.from).trim(),
        to: nfc(c.to).trim(),
        person: c.person.trim(),
        countries: c.countries.map((x) => x.trim().toLowerCase()).filter((x) => /^[a-z]{2}$/.test(x)).slice(0, 4),
        points: c.points.map((p) => ({ when: nfc(p.when).trim(), label: nfc(p.label).trim() })).filter((p) => p.when).slice(0, 4),
      })),
    people: trustedPeople(script.people ?? [], limits.people),
    chapterTitles: (script.chapterTitles ?? []).map((t) => nfc(t).trim()).filter(Boolean),
    // Not filtered: the position must match the research's hook moments.
    shortHooks: (script.shortHooks ?? []).map((t) => nfc(t).trim()),
  };
}

/**
 * Keep only news cards we can trust:
 *  - quote: only when the research really has quoted words (never an invented quote),
 *  - headline: only one of the REAL headlines this topic came from (copied exactly),
 *  - every card needs what it shows (a timeline needs 2 points, a trip 2 cities ...),
 *  - one card per scene, at most 5.
 */
export function trustedNewsCards(
  cards: Script["newsCards"],
  research: Pick<Research, "facts" | "summary">,
  headlines: { title: string; publisher: string }[] = [],
  max = 5,
  /** Full videos: a headline the AI did not copy exactly is dropped (politics: the topic's own headline is used). */
  exactHeadline = false,
): Script["newsCards"] {
  const quoted = research.facts.some((f) => /["“”]/.test(f.claim)) || /["“”]/.test(research.summary);
  const norm = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  const real = new Map(headlines.map((h) => [norm(h.title), h]));
  const used = new Set<number>();
  const out: Script["newsCards"] = [];
  for (const c of cards) {
    if (used.has(c.order) || out.length >= max) continue;
    let card = c;
    if (c.kind === "quote" && (!quoted || !c.title || !c.by)) continue;
    if (c.kind === "headline") {
      const match = real.get(norm(c.title)) ?? (exactHeadline ? undefined : headlines[0]);
      if (!match) continue;
      card = { ...c, title: match.title, by: match.publisher || c.by };
    }
    if (c.kind === "timeline" && c.points.length < 2) continue;
    if (c.kind === "trip" && (!c.from || !c.to)) continue;
    if (c.kind === "flags" && c.countries.length === 0) continue;
    if (c.kind === "photo" && !c.person) continue;
    if (c.kind === "compare") {
      // A record comparison: 2-3 bars, every bar a number that is really in the facts.
      const known = factNumbers(research);
      const bars = c.points.filter((p) => {
        const v = compareValue(p.when);
        return v !== null && v > 0 && known.has(String(v)) && p.label.trim();
      });
      if (bars.length < 2) continue;
      card = { ...card, points: bars.slice(0, 3) };
    }
    used.add(c.order);
    out.push(card);
  }
  return out;
}

/**
 * People named in the narration: a full English name (2+ words) is needed to find the right photo.
 * One entry per person per scene, at most 8.
 */
export function trustedPeople(people: Script["people"], max = 8): Script["people"] {
  const seen = new Set<string>();
  const out: Script["people"] = [];
  for (const p of people) {
    const person = p.person.replace(/\s+/g, " ").trim();
    const name = p.name.normalize("NFC").trim();
    if (p.order <= 0 || person.split(" ").filter((w) => w.length > 1).length < 2 || !name) continue;
    const key = `${p.order}|${person.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ order: p.order, person, name, role: p.role.normalize("NFC").trim() });
    if (out.length >= max) break;
  }
  return out;
}

/** Tidy the AI's answer: Unicode, clean lines, and each line matched to its picture. */
function finish(script: Script, planLength: number, language: Language, format: "SHORT" | "LONG" = "SHORT"): Script {
  const tidy = normalise(script, format);
  const scenes = alignScenes(tidy.scenes, planLength);
  if (scenes.length === 0) throw new Error(`The ${language} script came back without any narration.`);
  return { ...tidy, scenes };
}

/** CONTENT RULES V3 applies to Style V2 shorts that are not news / politics videos. */
export function isV3(input: Pick<ScriptInput, "format" | "politics">): boolean {
  return contentRules() === "v3" && videoStyle() === "v2" && input.format === "SHORT" && !input.politics;
}

const cleanTitle = (title: string) => stripLabels(title).replace(/\s*#[\p{L}\p{M}\p{N}_]+/gu, "").trim();

/** TITLE RULES: the best of the AI's title and its titleOptions (plain code, no AI call). TITLE_RULES=v1 = the AI's title. */
export function bestTitle(script: Pick<Script, "title" | "titleOptions" | "topicChip">, research: Pick<Research, "subject" | "focus"> & Partial<Pick<Research, "facts" | "summary">>, numberFree = false): string {
  const own = cleanTitle(script.title);
  if (!titleRulesOn()) return own;
  const known = research.facts?.length ? factNumbers({ facts: research.facts, summary: research.summary ?? "" }) : undefined;
  const nepal = /nepal/i.test([research.subject, research.focus, research.summary ?? "", ...(research.facts ?? []).map((f) => f.claim)].join(" "));
  const ctx = { subject: subjectWords(research.subject, research.focus, script.topicChip), known, nepal, numberFree };
  const best = titleWithNepal(pickTitle([own, ...(script.titleOptions ?? []).map(cleanTitle)], ctx), { nepal, subject: subjectWords(research.subject) });
  const left = titleProblems(best);
  console.log(`[title] "${best}"${best !== own ? ` instead of "${own}"` : ""}${left.length ? ` (still: ${left.join(", ")})` : ""}`);
  return best;
}

/**
 * The description's first line must tell something new (2026-12-28: "Nepal's calendar is 57 years ahead" under a title that
 * says the same). A line that repeats the title is swapped for the first line of the story that does not. No AI call.
 */
export function freshDescription(script: Pick<Script, "title" | "description" | "scenes">): string {
  const lines = script.description.split("\n").map((l) => l.trim()).filter(Boolean);
  const isQuestion = (l: string) => /[?？]\s*$/.test(l);
  const facts = lines.filter((l) => !isQuestion(l));
  if (facts.some((l) => !repeatsTitle(l, script.title))) return script.description;
  const middle = [...script.scenes].sort((a, b) => a.order - b.order).slice(1, -1);
  const fresh = middle.map((s) => s.text.trim()).find((t) => t.length >= 20 && t.length <= 200 && !isQuestion(t) && !repeatsTitle(t, script.title));
  return fresh ? [fresh, ...lines.filter(isQuestion)].join("\n") : script.description;
}

/**
 * CONTENT RULES V3, after the AI answered (plain code, no AI call, so it is free):
 *   1. HOOK: scene 1 becomes the strongest of the AI's hook options (number first, short, names the subject).
 *   2. PICTURES: a line part whose picture does not name the subject ("football field" in a rhino video)
 *      gets the scene's own planned view of the subject instead.
 *   3. HOOK TEXT on frame 1 shows the number in digits (from the first number card) when the AI left it out.
 *   4. TITLE / DESCRIPTION: no "TITLE:" labels, no hashtags inside the description.
 *   5. THUMBNAIL words repeat the title's number.
 * `hookStrong` = false when even the best hook has no number or comparison (the caller asks once more).
 */
export function applyV3(script: Script, research: Pick<Research, "subject" | "focus" | "visualPlan"> & Partial<Pick<Research, "facts" | "summary">>, hookOk?: (line: string) => boolean, numberFree = false): { script: Script; hookStrong: boolean; hookScore: number } {
  const subject = subjectWords(research.subject, research.focus);
  const out: Script = { ...script, scenes: script.scenes.map((sc) => ({ ...sc, parts: sc.parts.map((p) => ({ ...p })) })) };

  // 1. The strongest hook.
  const first = out.scenes[0];
  let hookStrong = true;
  let hookScore = 0;
  if (first && first.order === 1) {
    const hooks = [first.text, ...(out.hookOptions ?? [])].map(cleanLine);
    // STORY NUMBER: a hook with the number both languages use wins over a "stronger" one with another number.
    const right = hookOk ? hooks.filter((h) => h && hookOk(h)) : [];
    const best = pickBestHook(right.length ? right : hooks, { subject: [...subject, ...subjectWords(out.topicChip)], numberFree });
    if (best) {
      hookScore = best.score;
      hookStrong = hookIsStrong(best.text, numberFree);
      if (best.text && best.text !== first.text) {
        console.log(`Hook: using "${best.text}" (score ${best.score}: ${best.reasons.join(", ")}) instead of "${first.text}".`);
        out.scenes[0] = { order: 1, text: best.text, parts: [] };
      }
    }
  }

  // 2. Every part shows the subject.
  if (subject.length) {
    for (const sc of out.scenes) {
      const plan = research.visualPlan[sc.order - 1];
      if (!plan) continue;
      const views = [plan.visualQuery, plan.altQuery, plan.backupQuery].filter((q): q is string => Boolean(q?.trim()));
      sc.parts = sc.parts.map((part, k) => {
        if (namesSubject(part.visualQuery, subject) || namesSubject(part.mustShow, subject)) return part;
        const named = namedInLine(part.visualQuery, sc.text);
        if (named && !out.mentions.some((m) => m.order === sc.order)) out.mentions = [...out.mentions, { order: sc.order, word: named, name: part.visualQuery.trim(), kind: "thing" }];
        const view = views[k % Math.max(1, views.length)] ?? plan.visualQuery;
        console.log(`Pictures: "${part.visualQuery}" is off the subject, using "${view}".`);
        return { ...part, visualQuery: view, mustShow: plan.mustShow || part.mustShow };
      });
    }
  }

  // 3. The number in digits on frame 1.
  const hookText = out.scenes[0]?.text ?? "";
  if (out.hookLines.length && hasNumber(hookText) && !/[0-9०-९]/.test(out.hookLines.join(" "))) {
    const card = out.cards.find((c) => c.order <= 2 && /[0-9]/.test(c.big));
    if (card) {
      const line = `${card.big} ${card.small}`.trim().split(/\s+/).slice(0, 4).join(" ");
      const at = Math.min(out.hookLines.length - 1, Math.max(0, out.hookHighlight ?? 0));
      out.hookLines = out.hookLines.map((l, i) => (i === at ? line : l));
    }
  }

  // HOOK RULES: "1979 / UNESCO" on frame 1 becomes the spoken hook sentence.
  const frameText = hookRulesOn() && out.hookLines.length ? frameTextFromHook(out.hookLines, hookText) : null;
  if (frameText) {
    console.log(`Hook text: "${frameText.join(" / ")}" instead of "${out.hookLines.join(" / ")}".`);
    out.hookLines = frameText;
    out.hookHighlight = Math.max(0, frameText.findIndex((l) => hasNumber(l)));
  }

  // 4. Clean title and description.
  out.title = bestTitle(out, research, numberFree);
  out.description = stripLabels(out.description)
    .split("\n")
    .map((l) => l.replace(/(^|\s)#[\p{L}\p{M}\p{N}_]+/gu, "").trimEnd())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  out.description = freshDescription(out);

  // 5. The thumbnail repeats the title's number.
  const titleNumbers = numbersOf(out.title);
  if (titleNumbers.length && !thumbnailMatchesTitle(out.thumbnailHeadline, out.title)) {
    // The hook line with the number ("100 → 752 rhinos") first, else both hook lines, else the title's numbers + topic.
    const options = [...out.hookLines, out.hookLines.join(" "), `${titleNumbers.slice(0, 2).join(" → ")} ${out.topicChip}`.trim()];
    const pick = options.find((o) => o && thumbnailMatchesTitle(o, out.title)) ?? options.at(-1)!;
    out.thumbnailHeadline = pick.split(/\s+/).slice(0, 5).join(" ");
  }

  // 6. At most 2 number cards: the "before" and "after" (the review: too many numbers lose phone viewers).
  out.cards = out.cards.slice(0, MAX_SHORT_CARDS);
  return { script: out, hookStrong, hookScore };
}

const WEAK_HOOK = "the hook has no big number or comparison";
const NO_STORY_NUMBER = "the hook does not say the story's number";

/** What is still wrong with a V3 short after applyV3 (empty = fine). */
export function v3Problems(p: { script: Script; hookStrong: boolean }, fix?: { language: Language; numberFree?: boolean }, hookOk?: (line: string) => boolean): string[] {
  const lines = [...p.script.scenes].sort((a, b) => a.order - b.order).map((sc) => sc.text);
  const out = [...(p.hookStrong ? [] : [WEAK_HOOK]), ...scriptProblems({ lines, title: p.script.title })];
  // FIX LIST (2026-12-10): surprise-first hook, 25-30 s, a short question at the end.
  if (fix) for (const r of retentionProblems({ lines, ...fix })) if (!(r.includes("surprise") && out.includes(WEAK_HOOK))) out.push(r);
  if (hookOk && lines[0] && !hookOk(lines[0])) out.push(NO_STORY_NUMBER);
  return out;
}

/** HOOK RULES: what a hook has to be. Patterns in [brackets], no example facts: the AI copies them. */
const HOOK_SENTENCE_NOTE = `The hook is a FULL SENTENCE with a verb that says what is surprising, like a person telling a friend: "[number] [things] [live/hide/survive] in one [place]."
  Never a label like "[year] [award] [name]" or "[number] [name]": a sign on a wall is not a surprise. A year is a date, not a surprise: say what happened.
  Scene 1, every hookOption and the hookLines follow this.`;

/** The note added to the prompt when we ask again: one sentence per problem. */
export function retryNote(problems: string[]): string {
  const say: string[] = [];
  for (const p of problems) {
    if (p === WEAK_HOOK) say.push("Scene 1 and every hookOption MUST say the big number or comparison from the facts in the first 4 words.");
    else if (p === NO_STORY_NUMBER) say.push("Scene 1 and every hookOption MUST say THE STORY'S NUMBER given above, and no other number.");
    else if (p.startsWith("worn-out line")) say.push(`Your last answer used a worn-out line (${p.replace("worn-out line: ", "")}). Write the middle scene in fresh words that fit THIS subject.`);
    else if (p.includes("repeats the title")) say.push('Your last line repeated the title. End with ONE new vivid detail or a short question that flows back into the hook; never start it with "That\'s why".');
    else if (p.includes("surprise first")) say.push('Scene 1 must SAY THE SURPRISE in its first 4 words (a number, a record or a comparison). Never start with "Discover", "Learn", "Meet" or "Did you know".');
    else if (p === LABEL_HOOK || p === YEAR_HOOK) say.push(HOOK_SENTENCE_NOTE);
    else if (p.startsWith("too long")) say.push(`Your script was ${p.replace("too long ", "")}: it must take only 25-30 seconds. Keep ONE fact and its payoff, cut every side fact, and use shorter sentences.`);
    else if (p.startsWith(TOO_SHORT)) say.push(`Your script was ${p.replace(`${TOO_SHORT} `, "")}: it must take 25-30 seconds. Give each middle scene a second short sentence with one more detail FROM THE FACTS. No new numbers, no empty words, and keep the hook short.`);
    else if (p.includes("short question")) say.push('The LAST scene must be ONE short question people can answer in about 3 words, ending with "?" (e.g. "Which one would you visit?").');
  }
  return `Fix these in your new answer:\n- ${say.join("\n- ")}`;
}

export async function writeScript(input: ScriptInput): Promise<{ script: Script; costs: CostLine[] }> {
  const result = await writeScriptChecked(input);
  if (isV3(input) && !isMockAI()) {
    const fix = retentionRulesOn() ? { language: input.language, numberFree: input.numberFree } : undefined;
    const hookOk = input.storyNumber?.hookOk;
    let polished = applyV3(result.script, input.research, hookOk, input.numberFree);
    const problems = v3Problems(polished, fix, hookOk);
    // Only too short: a video that is a few seconds short is better than a night video lost to the free limit.
    // The same for a label hook (HOOK_RULES): the stricter rule must not use up the requests of the night's second story.
    const onlyShort = problems.length > 0 && problems.every((p) => p.startsWith(TOO_SHORT) || p === LABEL_HOOK || p === YEAR_HOOK);
    if (onlyShort && !input.mayAskLonger) {
      console.warn(`Script (${input.language}): ${problems.join("; ")}. Kept: the free AI requests are needed for the other scripts.`);
    } else if (problems.length) {
      // A weak hook, a worn-out middle line or an ending that repeats the title: ask ONCE more with every
      // reason in one note (one extra AI call at most, so the free Gemini limit is not used up).
      console.warn(`Script (${input.language}): ${problems.join("; ")}. Asking once more.`);
      const askAgain = () => writeScriptOnce({ ...input, extraNote: retryNote(problems) });
      const again = await askAgain().catch(async (err: Error) => {
        // "Busy" (503) often lasts only seconds, and an unanswered request is not counted: one more try after a short wait.
        if (!onlyShort || !isBusyError(err)) throw err;
        console.warn(`Script (${input.language}): the AI is busy, asking for the longer version once more in a moment.`);
        await new Promise((r) => setTimeout(r, input.busyWaitMs ?? 30_000));
        return askAgain();
      }).catch((err: Error) => {
        // Only a short script and the AI is busy now: use the script we have instead of starting the step again.
        if (!onlyShort) throw err;
        console.warn(`Script (${input.language}): no longer version (${err.message.slice(0, 120)}). Kept the first one.`);
        return { script: result.script, costs: [] as CostLine[] };
      });
      const second = applyV3(again.script, input.research, hookOk, input.numberFree);
      result.costs.push(...again.costs);
      // Keep the answer with fewer problems (a tie: the stronger hook).
      const secondProblems = v3Problems(second, fix, hookOk);
      if (secondProblems.length < problems.length || (secondProblems.length === problems.length && second.hookScore >= polished.hookScore)) polished = second;
      const left = v3Problems(polished, fix, hookOk);
      if (left.length) console.warn(`Script (${input.language}): still ${left.join("; ")} (kept the better answer).`);
    }
    result.script = polished.script;
  } else if (!input.politics && !isMockAI() && titleRulesOn()) {
    result.script.title = bestTitle(result.script, input.research); // full videos
  }
  if (result.costs.length) console.log(`Script (${input.language}): written by ${[...new Set(result.costs.map((c) => c.provider))].join(", ")} (${result.costs.length} request(s)).`);
  // News graphics only for news / politics videos, and only the ones we can trust.
  result.script.newsCards =
    (input.politics || fullCardsFor(input)) && !isMockAI()
      ? trustedNewsCards(
          result.script.newsCards,
          input.research,
          input.headlines,
          input.format === "SHORT" && !input.politics ? PERSON_SHORT_MAX_CARDS : limitsFor(input.format).newsCards,
          !input.politics,
        )
      : input.politics || fullCardsFor(input)
        ? result.script.newsCards
        : shortGraphicsFor(input) && !isMockAI()
          ? trustedNewsCards(result.script.newsCards.filter((c) => c.kind === "compare" || c.kind === "timeline"), input.research, [], SHORT_MAX_GRAPHICS, true) // the worker checks the numbers again
          : [];
  if (input.format !== "LONG") result.script.chapterTitles = [];
  else {
    result.script.popText = "";
    result.script.payoffText = "";
  }
  // Fix list: the pinned comment asks the same question as the last line (one question, more comments).
  if (isV3(input) && retentionRulesOn() && !isMockAI()) {
    const last = [...result.script.scenes].sort((a, b) => a.order - b.order).at(-1)?.text ?? "";
    const question = last.split(/(?<=[.!।])\s+/).at(-1)?.trim() ?? "";
    if (/[?？]$/.test(question)) result.script.commentQuestion = question;
  }
  if (!input.politics) result.script.people = [];
  result.script.mentions = clipFlowOn() ? trueMentions(result.script.mentions, result.script.scenes) : [];
  result.script.choices = clipFlowOn() && input.format === "SHORT" ? trueChoices(result.script.choices, result.script.scenes) : [];
  return result;
}

async function writeScriptChecked(input: ScriptInput): Promise<{ script: Script; costs: CostLine[] }> {
  const first = await writeScriptOnce(input);
  if (!input.politics) return first;
  // Politics: no judgement words ("corrupt", "failed", "hero" ...). Found some? Ask once more.
  const found = judgementWordsIn(scriptText(first.script));
  if (found.length === 0) return first;
  console.warn(`Script (${input.language}): not neutral (${found.join(", ")}). Asking again.`);
  const again = await writeScriptOnce({
    ...input,
    extraNote: `Your last answer used judgement words (${found.join(", ")}). This is a NEUTRAL politics video: write it again with only facts and neutral words.`,
  });
  const still = judgementWordsIn(scriptText(again.script));
  if (still.length) throw new Error(`The ${input.language} politics script was not neutral twice (${still.join(", ")}). Will retry later.`);
  return { script: again.script, costs: [...first.costs, ...again.costs] };
}

async function writeScriptOnce(input: ScriptInput): Promise<{ script: Script; costs: CostLine[] }> {
  // Practice mode: no API call, no cost.
  if (isMockAI()) return { script: mockScript({ ...input, politics: input.politics }), costs: [] };
  const { system, prompt } = scriptPrompt(input);

  return withGeminiBackup(`Script (${input.language})`, () => scriptWithClaude(input, system, prompt), () => scriptWithGemini(input, system, prompt));
}

async function scriptWithGemini(input: ScriptInput, system: string, prompt: string): Promise<{ script: Script; costs: CostLine[] }> {
  const costs: CostLine[] = [];
  let { value, cost } = await askGeminiJson(ScriptSchema, { system, prompt });
  costs.push(cost);
  let script = finish(value, input.research.visualPlan.length, input.language, input.format);
  if (input.language === "ne" && !looksNepali(script)) {
    // The answer came back in English: ask once more, saying so plainly.
    console.warn("Script: the Nepali script came back in English. Asking again.");
    ({ value, cost } = await askGeminiJson(ScriptSchema, {
      system,
      prompt: `${prompt}\n\nYour last answer was in ENGLISH. Write it again, this time in NEPALI (Devanagari).`,
    }));
    costs.push(cost);
    script = finish(value, input.research.visualPlan.length, input.language, input.format);
    // Never make a "Nepali" video in English: fail, so the step is retried later.
    if (!looksNepali(script)) throw new Error("The Nepali script came back in English twice. Will retry later.");
  }
  return { script, costs };
}

async function scriptWithClaude(input: ScriptInput, system: string, prompt: string): Promise<{ script: Script; costs: CostLine[] }> {
  const model = currentModel();
  const costs: CostLine[] = [];
  let response = await askClaudeForScript(model, system, prompt, input.format);
  costs.push(claudeCost(model, response.usage));
  if (input.language === "ne" && response.parsed_output && !looksNepali(finish(response.parsed_output, input.research.visualPlan.length, "ne", input.format))) {
    // The answer came back in English: ask once more, saying so plainly.
    console.warn("Script: the Nepali script came back in English. Asking Claude again.");
    response = await askClaudeForScript(model, system, `${prompt}\n\nYour last answer was in ENGLISH. Write it again, this time in NEPALI (Devanagari).`, input.format);
    costs.push(claudeCost(model, response.usage));
    // Never make a "Nepali" video in English.
    if (response.parsed_output && !looksNepali(finish(response.parsed_output, input.research.visualPlan.length, "ne", input.format))) {
      throw new Error("The Nepali script came back in English twice.");
    }
  }
  if (response.stop_reason === "refusal") throw new Error(`Script request (${input.language}) was declined by the model.`);
  if (!response.parsed_output) throw new Error(`Could not read the ${input.language} script from the model.`);

  return { script: finish(response.parsed_output, input.research.visualPlan.length, input.language, input.format), costs };
}

function askClaudeForScript(model: string, system: string, prompt: string, format: "SHORT" | "LONG" = "SHORT") {
  // Room for thinking AND the long JSON script (with 16000 a short's script was cut off half-way;
  // a full 4-5 minute video needs about twice a short's room again).
  // Above ~21,000 max_tokens the SDK refuses a request without streaming unless we set our own
  // timeout, so we do (the answer still comes in one piece).
  // A full video's Nepali script was cut off at 64000 (thinking + long Devanagari text used it all),
  // so LONG gets more room and medium effort (less thinking, same script rules).
  const long = format === "LONG";
  return claude().beta.messages.parse(
    {
      model,
      max_tokens: long ? 100000 : 32000,
      ...fallbackOptions(),
      output_config: { effort: long ? "medium" : "high", format: betaZodOutputFormat(ScriptSchema) },
      system,
      messages: [{ role: "user", content: prompt }],
    },
    { timeout: (long ? 30 : 15) * 60_000 },
  );
}
