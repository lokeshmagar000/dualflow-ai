/**
 * CONTENT RULES V3 (2026-12-04): what the views report "Namaste Facts: what is working (Dec 4 check)" found,
 * turned into rules for the topic picker, the hook, the pictures, the captions and the thumbnail.
 *
 *   Winners: Nepal stories with ONE big number or comparison (rhino 100 -> 752: 5,539 TikTok views,
 *            61% stayed; "Nepal fits inside Chile": 967 YouTube views in 4 hours, 63% stayed).
 *   Losers:  space and weather facts (Mercury, clouds), long news videos, slow hooks
 *            (61% swiped away in the first second), captions that start with "TITLE:".
 *
 * One setting turns all of it off: CONTENT_RULES=v2 (today's rules before this change).
 * Everything here is plain code (no AI call), so it is free and easy to test.
 */
import type { Language } from "./index";

/* ---------------------------------------------------------------- the switch */

export type ContentRulesName = "v3" | "v2";

/** CONTENT_RULES setting: "v3" (default) = the report's rules, "v2" = the rules before 2026-12-04. */
export function contentRules(
  env: Record<string, string | undefined> = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {},
): ContentRulesName {
  return (env.CONTENT_RULES ?? "").trim().toLowerCase() === "v2" ? "v2" : "v3";
}

/* ---------------------------------------------------------------- 1. topics */

/** Our best videos (Dec 4 check): shown to the topic picker as the shape to copy. */
export const WINNING_EXAMPLES = [
  "Nepal's one-horned rhinos: only about 100 were left, now 752 (5,539 views)",
  "Nepal fits inside Chile about 5 times (967 views in 4 hours)",
  "The Kumari, Nepal's living goddess",
  "Bodies left on Everest",
];

/** Our weakest videos: the picker avoids this kind of topic. */
export const LOSING_EXAMPLES = [
  "Facts about the planet Mercury",
  "How clouds float",
  "Long news videos about a political visit",
  "World facts with no Nepal link and no number",
];

/** Share of AI-picked videos per growth series (about 70% Nepal Fact + Nepal vs World). */
export const SERIES_SHARE: Record<string, number> = {
  "nepal-fact": 0.35,
  "nepal-vs-world": 0.35,
  "himalaya-files": 0.2,
  "duniya-rahasya": 0.1,
};

/**
 * Which series comes next (V3): the ticked series that is furthest BELOW its share in the
 * last `recent` videos. A calendar series (Festival Facts) still goes first when a big day is near.
 * `recent` = series ids of the latest AI-picked videos, newest first (any length).
 */
export function nextSeriesByShare(opts: {
  enabled: string[];
  recent: string[];
  calendarId?: string | null;
  calendarDue?: boolean;
}): string | null {
  if (opts.calendarId && opts.calendarDue && opts.enabled.includes(opts.calendarId)) return opts.calendarId;
  const ids = opts.enabled.filter((id) => (SERIES_SHARE[id] ?? 0) > 0);
  if (ids.length === 0) return opts.enabled.find((id) => id !== opts.calendarId) ?? null;
  const total = ids.reduce((sum, id) => sum + SERIES_SHARE[id]!, 0);
  const window = opts.recent.slice(0, 20).filter((id) => ids.includes(id));
  const n = window.length;
  let best: string | null = null;
  let bestGap = -Infinity;
  for (const id of ids) {
    const want = SERIES_SHARE[id]! / total;
    const have = n ? window.filter((x) => x === id).length / n : 0;
    // The most-missing series wins; on a tie, the one with the bigger share (Nepal first).
    const gap = want - have + want / 1000;
    if (gap > bestGap) {
      bestGap = gap;
      best = id;
    }
  }
  return best;
}

