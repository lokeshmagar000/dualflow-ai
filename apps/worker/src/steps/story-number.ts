/**
 * STORY NUMBER (2026-12-25; part of SHORT FACTS, SHORT_FACTS=off = not used): the Nepali and the English video of one
 * story say the SAME number.
 *
 * The two scripts are written by two separate AI requests, and each was only checked against the facts. The fact "lives
 * at 3,000-4,500 m" let the English video say 3,000 and the Nepali one 4,500: both "in the facts", but different.
 * Now plain code picks one fact and one number from the checked facts. The same facts always give the same choice, so
 * both languages (and a later remake of one language) get the same number without talking to each other.
 */
import { nepaliDigits, type Language } from "@dualflow/shared";
import type { Script } from "@dualflow/ai";
import { smallMeasures, unsupportedNumbers } from "@dualflow/video";
import { numbersOf } from "../topic-numbers";

export type StoryNumber = {
  /** The number of the hook, the title and the thumbnail, as plain digits ("4500", "50000000"). */
  lead: string;
  /** The checked fact it comes from: it says what the number measures. */
  claim: string;
  /**
   * Every number the two scripts may say: the lead, the others of the same fact or the topic's title, and the small
   * measures of all facts with their unit ("8 meters").
   */
  allowed: string[];
  /** The facts for the number fix: the lead's fact and the facts without another number. */
  facts: string[];
};

const isYear = (n: string) => /^(1[89]|20)\d\d$/.test(n);
/** "(9,800-14,800 ft)": the same height in other units would be a second number for the same thing. */
const withoutConversions = (claim: string) => claim.replace(/\s*\([^)]*\d[^)]*\b(ft|feet|mi|miles|lbs?|inches|in|acres?|sq mi)\b[^)]*\)/gi, "");
/** "3,000-4,500 m", "between 3,000 and 4,500 m", "from 3,000 to 4,500": the first end of a range. */
const RANGE = /(\d[\d,]*(?:\.\d+)?)(?:\s*(?:m|km|cm|kg|metres|meters|kilograms|kilometres|kilometers))?\s*(?:[-–—]|\bto\b|\band\b)\s*(\d[\d,]*(?:\.\d+)?)/i;

/** "Rose from 121 to 355" is a before and an after, not a range: both numbers are the story. */
const CHANGE = /\b(rose|risen|grew|grown|increas\w*|climbed|jumped|fell|fallen|dropped|declin\w*|shr[aiu]nk\w*|doubled|tripled)\b/i;

/** The one number of a story, or null when no checked fact has a number above 12 or a small measure ("8 meters"). */
export function storyNumberFor(facts: string[], topicTitle: string): StoryNumber | null {
  const inTitle = numbersOf(topicTitle);
  const claims = facts.map((claim) => {
    const text = withoutConversions(claim);
    const range = CHANGE.test(text) ? null : /\b(between|from|range|ranging|elevations?|altitudes?|heights?|weigh\w*)\b/i.test(text) || /\d\s*[-–—]\s*\d/.test(text) ? text.match(RANGE) : null;
    const low = range && Number(range[1]!.replace(/,/g, "")) < Number(range[2]!.replace(/,/g, "")) ? numbersOf(range[1]!) : [];
    // A range has two true ends; both videos use the higher one (unless the topic's title has the lower one).
    const numbers = numbersOf(text).filter((n) => !low.includes(n) || inTitle.includes(n));
    return { claim: text, numbers };
  });
  const withNumber = claims.filter((c) => c.numbers.length);
  // The topic's own number when a fact confirms it, else the first fact with a real number (a year only if nothing else).
  const best =
    withNumber.find((c) => c.numbers.some((n) => inTitle.includes(n))) ?? withNumber.find((c) => c.numbers.some((n) => !isYear(n))) ?? withNumber[0];
  const measures = [...new Set(claims.flatMap((c) => smallMeasures(c.claim)))];
  if (!best) {
    // Only small measures ("8 meters deep"): the topic's own one, else the first. Both languages get the same.
    const lead = smallMeasures(topicTitle).find((m) => measures.includes(m)) ?? measures[0];
    if (!lead) return null;
    return { lead, claim: claims.find((c) => smallMeasures(c.claim).includes(lead))!.claim, allowed: measures, facts: claims.map((c) => c.claim) };
  }
  const lead = best.numbers.find((n) => inTitle.includes(n)) ?? best.numbers.find((n) => !isYear(n)) ?? best.numbers[0]!;
  const confirmedInTitle = inTitle.filter((n) => withNumber.some((c) => c.numbers.includes(n)));
  const allowed = [...new Set([lead, ...best.numbers, ...confirmedInTitle, ...measures])];
  return { lead, claim: best.claim, allowed, facts: [best.claim, ...claims.filter((c) => c !== best && c.numbers.every((n) => allowed.includes(n))).map((c) => c.claim)] };
}

