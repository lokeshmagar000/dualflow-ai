/**
 * SUBJECT RULES (owner's feedback, 2026-12-07): the video must follow its subject.
 *
 *   A. Thumbnail: never the same photo as in the video, and everything important inside the
 *      middle 3:4 part of a 9:16 picture (Instagram, TikTok and Facebook profile grids hide
 *      about 240 px at the top and the bottom).
 *   B. Pictures: a Nepal story shows Nepal; a people group (Sherpa, Magar, Rai...) shows that
 *      group, never foreigners; a named place, river or thing is searched by its exact name first.
 *   C. Number / clock / calendar: they appear when the voice SAYS them, in the caption style.
 *   D. More real video: at least one shot in every three is a moving clip when one exists.
 *   E. Titles: name the subject (and its number when the story has one).
 *
 * One setting turns all of it off: SUBJECT_RULES=off (the behaviour before this change).
 * Everything in this file is plain code (no AI call), so it is free and easy to test.
 */

export type SubjectRulesName = "on" | "off";

type Env = Record<string, string | undefined>;
const processEnv = (): Env => (globalThis as { process?: { env: Env } }).process?.env ?? {};

/** SUBJECT_RULES setting: anything but "off" (or "classic") = the new rules. */
export function subjectRules(env: Env = processEnv()): SubjectRulesName {
  const v = (env.SUBJECT_RULES ?? "").trim().toLowerCase();
  return v === "off" || v === "classic" ? "off" : "on";
}
export const subjectRulesOn = (env?: Env) => subjectRules(env) === "on";

/* ------------------------------------------------------------- A. thumbnail */

/**
 * The part of a 1080x1920 thumbnail that every app shows. Profile grids (Instagram since 2025,
 * TikTok, Facebook) show only the middle 3:4 (1080x1440): 240 px top and bottom are cut off.
 */
export const TALL_SAFE = { top: 240, bottom: 240, height: 1920 } as const;

/* ------------------------------------------------------------- D. more clips */

/**
 * Should the next shot be a moving clip? Yes when the last `maxPhotos` shots were all photos
 * (default: never 3 photos in a row, so at least one shot in three moves).
 * `kinds` = the shots so far ("video" / "image" / null for no picture).
 */
export function wantClipNext(kinds: ("video" | "image" | null | undefined)[], maxPhotos = 2): boolean {
  if (kinds.length < maxPhotos) return false;
  return kinds.slice(-maxPhotos).every((k) => k !== "video");
}

/** Share of shots that move (for the QC log). */
export function clipShare(kinds: ("video" | "image" | null | undefined)[]): number {
  const shown = kinds.filter(Boolean);
  return shown.length ? shown.filter((k) => k === "video").length / shown.length : 0;
}

/* ------------------------------------------------------------- B. subject */

/**
 * Search words for a scene that NAMES one real place or thing ("Kali Gandaki river"):
 * the exact name first (with "Nepal" for a Nepal story), then the planned words, then
 * the "similar Nepal picture" words when the named thing itself cannot be found.
 */
export function namedQueries(named: string, planned: string[], similar: string, nepal: boolean): string[] {
  const n = named.trim();
  const withNepal = n && nepal && !/nepal/i.test(n) ? `${n} Nepal` : n;
  return [...new Set([withNepal, n, ...planned, similar].map((q) => q?.trim() ?? "").filter(Boolean))];
}

/**
 * The extra rule for the picture check: who and where the picture must show.
 * Empty when the story names no place or people.
 */
export function subjectCheckRule(place: string, people: string): string {
  const parts: string[] = [];
  if (place.trim()) parts.push(`The picture must be in ${place.trim()} (or clearly look like it); FAIL any other country.`);
  if (people.trim())
    parts.push(
      `People in the picture must be ${people.trim()}: FAIL foreigners, tourists, foreign climbers and people of another country or group.`,
    );
  return parts.join(" ");
}
