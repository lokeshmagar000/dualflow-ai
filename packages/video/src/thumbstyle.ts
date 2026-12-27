/**
 * Which of the 5 thumbnail styles a video gets.
 *
 * The owner's rule (2026-11-29): do not use one layout for every video; rotate 5 styles.
 * The headline decides first, so the style always fits the words:
 *   a number in it ("3 HIDDEN SECRETS")      -> "number"   (red number box)
 *   a question ("WHO BUILT THIS?")           -> "question" (big question mark)
 * Otherwise we rotate by the story id, so each new video looks different:
 *   "cinematic" (documentary), "closeup" (extreme close-up), and "map" (glowing Nepal map)
 *   when the video is about Nepal. No picture at all? The map style still looks rich,
 *   so it is used instead of a flat colour.
 * THUMBNAIL_STYLE=<style> forces one style (for tests); "auto" or empty = this rule.
 */
export const THUMBNAIL_STYLES = ["cinematic", "number", "question", "map", "closeup"] as const;
export type ThumbnailStyle = (typeof THUMBNAIL_STYLES)[number];

/** Question words at the start of a headline (English and Nepali). */
const QUESTION_START = /^(who|why|what|how|where|when|which|is|are|can|did|does|कसले|कसरी|किन|के|कहाँ|कहिले|कुन|को)(\s|$)/i;

export function isQuestion(headline: string): boolean {
  const h = headline.trim();
  return /[?？]$/.test(h) || QUESTION_START.test(h);
}

export function hasNumber(headline: string): boolean {
  return /[0-9०-९]/.test(headline);
}

/** A small, stable number from a text (the story id), so NE and EN of one story match. */
function seedOf(text: string): number {
  let h = 0;
  for (const ch of text) h = (h * 31 + ch.codePointAt(0)!) >>> 0;
  return h;
}

export function pickThumbnailStyle(input: {
  headline: string;
  /** Story id (or anything stable for the story). */
  seed: string;
  /** Topic words, to know if the video is about Nepal. */
  topic?: string;
  /** False when no photo or clip frame was found. */
  hasPicture?: boolean;
  /** Forced style from THUMBNAIL_STYLE. */
  forced?: string | null;
}): ThumbnailStyle {
  const forced = input.forced?.trim().toLowerCase();
  if (forced && (THUMBNAIL_STYLES as readonly string[]).includes(forced)) return forced as ThumbnailStyle;
  if (hasNumber(input.headline)) return "number";
  if (isQuestion(input.headline)) return "question";
  const nepal = /nepal|नेपाल|himal|हिमाल|kathmandu|काठमाडौं|everest|सगरमाथा/i.test(`${input.topic ?? ""} ${input.headline}`);
  if (input.hasPicture === false && nepal) return "map";
  const rotation: ThumbnailStyle[] = nepal ? ["cinematic", "closeup", "map"] : ["cinematic", "closeup"];
  return rotation[seedOf(input.seed) % rotation.length]!;
}

/**
 * FULL PHOTO: the CSS object-position (0-100) that puts the subject in the middle of the frame.
 * subject = where it is in the photo, 0-100 from the left. Near an edge the photo stops at its edge,
 * so there is never an empty strip. A photo that is not wider than the frame needs no moving (50).
 */
export function aimX(subject: number | undefined, photoAspect: number, frameAspect: number): number {
  if (subject === undefined || !(photoAspect > frameAspect)) return 50;
  const visible = frameAspect / photoAspect; // part of the photo's width that is seen
  const left = Math.min(100, Math.max(0, subject)) / 100 - visible / 2;
  return Math.round(Math.min(1, Math.max(0, left / (1 - visible))) * 100);
}

/**
 * The headline pieces: [words before the key word..., key word].
 * The key word is drawn 25% bigger and in golden yellow (the owner asked for 20-30%).
 * Number style: the number goes in its own red box and is taken out of the words.
 */
export function splitHeadline(headline: string, style: ThumbnailStyle): { number: string | null; words: string[]; key: number } {
  let words = headline.trim().split(/\s+/).filter(Boolean);
  let number: string | null = null;
  if (style === "number") {
    const i = words.findIndex((w) => /^[0-9०-९]+[%+]?$/.test(w));
    if (i >= 0) {
      number = words[i]!;
      words = words.filter((_, j) => j !== i);
    }
  }
  return { number, words, key: Math.max(0, words.length - 1) };
}

/** Words that belong to the number before them. */
export const SCALE_WORD = /^(सय|हजार|लाख|करोड|अर्ब|hundred|thousand|million|billion|lakh|crore)$/i;

/**
 * FULL PHOTO: the headline around its number, in reading order. The number is drawn big, but it stays at its place in the
 * sentence: "एउटै जन्मस्थल, १५ देश" was drawn as "१५ / एउटै जन्मस्थल, / देश" (Lumbini, 2026-12-26).
 */
export function aroundNumber(headline: string): { before: string[]; number: string | null; after: string[] } {
  const words = headline.trim().split(/\s+/).filter(Boolean);
  const i = words.findIndex((w) => /^[0-9०-९]+[%+]?$/.test(w));
  if (i < 0) return { before: [], number: null, after: words };
  // "६ सय" (6 hundred) is one number: the thumbnail showed a big ६ with "सय मिटरबाट" under it (Manaslu, 2026-12-27).
  const end = SCALE_WORD.test(words[i + 1] ?? "") ? i + 2 : i + 1;
  return { before: words.slice(0, i), number: words.slice(i, end).join(" "), after: words.slice(end) };
}
