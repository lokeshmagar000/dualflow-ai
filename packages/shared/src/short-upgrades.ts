/**
 * SHORT UPGRADES, part 1 (owner's OK, 2026-12-25): four small changes for normal V3 shorts.
 *   1. The picture changes about every 2 seconds in the first 8 seconds.
 *   2. The whole hook text can be read on frame 1, on a soft shade.
 *   3. A comparison or a timeline may show as a graphic (only with checked numbers).
 *   4. The last question is not always "Did you know?": the topic picks one of 4 kinds.
 * No extra text request. SHORT_UPGRADES=off = all four as before. Needs RETENTION_RULES.
 */
import { compareValue } from "./full-video-v2";
import { hashOf, retentionRulesOn } from "./content-rules";
import { nepaliDigits } from "./growth";

type Env = Record<string, string | undefined>;
const envOf = (): Env => (globalThis as { process?: { env: Env } }).process?.env ?? {};

export function shortUpgradesOn(env: Env = envOf()): boolean {
  return retentionRulesOn(env) && (env.SHORT_UPGRADES ?? "").trim().toLowerCase() !== "off";
}

/** Graphics in one 25-30 s short: more would hide the pictures. */
export const SHORT_MAX_GRAPHICS = 1;

/* ------------------------------------------------------------- the last question */

export type Ending = { id: "choose" | "dare" | "place" | "who"; ask: string };

/** Patterns in [brackets], no example facts: the AI copies them. */
export const ENDINGS: readonly Ending[] = [
  { id: "choose", ask: `lets the viewer choose between two things from this video: "[A] or [B]?" (Nepali: "[A] कि [B]?")` },
  { id: "dare", ask: `asks if the viewer would do it or go there: "Would you [do this]?" (Nepali: "तपाईं [यो] गर्नुहुन्थ्यो?")` },
  { id: "place", ask: `asks for a place: "Where would you [see/try] it first?" or "Is there one near you?" (Nepali: "तपाईंको जिल्लामा पनि [यो] छ?")` },
  { id: "who", ask: `asks for a person: "Who would you [take there/show this to]?" (Nepali: "तपाईं कसलाई [लैजानुहुन्छ/देखाउनुहुन्छ]?")` },
];

/** Picked from the topic title, so the plan and both scripts ask the same kind of question. */
export function pickEnding(title: string): Ending {
  return ENDINGS[hashOf(`ending:${title}`) % ENDINGS.length]!;
}

/** The prompt line for the research plan and the script ("" when the upgrades are off). */
export function endingRule(title: string): string {
  if (!shortUpgradesOn()) return "";
  return `- KIND OF LAST QUESTION for this video: it ${pickEnding(title).ask}.
  If that does not fit the subject, let the viewer choose between two things from the video.
  Never "Did you know?", "Have you ever seen one?", "थाहा थियो?" or "देख्नुभएको छ?": every video ended like that.`;
}

/* ------------------------------------------------------------- graphics */

/** What stands around the number of a card value: "8,849 m" -> "m", "50 million" -> "million", "32" -> "". */
export function unitOfValue(text: string): string {
  return text.normalize("NFC").replace(/[\d०-९][\d०-९,]*(?:\.[\d०-९]+)?/u, "").trim();
}

/** Bars can only be compared in one unit: "3,000 m" next to "5 km" would draw the 5 as almost nothing. */
export function sameUnit(points: { when: string }[]): boolean {
  return new Set(points.map((p) => unitOfValue(p.when).toLowerCase())).size <= 1;
}

type Graphic = { order: number; kind: string; points: { when: string; label: string }[] };

/**
 * The graphics a normal short may show: a comparison in one unit or a timeline, never on the first or the last line.
 * `isTrue` says if a value may be on screen (the numbers both languages share).
 */
export function shortGraphics<T extends Graphic>(cards: T[], orders: number[], isTrue: (value: string) => boolean): T[] {
  const first = Math.min(...orders);
  const last = Math.max(...orders);
  return cards
    .filter((c) => (c.kind === "compare" || c.kind === "timeline") && c.order > first && c.order < last && orders.includes(c.order))
    .filter((c) => c.points.length >= 2 && c.points.every((p) => p.label.trim() && compareValue(p.when) !== null && isTrue(p.when)))
    .filter((c) => c.kind !== "compare" || sameUnit(c.points))
    .slice(0, SHORT_MAX_GRAPHICS);
}

/** Ready for the screen: a comparison shows its unit, and a Nepali video shows ०-९ (owner's rule, 2026-12-15). */
export function asShortGraphic<T extends Graphic & { title: string }>(card: T, language: "ne" | "en"): T & { unit?: string } {
  const own = (text: string) => (language === "ne" ? nepaliDigits(text) : text);
  return {
    ...card,
    title: own(card.title),
    points: card.points.map((p) => ({ when: own(p.when), label: own(p.label) })),
    ...(card.kind === "compare" ? { unit: unitOfValue(card.points[0]?.when ?? "") } : {}),
  };
}
