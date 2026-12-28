/**
 * ON SUBJECT (2026-12-22; ON_SUBJECT=off = the older prompt blocks): the rules for a normal V3 short, said ONCE.
 *
 * Before, one prompt held the newest rules AND older ones that said the opposite ("each part is another view of the
 * subject" / "give each part a DIFFERENT picture: people, a map, a city"), and the same example facts (birds, rhinos,
 * the gorge) stood in the topic, research and script prompts, so the AI made those topics again.
 * Here: one picture rule, patterns in [brackets] instead of example facts, and the video's own story shape.
 */
import { endingRule, pickScriptShape, shortUpgradesOn } from "@dualflow/shared";

const HOOK_PATTERNS = `"[number] [things] in one [place]." / "[number] times [bigger/deeper/older] than [something famous]." / "[old number] left. Now [new number]."`;

const PICTURE_CORE = (subject: string) => `- ${subject} is on screen in EVERY scene. Change the VIEW, not the subject: from far, close up, a detail, moving, from above,
  its young, people with it. Never the same view twice in a row.
- A side word never gets its own picture: "as heavy as a car" still shows ${subject}. Only when the video compares two
  things are both of them the subject.
- A reason or a number is shown ON the subject too (few left = one alone; many = a big group).`;

/** A prompt line that may be switched off. */
const withLine = (line: string) => (line ? `${line}\n` : "");

/** A graphic can only compare numbers that stand in one checked fact, so the research has to keep them together. */
const COMPARE_FACT_RULE = () =>
  shortUpgradesOn()
    ? `- When a page compares the subject with something else in the same unit, or gives an old and a new count with their years, keep both
  numbers in ONE fact. Never look for a comparison the pages do not have.`
    : "";

/** Research: the visual plan of a normal short. */
export function subjectPlanRules(title: string): string {
  const shape = pickScriptShape(title);
  return `How to build the visual plan. Shorts: 5-7 scenes, 25-30 seconds in total. ONE surprising fact, ONE payoff, no side facts.
STORY SHAPE of this video: ${shape.flow}. (If the facts cannot fill this shape truthfully, use Hook > Why > Payoff > Question.)
- Each scene is ONE spoken idea: one short sentence, about 3-5 seconds of speech. "idea" says the real fact, with its number.
- Scene 1 (purpose "hook"): ONE sentence under 8 words that SAYS THE SURPRISE in its first 4 words. Patterns, to fill only
  with this topic's facts: ${HOOK_PATTERNS}
  NEVER start with "Discover", "Learn", "Meet", "Explore", "Here's", "Did you know", a greeting or the topic name.
- Scene 2 (purpose "point"): ${shape.second}. Viewers decide here: no slow set-up, no repeat of the hook.
- 1-3 more scenes (purpose "point" or "example"): ${shape.middle}.
- The second-to-last scene (purpose "payoff"): ${shape.payoff}.
- The last scene (purpose "loop_back"): ONE short question for the comments that people can answer in about 3 words.
  No "comment below", no "like and follow", no goodbye.
${withLine(endingRule(title))}${withLine(COMPARE_FACT_RULE())}- No "open_loop" scene. At most 3 numbers in the whole short. Plain words a 12-year-old knows.
- A story about ONE real person: Who > What makes them a legend > Payoff. Every claim about them needs a source; never round up
  or invent counts. The "who" scene sets "newsPhoto" to their full name + what they are, so a REAL photo is found.

PICTURES (viewers leave when the pictures show other things):
- "subject" = the one thing a camera can film that the video is about.
${PICTURE_CORE("The subject")}
- "visualQuery" always NAMES the subject (never only its place or its food) and is something a camera can film: no text, charts, logos
  or famous people. "altQuery" = another view of the subject. "mustShow" = exactly what must be seen, with the subject in it.
- "heroShot" = the most striking real picture of the subject. It plays under the hook and is the thumbnail.
- "broll" = 6-10 more views of THE SUBJECT ITSELF, each query with its name. Never things around the topic, never a map.
- "newsPhoto" only for a real event or a named person. Leave it empty otherwise.
- "shot": mix wide, close, macro, aerial, tracking. The payoff is close or macro. Never the same shot type 3 times in a row.
- ACCURACY OVER VIRAL: the right species, place and time. Real footage only: no drawings, no AI images, no object on a plain background.
- No two scenes with the same visualQuery.
`;
}