/** Words that mark a space or weather topic (weak on every platform in the Dec 4 check). */
const WEAK_TOPIC = /\b(planets?|mercury|venus|mars|jupiter|saturn|uranus|neptune|pluto|galax(y|ies)|black holes?|asteroids?|comets?|meteors?|universe|solar system|astronauts?|nasa|telescopes?|space station|outer space|the moon|moons?|clouds?|rainbows?|lightning|thunder|weather|storms?|tornado(es)?|hurricanes?|raindrops?|why the sky)\b/i;

/** Topics with a Nepal link are always allowed ("the moon on Nepal's flag" is fine). */
const NEPAL_LINK = /\b(nepal|nepali|nepalese|himalaya[ns]?|everest|kathmandu|sherpas?|gurkhas?|chitwan|lumbini|pokhara|kumari|annapurna|mustang|terai)\b|नेपाल|हिमाल|सगरमाथा/i;

/** True for a space or weather topic with no Nepal link (V3 skips these for now). */
export function isWeakTopic(text: string): boolean {
  return WEAK_TOPIC.test(text) && !NEPAL_LINK.test(text);
}

/* ---------------------------------------------------------------- 2. hook */

// "one" and Nepali "एक" / "छ" are left out: they are mostly "a" / "is", not numbers.
const NUMBER_WORDS_EN =
  /\b(two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|forty|fifty|hundred|hundreds|thousand|thousands|million|millions|billion|half|double|twice|triple)\b/i;
/** Nepali number words: a word that IS one of these, or starts with one ("सयभन्दा", "हजारौं"). */
const NUMBER_WORDS_NE = ["दुई", "तीन", "चार", "पाँच", "सात", "आठ", "नौ", "दश", "दस", "बीस", "तीस", "चालीस", "पचास", "सय", "हजार", "लाख", "करोड", "आधा", "दोब्बर", "तेब्बर", "गुणा"];
function hasNepaliNumberWord(text: string): boolean {
  return wordsOf(text).some((w) => NUMBER_WORDS_NE.some((n) => w === n || (w.startsWith(n) && n.length >= 3)));
}
const COMPARISON_EN = /\b(than|times|bigger|smaller|taller|older|more|fewer|less|only|every|never|first|last|except|biggest|smallest|highest|deepest|most|beats?|fits)\b/i;
const COMPARISON_NE = /(भन्दा|गुणा|मात्र|मात्रै|पहिलो|सबैभन्दा|एक्लो|कहिल्यै|अटाउँछ|बराबर)/;
const DIGITS = /[0-9०-९]/;

/** True when a line holds a number (digits or number words) in English or Nepali. */
export function hasNumber(text: string): boolean {
  return DIGITS.test(text) || NUMBER_WORDS_EN.test(text) || hasNepaliNumberWord(text);
}

/** True when a line holds a comparison word ("than", "only", "times", "भन्दा", "मात्र"...). */
export function hasComparison(text: string): boolean {
  return COMPARISON_EN.test(text) || COMPARISON_NE.test(text);
}

