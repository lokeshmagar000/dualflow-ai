/**
 * TITLE RULES (owner's note 4, 2026-12-22; TITLE_RULES=v1 = titles as before).
 *
 * Our own best titles start with a number and a Nepal subject. Long titles are cut off on a phone, and many of ours
 * began with "Why". So the writer now gives 3 more title options in the SAME answer (no extra AI request), and this
 * plain code picks the best one.
 */
import { contentRules, hasComparison, namesSubject, numbersOf, saysSize } from "./content-rules";

type Env = Record<string, string | undefined>;
const envOf = (): Env => (globalThis as { process?: { env: Env } }).process?.env ?? {};

export function titleRulesOn(env: Env = envOf()): boolean {
  return contentRules(env) === "v3" && !/^(v1|off|old)$/i.test((env.TITLE_RULES ?? "").trim());
}

/** Longest title we want, WITHOUT the series tail (" | Nepal Fact #12"). */
export const TITLE_MAX = 50;

/** The title's number is one of its first 5 words (owner, 2026-12-28; it was 4, which made the AI turn sentences around). */
export const NUMBER_WITHIN = 5;

/** The title lines of the script prompt. No example facts on purpose: the AI copies them. */
export const TITLE_PROMPT = `- title: the video's one surprise as a short headline, at most ${TITLE_MAX} characters.
  The exact number, in digits, is one of the first ${NUMBER_WITHIN} words, and the subject's name is near it. No number in the facts = the record or comparison first.
  Normal word order, as a person says it: "[subject] is [number] years ahead", never "[number] years ahead lives [subject]".
  A year is not a surprise: never open with one. Write a full thought, at least 4 words.
  Is the video about Nepal? Then the word Nepal is in the title.
  Say WHAT is surprising. Never open with "Why", "How", "Discover" or "Did you know" (or the same in Nepali).
  No clickbait the video does not answer, no hashtags or emojis in the title, never a label like "TITLE:".
- titleOptions: 3 more titles for the same surprise and the same number, each built differently:
  one number first, one subject first, one that compares or contrasts. The same rules as for title.`;

/** Openers that promise instead of telling. Nepali: किन (why), कसरी (how), के तपाईं... (did you), थाहा छ (do you know). */
const WEAK_OPENER = /^\s*["'“‘]?(why|how|what|discover|learn|meet|did you know|do you know|the (story|secret|truth) (of|about|behind)|किन|कसरी|के तपाई|के तपाईं|थाहा छ|जान्नुहोस्|यस्तो छ)(?![\p{L}\p{M}])/iu;

/** Length as a reader sees it: Nepali vowel signs sit on their letter, so they are not counted. */
export function titleLength(title: string): number {
  return [...title.normalize("NFC").replace(/\p{M}/gu, "").trim()].length;
}

/** The numbers of a text that can surprise: a bare year ("1979", "२०७९") is a date, not a big number. */
export function surpriseNumbers(text: string): string[] {
  return numbersOf(text).filter((n) => !/^(1[89]|20)[0-9]{2}$/.test(n));
}

const wordCount = (title: string) => title.trim().split(/\s+/).filter(Boolean).length;
const isYearFirst = (title: string) => numbersOf(title.trim().split(/\s+/)[0] ?? "").length > 0 && !surpriseNumbers(title.trim().split(/\s+/)[0]!).length;

/** "57 years ahead lives Nepal's calendar" (2026-12-28): the number was pulled to the front and the verb came before its subject. */
const TURNED_AROUND = /^\W*\d[^.?!:;,|]*\s(ahead|behind|up|high|deep|down|away|above|below|ago|old|future)\s+(is|are|lives?|lies?|sits?|stands?|runs?|hides?|goes)\s+\S/i;

/** What breaks the title rules (empty = fine). Used for the score and the log. */
export function titleProblems(title: string): string[] {
  const out: string[] = [];
  const length = titleLength(title);
  if (length > TITLE_MAX) out.push(`${length} characters (over ${TITLE_MAX})`);
  if (length < 10) out.push("too short");
  if (wordCount(title) < 4) out.push("not a full thought");
  if (WEAK_OPENER.test(title)) out.push("weak opener");
  if (isYearFirst(title)) out.push("starts with a year");
  if (surpriseNumbers(title).length && !surpriseNumbers(title.trim().split(/\s+/).slice(0, NUMBER_WITHIN).join(" ")).length) out.push("number too late");
  if (TURNED_AROUND.test(title)) out.push("turned-around sentence");
  return out;
}

export type TitleContext = {
  /** Words that name the subject, in English and in the video's language. */
  subject?: string[];
  /** Numbers the facts really have, as plain digits. A title with another number loses. */
  known?: Set<string>;
  /** The video is about Nepal: a title that says so wins ("15 minutes ahead of India" did not, 2026-12-24). */
  nepal?: boolean;
  /** The topic has no number of its own: a number earns nothing, a height or length loses (2026-12-29). */
  numberFree?: boolean;
};

const SAYS_NEPAL = /nepal|नेपाल/i;
/** "300,000 wolves roam the world" became "नेपाल: ३००,००० ब्वाँसो संसारभर घुम्छन्", as if they were Nepal's (2026-12-28). */
const SAYS_WORLD = /\b(world ?wide|global(ly)?|(around|across|in) the world)\b|संसारभर|विश्वभर/i;

/** A Nepal video whose title names neither Nepal nor the subject gets "Nepal: " in front, when it fits. */
export function titleWithNepal(title: string, ctx: TitleContext): string {
  if (!title || !ctx.nepal || SAYS_NEPAL.test(title) || SAYS_WORLD.test(title) || (ctx.subject?.length && namesSubject(title, ctx.subject))) return title;
  const named = `${/[\u0900-\u097F]/.test(title) ? "नेपाल" : "Nepal"}: ${title}`;
  return titleLength(named) <= TITLE_MAX ? named : title;
}

export function scoreTitle(title: string, ctx: TitleContext = {}): number {
  const numbers = numbersOf(title);
  const length = titleLength(title);
  let score = 0;
  if (length <= TITLE_MAX) score += 3;
  else if (length > TITLE_MAX + 15) score -= 3;
  if (length < 10) score -= 10;
  if (wordCount(title) < 4) score -= 3;
  if (isYearFirst(title)) score -= 5;
  if (ctx.numberFree) score -= saysSize(title) ? 4 : 0;
  else if (surpriseNumbers(title).length) score += titleProblems(title).includes("number too late") ? 1 : 4;
  if (hasComparison(title)) score += 1;
  if (ctx.subject?.length && namesSubject(title, ctx.subject)) score += 2;
  if (ctx.nepal && SAYS_NEPAL.test(title)) score += 2;
  if (WEAK_OPENER.test(title)) score -= 6;
  if (TURNED_AROUND.test(title)) score -= 5;
  if (ctx.known && numbers.some((n) => !ctx.known!.has(String(Number(n.replace(/,/g, "")))))) score -= 8;
  return score;
}

/** The best title of the list. A tie keeps the earlier one, so the writer's own title comes first. */
export function pickTitle(titles: string[], ctx: TitleContext = {}): string {
  const real = titles.map((t) => t.trim()).filter(Boolean);
  let best = real[0] ?? "";
  for (const t of real.slice(1)) if (scoreTitle(t, ctx) > scoreTitle(best, ctx)) best = t;
  return best;
}
