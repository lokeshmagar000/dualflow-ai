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
  /**
   * The number that the hook, the title and the thumbnail MUST say, as plain digits ("4500", "50000000"). Only a number
   * of the topic's own title that a fact confirms. "" = the topic has no number, so nothing is forced.
   *
   * Until 2026-12-29 the first number of the facts was forced in: "Why Kangchenjunga belongs to both Nepal and India"
   * opened with "8,586 meters high", and every video sounded like the same mountain script.
   */
  lead: string;
  /** The checked fact of the opening's number: it says what the number measures. */
  claim: string;
  /** The only numbers the hook, the title and the thumbnail MAY say, so that both languages open with the same one. */
  headline: string[];
  /**
   * Every number the other lines may say: those of all checked facts, one value for one thing (see oneValueEach), and
   * the small measures with their unit ("8 meters"). Before 2026-12-29 only one fact counted, and true sentences were
   * cut out of the script (Lukla's 2,860 m).
   */
  allowed: string[];
  /** The facts for the number fix. */
  facts: string[];
};

const isYear = (n: string) => /^(1[89]|20)\d\d$/.test(n);
/** "(9,800-14,800 ft)": the same height in other units would be a second number for the same thing. */
const withoutConversions = (claim: string) => claim.replace(/\s*\([^)]*\d[^)]*\b(ft|feet|mi|miles|lbs?|inches|in|acres?|sq mi)\b[^)]*\)/gi, "");
/** "3,000-4,500 m", "between 3,000 and 4,500 m", "from 3,000 to 4,500": the first end of a range. */
const RANGE = /(\d[\d,]*(?:\.\d+)?)(?:\s*(?:m|km|cm|kg|metres|meters|kilograms|kilometres|kilometers))?\s*(?:[-–—]|\bto\b|\band\b)\s*(\d[\d,]*(?:\.\d+)?)/i;

/** "Rose from 121 to 355" is a before and an after, not a range: both numbers are the story. */
const CHANGE = /\b(rose|risen|grew|grown|increas\w*|climbed|jumped|fell|fallen|dropped|declin\w*|shr[aiu]nk\w*|doubled|tripled)\b/i;

/** Two facts that differ by less than this mean the same thing (Lukla at 2,845 m and at 2,860 m). */
const SAME_THING = 0.1;

/** The numbers of all facts, the first ones first; a later one that is almost the same as an earlier one stays out. */
function oneValueEach(first: string[], claims: { numbers: string[] }[]): string[] {
  const out = [...first];
  for (const c of claims) {
    const before = out.filter((o) => !isYear(o)).map(Number);
    out.push(...c.numbers.filter((n) => !out.includes(n) && (isYear(n) || !before.some((o) => Math.abs(Number(n) - o) <= SAME_THING * o))));
  }
  return [...new Set(out)];
}

/** The numbers of a story, or null when no checked fact has a number above 12 or a small measure ("8 meters"). */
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
  const all = claims.map((c) => c.claim);
  const measureLead = smallMeasures(topicTitle).find((m) => measures.includes(m)) ?? "";
  if (!best) {
    // Only small measures ("8 meters deep"): the topic's own one leads.
    const first = measureLead || measures[0];
    if (!first) return null;
    return { lead: measureLead, claim: claims.find((c) => smallMeasures(c.claim).includes(first))!.claim, headline: [...new Set([first, ...measures])], allowed: measures, facts: all };
  }
  const confirmedInTitle = inTitle.filter((n) => withNumber.some((c) => c.numbers.includes(n)));
  // A year is a date, not the surprise: it leads only when the title has nothing else.
  const lead = confirmedInTitle.find((n) => !isYear(n)) ?? (measureLead || confirmedInTitle[0] || "");
  const claim = claims.find((c) => c.numbers.includes(lead) || smallMeasures(c.claim).includes(lead))?.claim ?? best.claim;
  const headline = [...new Set([...(lead ? [lead] : []), ...best.numbers, ...confirmedInTitle, ...measures])];
  return { lead, claim, headline, allowed: [...oneValueEach([...new Set([...best.numbers, ...confirmedInTitle])], withNumber), ...measures], facts: [claim, ...all.filter((c) => c !== claim)] };
}

/** Does this text say the story's number, in digits or in words, in either language? */
export const saysStoryNumber = (text: string, story: StoryNumber): boolean => !story.lead || numbersOf(text).includes(story.lead) || smallMeasures(text).includes(story.lead);

/** "4500" -> "4,500", a year or a small measure ("8 meters") as it is. */
const shown = (n: string) => (isYear(n) || !Number(n) ? n : Number(n).toLocaleString("en-US"));

/** What the script writer is told. The other language's writer gets exactly the same text. */
export function storyNumberRule(story: StoryNumber): string {
  if (!story.lead) return noNumberRule(story);
  const others = story.headline.filter((n) => n !== story.lead);
  return `THE STORY'S NUMBER (the Nepali and the English video must say the same one): ${shown(story.lead)}
- It comes from this fact: "${story.claim}". Say it ONLY for what this fact measures (the date of a collision is not the age of a fossil).
- Scene 1, every hookOption, the title, every titleOption, the thumbnailHeadline and the hookLines use this number.
- ${others.length ? `There, the only other numbers above 12 or small measures you may say: ${others.map(shown).join(", ")}.` : "There, say no other number above 12 and no other measure."}
- The other lines may say a number of another fact, only for what that fact measures and only when it helps THIS story.
- Never swap it for a rounded number, the other end of a range or another unit (feet, miles).`;
}