/** Openers that make people swipe away. */
const SLOW_OPENERS = /^\s*(namaste|hello|hi|welcome|today|in this video|did you know|have you ever|let'?s|so,|नमस्ते|नमस्कार|आज|के तपाईंलाई थाहा|के तपाईलाई थाहा|यो भिडियोमा)/i;

/** Plain words of a text (letters and digits of any script), lower case. */
export function wordsOf(text: string): string[] {
  return text.normalize("NFC").toLowerCase().split(/[^\p{L}\p{M}\p{N}]+/u).filter(Boolean);
}

const STOP = new Set(
  "the a an of and or in on at to for with from by is are was were be how why what who when where which that this these those its it's it as into about over under than then their there here very more most only one two new old why's nepal's world's".split(" "),
);

/** The words that name the subject (from the focus and the title), e.g. ["rhino", "rhinos", "chitwan"]. */
export function subjectWords(...texts: (string | null | undefined)[]): string[] {
  const out = new Set<string>();
  for (const t of texts) {
    for (const w of wordsOf(t ?? "")) {
      if (w.length < 3 || STOP.has(w) || /^[0-9]+$/.test(w)) continue;
      out.add(w);
      // "rhinos" also matches "rhino", "rhinoceros" also matches "rhino".
      if (w.endsWith("s") && w.length > 4) out.add(w.slice(0, -1));
    }
  }
  return [...out];
}

/** True when `text` names one of the subject words (or its start, e.g. "rhino" in "rhinoceros"). */
export function namesSubject(text: string, subject: string[]): boolean {
  if (subject.length === 0) return true;
  const words = wordsOf(text);
  return words.some((w) => subject.some((s) => w === s || (s.length >= 4 && (w.startsWith(s) || s.startsWith(w)) && w.length >= 4)));
}

export type HookScore = { text: string; score: number; reasons: string[] };

/**
 * Score one hook sentence with fixed rules (higher is better). What our winners had:
 *   the number or comparison early (+4 in the first 4 words, +2 later), short (+3 up to 8 words),
 *   the subject named (+2), no slow opener (-10).
 */
export function scoreHook(text: string, opts: { subject?: string[] } = {}): HookScore {
  const reasons: string[] = [];
  const clean = text.normalize("NFC").trim();
  const words = clean.split(/\s+/).filter(Boolean);
  let score = 0;
  if (words.length === 0) return { text: clean, score: -100, reasons: ["empty"] };
  if (words.length <= 8) {
    score += 3;
    reasons.push("short");
  } else if (words.length <= 10) score += 1;
  else {
    score -= 3;
    reasons.push("too long");
  }
  const first4 = words.slice(0, 4).join(" ");
  if (hasNumber(first4)) {
    score += 4;
    reasons.push("number first");
  } else if (hasNumber(clean)) {
    score += 2;
    reasons.push("number");
  }
  if (hasComparison(clean)) {
    score += 2;
    reasons.push("comparison");
  }
  if (opts.subject?.length && namesSubject(clean, opts.subject)) {
    score += 2;
    reasons.push("names the subject");
  }
  if (SLOW_OPENERS.test(clean)) {
    score -= 10;
    reasons.push("slow opener");
  }
  return { text: clean, score, reasons };
}

/** The best hook of the options (ties keep the earlier one). Null when there are none. */
export function pickBestHook(options: string[], opts: { subject?: string[] } = {}): HookScore | null {
  let best: HookScore | null = null;
  for (const o of options) {
    if (!o?.trim()) continue;
    const s = scoreHook(o, opts);
    if (!best || s.score > best.score) best = s;
  }
  return best;
}

/** A hook that our winners would accept: it has a number or a comparison, and no slow opener. */
export function hookIsStrong(text: string): boolean {
  return (hasNumber(text) || hasComparison(text)) && !SLOW_OPENERS.test(text);
}

/* ---------------------------------------------------------------- 4. hashtags and captions */

/** How many hashtags a V3 video gets (Instagram now allows 5; guides say 3-5 works best everywhere). */
export const V3_HASHTAGS = 5;

/** Clean one tag: no "#", no spaces or symbols. */
function tagOf(tag: string): string {
  return tag.normalize("NFC").replace(/^#+/, "").replace(/[^\p{L}\p{M}\p{N}_]/gu, "");
}

/** True when a hashtag is about this video: it contains (or is contained in) a word of the video. */
export function tagFits(tag: string, videoWords: string[]): boolean {
  const t = tagOf(tag).toLowerCase();
  if (t.length < 3) return false;
  return videoWords.some((w) => w.length >= 3 && (t === w || (w.length >= 4 && t.includes(w)) || (t.length >= 4 && w.includes(t))));
}

/**
 * The 5 hashtags of a V3 video, in this order:
 *   2 about the subject (only tags whose word is in the video), 1 for Nepal, 1 for the format, 1 brand.
 * `candidates` = the script's and the web search's tags, best first. Tags that do not fit are dropped,
 * so "#banana" can never land on a wombat video.
 */
export function pickV3Hashtags(opts: {
  language: Language;
  format: "SHORT" | "LONG";
  candidates: string[];
  /** Title, facts, focus: every word the video says. */
  videoText: string;
  brand: string[];
}): string[] {
  const videoWords = wordsOf(opts.videoText).filter((w) => !STOP.has(w));
  const nepalTags = opts.language === "ne" ? ["नेपाल", "nepal"] : ["nepal"];
  const formatTag = opts.format === "SHORT" ? "shorts" : "facts";
  const brand = opts.brand.map(tagOf).filter(Boolean);
  const reserved = new Set([...nepalTags, formatTag, ...brand, "nepali", "facts", "shorts", "didyouknow", "viral", "fyp", "trending", "foryou", "foryoupage", "explore", "reels"].map((t) => t.toLowerCase()));
  const out: string[] = [];
  const seen = new Set<string>();
  const add = (t: string) => {
    const tag = tagOf(t);
    const key = tag.toLowerCase();
    if (!tag || tag.length > 40 || seen.has(key)) return;
    seen.add(key);
    out.push(tag);
  };
  // 1-2: the subject (from the script or the search, but only if the video talks about it).
  for (const c of opts.candidates) {
    if (out.length >= 2) break;
    const key = tagOf(c).toLowerCase();
    if (!key || reserved.has(key)) continue;
    if (tagFits(c, videoWords)) add(c);
  }
  // Nothing fitted? Use the video's own subject words.
  for (const w of subjectWords(opts.videoText)) {
    if (out.length >= 2) break;
    if (!reserved.has(w) && w.length >= 4 && !/^[0-9]+$/.test(w)) add(w);
  }
  // 3: Nepal (the video is about Nepal, or the channel is).
  add(nepalTags[0]!);
  // 4: the format.
  add(formatTag);
  // 5: the brand.
  if (brand[0]) add(brand[0]);
  return out.slice(0, V3_HASHTAGS);
}

/** Lines a caption must never start with (they leaked from the old zip text file). */
const LABEL_LINE = /^\s*(TITLE|DESCRIPTION|HASHTAGS|CAPTION|PINNED COMMENT[^:]*)\s*:\s*/i;

/** Remove "TITLE:" style labels from any text (a safety net for old videos). */
export function stripLabels(text: string): string {
  return text
    .split("\n")
    .map((l) => l.replace(LABEL_LINE, ""))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/**
 * The ready-to-paste caption for TikTok, Facebook and Instagram: the title (the hook) on the first line,
 * the description, then the hashtags. No labels, no file names.
 */
export function captionText(v: { title: string | null; description: string | null; hashtags: string[] }): string {
  const title = stripLabels(v.title ?? "");
  const description = stripLabels(v.description ?? "");
  const tags = v.hashtags.map((h) => `#${tagOf(h)}`).filter((h) => h.length > 1).join(" ");
  return [title, description, tags].filter(Boolean).join("\n\n");
}

/* ---------------------------------------------------------------- 5. thumbnail */

/** The numbers in a text (digits, Western or Nepali), e.g. ["100", "752"]. */
export function numbersOf(text: string): string[] {
  const western = text.replace(/[०-९]/g, (d) => String("०१२३४५६७८९".indexOf(d)));
  return [...western.matchAll(/[0-9][0-9,.]*/g)].map((m) => m[0].replace(/[,.]+$/, ""));
}

/**
 * True when the thumbnail words repeat the title's promise: they share a number with the title,
 * or (no number in the title) share a word with it.
 */
export function thumbnailMatchesTitle(headline: string, title: string): boolean {
  const titleNums = numbersOf(title).map((n) => n.replace(/,/g, ""));
  if (titleNums.length) return numbersOf(headline).some((n) => titleNums.includes(n.replace(/,/g, "")));
  const tw = subjectWords(title);
  return namesSubject(headline, tw);
}