/** Does this text say the story's number, in digits or in words, in either language? */
export const saysStoryNumber = (text: string, story: StoryNumber): boolean => !story.lead || numbersOf(text).includes(story.lead) || smallMeasures(text).includes(story.lead);

/** "4500" -> "4,500", a year or a small measure ("8 meters") as it is. */
const shown = (n: string) => (isYear(n) || !Number(n) ? n : Number(n).toLocaleString("en-US"));

/** What the script writer is told. The other language's writer gets exactly the same text. */
export function storyNumberRule(story: StoryNumber): string {
  const others = story.allowed.filter((n) => n !== story.lead);
  return `THE STORY'S NUMBER (the Nepali and the English video must say the same one): ${shown(story.lead)}
- It comes from this fact: "${story.claim}". Say it ONLY for what this fact measures (the date of a collision is not the age of a fossil).
- Scene 1, every hookOption, the title, every titleOption, the thumbnailHeadline and the hookLines use this number.
- ${others.length ? `The only other numbers above 12 or small measures you may say: ${others.map(shown).join(", ")}.` : "Say no other number above 12 and no other measure."} If another fact has a number, tell that fact without it.
- Never swap it for a rounded number, the other end of a range or another unit (feet, miles).`;
}

/** The first number of a text as it is written there, with its scale word: "50 million", "४ हजार", "4,500". */
export function numberPhrase(text: string): string {
  return text.match(/[\d०-९][\d०-९,]*(?:\.[\d०-९]+)?(?:\s*(?:hundred|thousand|million|billion|lakh|crore|सय|हजार|लाख|करोड|अर्ब)(?![\p{L}\p{M}]))?/iu)?.[0] ?? "";
}

/** A short with fewer lines than this is no story. */
const MIN_SCENES = 4;

/** For a story whose facts have no number to lead with: only what the facts say may be said. */
export const factsOnly = (facts: string[]): StoryNumber => ({ lead: "", claim: "", allowed: facts, facts });

type StoryScript = Pick<Script, "scenes" | "cards" | "title" | "thumbnailHeadline" | "description" | "hookLines"> & Partial<Pick<Script, "commentQuestion" | "hookOptions" | "titleOptions" | "topicChip" | "popText" | "payoffText">>;

/**
 * The last step, free (no AI request): what the number fix could not repair, or when no request was left for it.
 * A wrong number is taken out, never changed into another one. When the whole line is one wrong sentence, the line is
 * replaced by a right one the writer also gave (hook, question), or a middle line is left out.
 * Returns the scenes that still have a wrong number; the caller must not make a video from them.
 */
