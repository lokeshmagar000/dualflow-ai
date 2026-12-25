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
import { unsupportedNumbers } from "@dualflow/video";
import { numbersOf } from "../topic-numbers";

export type StoryNumber = {
  /** The number of the hook, the title and the thumbnail, as plain digits ("4500", "50000000"). */
  lead: string;
  /** The checked fact it comes from: it says what the number measures. */
  claim: string;
  /** Every number above 12 the two scripts may say: the lead and the others of the same fact or the topic's title. */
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

/** The one number of a story, or null when no checked fact has a number above 12. */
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
  if (!best) return null;
  const lead = best.numbers.find((n) => inTitle.includes(n)) ?? best.numbers.find((n) => !isYear(n)) ?? best.numbers[0]!;
  const confirmedInTitle = inTitle.filter((n) => withNumber.some((c) => c.numbers.includes(n)));
  const allowed = [...new Set([lead, ...best.numbers, ...confirmedInTitle])];
  return { lead, claim: best.claim, allowed, facts: [best.claim, ...claims.filter((c) => c !== best && c.numbers.every((n) => allowed.includes(n))).map((c) => c.claim)] };
}

/** Does this text say the story's number, in digits or in words, in either language? */
export const saysStoryNumber = (text: string, story: StoryNumber): boolean => numbersOf(text).includes(story.lead);

/** What the script writer is told. The other language's writer gets exactly the same text. */
export function storyNumberRule(story: StoryNumber): string {
  const others = story.allowed.filter((n) => n !== story.lead);
  return `THE STORY'S NUMBER (the Nepali and the English video must say the same one): ${Number(story.lead).toLocaleString("en-US")}
- It comes from this fact: "${story.claim}". Say it ONLY for what this fact measures (the date of a collision is not the age of a fossil).
- Scene 1, every hookOption, the title, every titleOption, the thumbnailHeadline and the hookLines use this number.
- ${others.length ? `The only other numbers above 12 you may say: ${others.map((n) => (isYear(n) ? n : Number(n).toLocaleString("en-US"))).join(", ")}.` : "Say no other number above 12."} If another fact has a number, tell that fact without it.
- Never swap it for a rounded number, the other end of a range or another unit (feet, miles).`;
}

/** The first number of a text as it is written there, with its scale word: "50 million", "४ हजार", "4,500". */
export function numberPhrase(text: string): string {
  return text.match(/[\d०-९][\d०-९,]*(?:\.[\d०-९]+)?(?:\s*(?:hundred|thousand|million|billion|lakh|crore|सय|हजार|लाख|करोड|अर्ब)(?![\p{L}\p{M}]))?/iu)?.[0] ?? "";
}

type StoryScript = Pick<Script, "scenes" | "cards" | "title" | "thumbnailHeadline" | "description" | "hookLines"> & Partial<Pick<Script, "hookOptions" | "titleOptions" | "topicChip" | "popText" | "payoffText">>;

/**
 * The last step, free (no AI request): what the number fix could not repair, or when no request was left for it.
 * A wrong number is taken out, never changed into another one. Returns the scenes that still have a wrong number.
 */
export function keepStoryNumber(script: StoryScript, language: Language, story: StoryNumber): number[] {
  const wrong = (text: string | undefined) => unsupportedNumbers([text ?? ""], story.allowed).length > 0;
  const withoutWrong = (text: string) => text.split(/(?<=[.!?।])\s+/).filter((s) => !wrong(s)).join(" ").trim();
  const left: number[] = [];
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
      left.push(s.order);
      return s;
    }
    console.log(`[numbers] ${language}: scene ${s.order}, a sentence with another number was taken out ("${s.text}")`);
    // The pieces that are still complete keep their pictures; else the line has one picture.
    const parts = s.parts.filter((p) => text.includes(p.text));
    return { ...s, text, parts: parts.map((p) => p.text).join(" ") === text ? parts : [] };
  });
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
  const lead = Number(story.lead).toLocaleString("en-US");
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