/** Script: the story rules of a normal short. */
export function subjectScriptRules(title: string): string {
  const shape = pickScriptShape(title);
  return `- STORY SHAPE of this video: ${shape.flow}. Follow the scenes of the plan below. ONE fact, ONE payoff.
- Scene 1 is the hook: one sentence under 8 words, spoken in the FIRST 2 SECONDS, that SAYS THE SURPRISE in its first 4 words.
  Patterns, to fill only with the facts below: ${HOOK_PATTERNS}
  Or compare the surprise with everyday life in the first 10 words (at most 18 words).
  NEVER start with "Discover", "Learn", "Meet", "Explore", "Here's", "Did you know", "Namaste", a greeting or the topic name.
- hookOptions: write 3 DIFFERENT versions of that hook sentence (all true, all from the facts, all surprise-first). Scene 1's text is your best one.
- Scene 2: ${shape.second}. Never repeat the hook, never a slow set-up.
- The middle: ${shape.middle}.
- The "payoff" scene: ${shape.payoff}. payoffText: 2-4 of its words that pop big when it starts (target language); a value with its unit is never cut short.
- The LAST scene is ONE short question for the comments that people can answer in about 3 words, ending with "?".
  Ask about THIS subject. No "comment below", no "like and follow", no goodbye, never a summary of the title.
  commentQuestion = this same question.
${withLine(endingRule(title))}- A story about ONE real person: who they are, what makes them a legend ONLY as the facts state it, one strong payoff line, the question.
- NEVER write "But that's not even the strangest part", "but that's not all" or "but wait".
- At most 3 numbers in the WHOLE short. Plain words a 12-year-old knows (explain science with an everyday picture, not a term).
- No filler ("interestingly", "let's find out"). Each fact only once. Energetic, curious, spoken style.`;
}

/** Script: the pictures inside a line. The only picture block in the prompt (the older one is left out). */
export const subjectPartsRules = (subject: string) => `Pictures inside a line ("parts"):
- The video is about: ${subject}.
${PICTURE_CORE(subject)}
- Cut a line of more than 6 words into 2-3 parts, word for word, so the picture changes: each part is ANOTHER view of ${subject}
  that fits its words. Each part has at least 4 words. Do not cut in the middle of a name.
- visualQuery is always in ENGLISH and always NAMES the subject.
- mustShow says exactly what that picture must show, including the subject (a picture check rejects wrong pictures).`;

/** Script: title, description, hashtags and thumbnail. */
export const SUBJECT_META_RULES = `Title, description, hashtags and thumbnail (they must match the video exactly):
- title: the hook's surprise with the number and the subject, like a headline (under 70 characters).
  No clickbait the video does not answer, no hashtags in the title, never a label like "TITLE:".
- description: EXACTLY 2 short lines and nothing else: line 1 = the key fact behind the hook (NOT the title again; name the
  subject by its own name, the one people type into a search, not only by its kind),
  line 2 = the same short question as the last scene. No labels like "DESCRIPTION:", no hashtags inside it.
- hashtags: 3-5 tags that name THIS video's subject and place. Our code keeps 3: the subject, #nepal and #NamasteFacts.
  Never unrelated trending tags.
- thumbnailHeadline: 2-4 words taken from the TITLE's promise, with the number in digits (Nepali: Nepali digits).
- hookLines (the big text on frame 1): the same surprise in 2 short lines, WITH the number in digits.`;