/** The topic's title has no number: its surprise is told, and no height or year is pulled to the front. */
function noNumberRule(story: StoryNumber): string {
  return `THIS STORY HAS NO NUMBER OF ITS OWN. This wins over every rule above that asks for a number:
- Scene 1, every hookOption, the title, every titleOption, the thumbnailHeadline and the hookLines say the surprise of THE TOPIC in words.
  Start with the topic's own subject and what is surprising about it. Do not wait for a number, and never invent one.
- NEVER open with how high, long, heavy or old something is when the topic does not ask that, also when scene 1 of the plan does.
  A story about a border, an animal or a custom is not a story about the height of a mountain.
- ${story.headline.length ? `If one of these texts really needs a number, the only ones allowed there are: ${story.headline.map(shown).join(", ")}.` : "These texts have no number above 12 and no measure."}
- The other lines may say a number from the facts, only for what its fact measures and only when it helps THIS story.
- Never use a rounded number, the lower end of a range or another unit (feet, miles).`;
}

/** The first number of a text as it is written there, with its scale word: "50 million", "४ हजार", "4,500". */
export function numberPhrase(text: string): string {
  return text.match(/[\d०-९][\d०-९,]*(?:\.[\d०-९]+)?(?:\s*(?:hundred|thousand|million|billion|lakh|crore|सय|हजार|लाख|करोड|अर्ब)(?![\p{L}\p{M}]))?/iu)?.[0] ?? "";
}

/** A short with fewer lines than this is no story. */
const MIN_SCENES = 4;

/** For a story whose facts have no number to lead with: only what the facts say may be said. */
export const factsOnly = (facts: string[]): StoryNumber => ({ lead: "", claim: "", headline: facts, allowed: facts, facts });

/** Only the sentences whose numbers the facts have; "" = none is left. */
export const trueSentences = (text: string, allowed: string[]): string =>
  text.split(/(?<=[.!?।])\s+/).filter((s) => unsupportedNumbers([s], allowed).length === 0).join(" ").trim();

/** A description without the sentences that say a number the facts do not have; when nothing is left, the title. */
export const trueDescription = (description: string, title: string, allowed: string[]): string =>
  unsupportedNumbers([description], allowed).length ? description.split("\n").map((l) => trueSentences(l, allowed)).filter(Boolean).join("\n") || title : description;

type StoryScript = Pick<Script, "scenes" | "cards" | "title" | "thumbnailHeadline" | "description" | "hookLines"> & Partial<Pick<Script, "commentQuestion" | "hookOptions" | "titleOptions" | "topicChip" | "popText" | "payoffText">>;

/**
 * The last step, free (no AI request): what the number fix could not repair, or when no request was left for it.
 * A wrong number is taken out, never changed into another one. When the whole line is one wrong sentence, the line is
 * replaced by a right one the writer also gave (hook, question), or a middle line is left out.
 * Returns the scenes that still have a wrong number; the caller must not make a video from them.
 */
export function keepStoryNumber(script: StoryScript, language: Language, story: StoryNumber): number[] {
  const wrong = (text: string | undefined, allowed = story.allowed) => unsupportedNumbers([text ?? ""], allowed).length > 0;
  /** The opening texts (hook, title, thumbnail) of both languages may only say the numbers of `headline`. */
  const wrongAtStart = (text: string | undefined) => wrong(text, story.headline);
  const left: number[] = [];
  const last = Math.max(...script.scenes.map((s) => s.order));
  /** A right line for a scene that is one wrong sentence, from texts the AI already wrote. */
  const instead = (order: number): string | undefined => {
    const lines = order === 1 ? [...(script.hookOptions ?? []), ...(script.titleOptions ?? []), script.title] : order === last ? [script.commentQuestion ?? ""] : [];
    const good = lines.map((t) => t.trim()).filter((t) => t && !(order === 1 ? wrongAtStart(t) : wrong(t)));
    return good.find((t) => saysStoryNumber(t, story)) ?? good[0];
  };
  script.scenes = script.scenes.map((s) => {
    if (s.order === 1 && !saysStoryNumber(s.text, story)) {
      const hook = (script.hookOptions ?? []).find((h) => saysStoryNumber(h, story) && !wrongAtStart(h));
      if (hook) {
        console.log(`[numbers] ${language}: hook "${s.text}" does not say ${story.lead}, using "${hook}"`);
        return { ...s, text: hook, parts: [] };
      }
    }
    const allowed = s.order === 1 ? story.headline : story.allowed;
    if (!wrong(s.text, allowed)) return s;
    const text = trueSentences(s.text, allowed);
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
  if (wrongAtStart(script.title)) {
    const other = (script.titleOptions ?? []).filter((t) => t.trim() && !wrongAtStart(t));
    const better = other.find((t) => saysStoryNumber(t, story)) ?? other[0];
    if (better) {
      console.log(`[numbers] ${language}: title "${script.title}" has another number, using "${better}"`);
      script.title = better;
    }
  }
  const lead = shown(story.lead).replace(/[^\d,.]+$/, "");
  if (wrongAtStart(script.thumbnailHeadline)) {
    const number = numberPhrase(wrongAtStart(script.title) ? "" : script.title);
    const shown = number || (story.lead && saysStoryNumber(script.scenes[0]?.text ?? "", story) ? lead : "");
    script.thumbnailHeadline = `${language === "ne" ? nepaliDigits(shown) : shown} ${script.topicChip ?? ""}`.trim() || script.title;
  }
  if (script.hookLines.some((l) => wrongAtStart(l))) script.hookLines = [script.thumbnailHeadline];
  script.description = trueDescription(script.description, script.title, story.allowed);
  if (wrong(script.popText)) script.popText = "";
  if (wrong(script.payoffText)) script.payoffText = "";
  if (left.length) console.warn(`[numbers] ${language}: scene ${left.join(", ")} still says a number the other language does not say`);
  return left;
}