export function keepStoryNumber(script: StoryScript, language: Language, story: StoryNumber): number[] {
  const wrong = (text: string | undefined) => unsupportedNumbers([text ?? ""], story.allowed).length > 0;
  const withoutWrong = (text: string) => text.split(/(?<=[.!?।])\s+/).filter((s) => !wrong(s)).join(" ").trim();
  const left: number[] = [];
  const last = Math.max(...script.scenes.map((s) => s.order));
  /** A right line for a scene that is one wrong sentence, from texts the AI already wrote. */
  const instead = (order: number): string | undefined => {
    const lines = order === 1 ? [...(script.hookOptions ?? []), ...(script.titleOptions ?? []), script.title] : order === last ? [script.commentQuestion ?? ""] : [];
    const good = lines.map((t) => t.trim()).filter((t) => t && !wrong(t));
    return good.find((t) => saysStoryNumber(t, story)) ?? good[0];
  };
  script.scenes = script.scenes.map((s) => {
    if (s.order === 1 && !saysStoryNumber(s.text, story)) {
      const hook = (script.hookOptions ?? []).find((h) => saysStoryNumber(h, story) && !wrong(h));
      if (hook) {
        console.log(`[numbers] ${language}: hook "${s.text}" does not say ${story.lead}, using "${hook}"`);
        return { ...s, text: hook, parts: [] };
      }
    }
    if (!wrong(s.text)) return s;
    const text = withoutWrong(s.text);
    if (!text) {
      const other = instead(s.order);
      if (other) {
        console.log(`[numbers] ${language}: scene ${s.order} was one sentence with another number ("${s.text}"), using "${other}"`);
        return { ...s, text: /[.!?।]$/.test(other) ? other : `${other}${language === "ne" ? "।" : "."}`, parts: [] };
      }
      left.push(s.order);
      return s;
    }
    console.log(`[numbers] ${language}: scene ${s.order}, a sentence with another number was taken out ("${s.text}")`);
    // The pieces that are still complete keep their pictures; else the line has one picture.
    const parts = s.parts.filter((p) => text.includes(p.text));
    return { ...s, text, parts: parts.map((p) => p.text).join(" ") === text ? parts : [] };
  });
  // A middle line can go when the story still has a start, a middle and an end. The other lines keep their order numbers,
  // because the picture plan is linked to them.
  for (const order of [...left]) {
    if (order === 1 || order === last || script.scenes.length <= MIN_SCENES) continue;
    console.log(`[numbers] ${language}: scene ${order} was left out, its only sentence has another number ("${script.scenes.find((s) => s.order === order)!.text}")`);
    script.scenes = script.scenes.filter((s) => s.order !== order);
    script.cards = script.cards.filter((c) => c.order !== order);
    left.splice(left.indexOf(order), 1);
  }
  script.cards = script.cards.filter((c) => !wrong(c.big));
  // On-screen texts. The title comes from the writer's other titles, else its number becomes the story's number.
  if (wrong(script.title)) {
    const other = (script.titleOptions ?? []).filter((t) => t.trim() && !wrong(t));
    const better = other.find((t) => saysStoryNumber(t, story)) ?? other[0];
    if (better) {
      console.log(`[numbers] ${language}: title "${script.title}" has another number, using "${better}"`);
      script.title = better;
    }
  }
  const lead = shown(story.lead).replace(/[^\d,.]+$/, "");
  if (wrong(script.thumbnailHeadline)) {
    const number = numberPhrase(wrong(script.title) ? "" : script.title);
    const shown = number || (saysStoryNumber(script.scenes[0]?.text ?? "", story) ? lead : "");
    script.thumbnailHeadline = `${language === "ne" ? nepaliDigits(shown) : shown} ${script.topicChip ?? ""}`.trim() || script.title;
  }
  if (script.hookLines.some(wrong)) script.hookLines = [script.thumbnailHeadline];
  if (wrong(script.description)) script.description = script.description.split("\n").map(withoutWrong).filter(Boolean).join("\n") || script.title;
  if (wrong(script.popText)) script.popText = "";
  if (wrong(script.payoffText)) script.payoffText = "";
  if (left.length) console.warn(`[numbers] ${language}: scene ${left.join(", ")} still says a number the other language does not say`);
  return left;
}
