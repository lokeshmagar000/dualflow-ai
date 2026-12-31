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
import { brandFor, channelHashtags, followLine, FOLLOW_MARK } from "./brand";
import { hookLabelProblem, hookRulesOn } from "./hook-rules";
import { sourceName } from "./politics";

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

const DEFAULT_SERIES_SHARE = SERIES_SHARE;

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
  /** Shares to use (default SERIES_SHARE; the fix list uses RETENTION_SERIES_SHARE). */
  shares?: Record<string, number>;
}): string | null {
  if (opts.calendarId && opts.calendarDue && opts.enabled.includes(opts.calendarId)) return opts.calendarId;
  const SERIES_SHARE = opts.shares ?? DEFAULT_SERIES_SHARE;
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

/** More Nepal names, for "is this about Nepal?" only (isWeakTopic keeps its own list). */
const NEPAL_NAMES = /\b(sagarmatha|machh?apuchh?re|dhaulagiri|manaslu|makalu|kanchenjunga|lhotse|cho oyu|langtang|dolpo|rara|tilicho|phewa|gosaikunda|kali gandaki|koshi|karnali|bardiya?|bhaktapur|patan|lalitpur|janakpur|gorkhas?|gurkhali|newa(r|ri)?s?|tharus?|dashain|tihar|pashupatinath|boudh?anath|swayambhu(nath)?|yetis?|kami rita|tenzing|dhaka topi|dal bhat|khukuri)\b/i;

export function hasNepalLink(text: string): boolean {
  return NEPAL_LINK.test(text) || NEPAL_NAMES.test(text);
}

/** True for a space or weather topic with no Nepal link (V3 skips these for now). */
export function isWeakTopic(text: string): boolean {
  return WEAK_TOPIC.test(text) && !NEPAL_LINK.test(text);
}

/* ---------------------------------------------------------------- 2. hook */

// "one" and Nepali "एक" / "छ" are left out: they are mostly "a" / "is", not numbers.
const NUMBER_WORDS_EN =
  /\b(two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|forty|fifty|hundred|hundreds|thousand|thousands|million|millions|billion|half|double|twice|triple)\b/i;
/** Nepali number words: a word that IS one of these, or starts with one ("सयभन्दा", "हजारौं"). */
const NUMBER_WORDS_NE = ["दुई", "तीन", "चार", "पाँच", "सात", "आठ", "नौ", "दश", "दस", "एघार", "बाह्र", "तेह्र", "चौध", "पन्ध्र", "सोह्र", "अठार", "बीस", "पच्चीस", "पैंतीस", "पैंतालीस", "साठी", "सत्तरी", "नब्बे", "तीस", "चालीस", "पचास", "सय", "हजार", "लाख", "करोड", "आधा", "दोब्बर", "तेब्बर", "गुणा"];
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

export const isSlowOpener = (text: string): boolean => SLOW_OPENERS.test(text);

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
/** `numberFree` = the topic has no number of its own (2026-12-29): a number earns nothing, a height or length loses. */
export type HookOptions = { subject?: string[]; numberFree?: boolean };

const SIZE_UNIT = /(?:^|[\s\d०-९-])(m|met(?:er|re)s?|ft|feet|मिटर|फिट)(?![a-z])/iu;
/** "8,586 meters high", "आठ हजार मिटर": a line that gives a height or a length. */
export const saysSize = (text: string): boolean => hasNumber(text) && SIZE_UNIT.test(text);

/**
 * Score one hook sentence with fixed rules (higher is better). What our winners had:
 *   the number or comparison early (+4 in the first 4 words, +2 later), short (+3 up to 8 words),
 *   the subject named (+2), no slow opener (-10).
 */
export function scoreHook(text: string, opts: HookOptions = {}): HookScore {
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
  if (opts.numberFree) {
    if (saysSize(clean)) {
      score -= 4;
      reasons.push("a height or length that is not the story");
    }
  } else if (hasNumber(first4)) {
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
  // HOOK RULES (HOOK_RULES=off = before): "1979 UNESCO Stupa" had the most points here and won against a real sentence.
  if (hookRulesOn() && hookLabelProblem(clean)) {
    score -= 6;
    reasons.push("a label, not a sentence");
  }
  return { text: clean, score, reasons };
}

/** The best hook of the options (ties keep the earlier one). Null when there are none. */
export function pickBestHook(options: string[], opts: HookOptions = {}): HookScore | null {
  let best: HookScore | null = null;
  for (const o of options) {
    if (!o?.trim()) continue;
    const s = scoreHook(o, opts);
    if (!best || s.score > best.score) best = s;
  }
  return best;
}

/** A hook that our winners would accept: it has a number or a comparison (not asked of a `numberFree` story), and no slow opener. */
export function hookIsStrong(text: string, numberFree = false): boolean {
  return (numberFree || hasNumber(text) || hasComparison(text)) && !SLOW_OPENERS.test(text);
}

/* ---------------------------------------------------------------- 4. hashtags and captions */

/** How many hashtags a V3 video gets (Instagram now allows 5; guides say 3-5 works best everywhere). */
export const V3_HASHTAGS = 5;

/** Clean one tag: no "#", no spaces or symbols. */
function tagOf(tag: string): string {
  return tag.normalize("NFC").replace(/^#+/, "").replace(/[^\p{L}\p{M}\p{N}_]/gu, "");
}

/** Words that count, measure or compare: nobody searches "#million" or "#मिटर" (both were posted on 2026-12-25). */
const NOT_A_TAG = new Set(
  (
    "hundred thousand million billion lakh crore percent times years year days day hours minutes meter meters metre metres kilometer kilometers kilometre kilometres feet high higher highest tall taller " +
    "long longer deep deeper many much every never only world's " +
    "सय हजार लाख करोड अर्ब प्रतिशत गुणा पटक वर्ष साल दिन घण्टा मिनेट मिटर किलोमिटर किमी फिट धेरै थोरै सबै सबैभन्दा भन्दा बढी अग्लो उचाइ उचाइमा माथि मात्र मात्रै पहिले"
  ).split(" ").map((w) => w.normalize("NFC")),
);
const isUselessTag = (tag: string) => NOT_A_TAG.has(tagOf(tag).toLowerCase()) || /^[\d०-९]+$/.test(tagOf(tag));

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
    if (!key || reserved.has(key) || isUselessTag(key)) continue;
    if (tagFits(c, videoWords)) add(c);
  }
  // Nothing fitted? Use the video's own subject words.
  for (const w of subjectWords(opts.videoText)) {
    if (out.length >= 2) break;
    if (!reserved.has(w) && w.length >= 4 && !isUselessTag(w)) add(w);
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
 * Credit / source lines the pipeline adds to the saved description (e.g. "📷 Photos: Unsplash: Ram K",
 * "📷 फोटो: ...", "Source: ..."). They stay in the database, but the owner does not want them in the
 * text they copy or download.
 */
const CREDIT_LINE =
  /^\s*(?:[📷🎵🎶🎬🎞🎥🔗]|(?:photos?|videos?|music|audio|footage|clips?|credits?|sources?|images?|pictures?)\b\s*(?:by\b|:)|स्रोत\s*:|फोटो\s*:|भिडियो\s*:|संगीत\s*:)/iu;

/** What stands over the chapter times of a full video (written by the worker, steps/full.ts). */
export const CHAPTERS_HEAD: Record<Language, string> = { ne: "भिडियोका भागहरू:", en: "Chapters:" };
const CHAPTER_LIST = new RegExp(`(?:^|\\n)[ \\t]*((?:${Object.values(CHAPTERS_HEAD).join("|")})[ \\t]*(?:\\n[ \\t]*[0-9०-९]{1,2}(?::[0-9०-९]{2}){1,2} [^\\n]+)+)`, "u");

/** The chapter list of a full video's description, whole, or "". It never counts as lines of the short description. */
export function chapterList(description: string | null | undefined): string {
  return CHAPTER_LIST.exec(description ?? "")?.[1]?.trim() ?? "";
}

/** Most lines a "light" description keeps (V3 writes 3: hook, key fact, question). */
export const SHORT_DESCRIPTION_LINES = 3;

/**
 * The description as the owner pastes it: no labels, no credit/source lines, no hashtags inside,
 * at most SHORT_DESCRIPTION_LINES lines.
 */
export function shortDescription(description: string | null | undefined): string {
  return stripLabels((description ?? "").replace(CHAPTER_LIST, "\n"))
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l !== "" && !CREDIT_LINE.test(l) && !l.startsWith(FOLLOW_MARK) && !/^(#\S+\s*)+$/u.test(l))
    .slice(0, SHORT_DESCRIPTION_LINES)
    .join("\n");
}

/**
 * The ONE credit line the law asks for, or "" when none is needed.
 * Which pictures MUST be credited (checked 2026-12-08):
 *   - Wikimedia Commons under CC BY (photos and video clips): the licence requires the author's name + licence.
 *   - NOT needed: Pexels, Pixabay, Unsplash (their licences say credit is optional) and Commons CC0 / public domain.
 * Reads the "📷 Photos: Unsplash: ... · Wikimedia Commons: Hari B (CC BY 4.0), ..." line the pipeline saves.
 */
export function requiredCredits(description: string | null | undefined): string {
  const names = requiredPhotoNames(description);
  if (!names) return "";
  return `${/^📷 फोटो/mu.test(description ?? "") ? "📷 फोटो/भिडियो:" : "📷 Credit:"} ${names}, Wikimedia Commons`;
}

/** The authors a licence asks for, those with the same licence together: "Hari B, Gita T (CC BY 4.0), Sita M (CC BY 2.0)". */
function requiredPhotoNames(description: string | null | undefined): string {
  const line = (description ?? "").split("\n").find((l) => l.trim().startsWith("📷"));
  const MARK = "Wikimedia Commons:";
  const group = line?.split(" · ").find((g) => g.includes(MARK));
  if (!group) return "";
  const commons = group.slice(group.indexOf(MARK) + MARK.length);
  const byLicence = new Map<string, Set<string>>();
  for (const m of commons.matchAll(/\s*([^,()][^()]*?) \(([^()]+)\)(?:,|$)/g)) {
    const author = m[1]!.trim();
    const licence = m[2]!.trim();
    if (/^cc[ -]?by\b/i.test(licence)) byLicence.set(licence, (byLicence.get(licence) ?? new Set()).add(author));
  }
  return [...byLicence].map(([licence, authors]) => `${[...authors].join(", ")} (${licence})`).join(", ");
}

/** The photo part of the sources line. "edited" = the licence asks to say it: every photo is cropped and moves. */
function photoCredit(description: string | null | undefined, nepali: boolean): string {
  const names = requiredPhotoNames(description);
  return names ? `${nepali ? "फोटो (सम्पादित)" : "Photos (edited)"}: ${names}, Wikimedia Commons` : "";
}

/** The saved description as it is POSTED by the upload: the long "📷" line of every photographer becomes the short one. */
export function withRequiredCredits(description: string | null | undefined, language: Language): string {
  const text = (description ?? "").split("\n").filter((l) => !l.trim().startsWith("📷")).join("\n").trimEnd();
  return [text, photoCredit(description, language === "ne")].filter(Boolean).join("\n\n");
}

/**
 * The ready-to-paste caption for TikTok, Facebook and Instagram: the title (the hook) on the first line,
 * a short description (no sources), the ONE credit line only when a picture's licence requires it,
 * then the hashtags. No labels, no file names.
 */
export function captionText(
  v: { title: string | null; description: string | null; hashtags: string[] },
  /** Give the language and format: a short then gets the fix-list caption (2 lines + question + 3 tags). */
  opts: { language?: Language; format?: "SHORT" | "LONG"; env?: Record<string, string | undefined> } = {},
): string {
  if (opts.language && opts.format === "SHORT" && retentionRulesOn(opts.env)) return captionTextShort(v, opts.language, brandFor(opts.language, opts.env).hashtags, opts.env);
  const title = stripLabels(v.title ?? "");
  const description = shortDescription(v.description);
  const credit = requiredCredits(v.description);
  return [title, description, followText(opts), credit, hashtagsLine(v, opts)].filter(Boolean).join("\n\n");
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

/* ---------------------------------------------------------------- 6. script polish (2026-12-06) */
/*
 * YouTube Studio's review of all 22 videos (2026-12-06): every script had the same skeleton.
 *   - The middle line was always "But that is not even the strangest part..." (our own prompt gave it as THE example).
 *   - The last line repeated the title ("That is why ..."), so viewers swiped 3-4 s early instead of looping.
 *   - Too many numbers in one short (the rhino video said 11), and science words like "isostatic rebound".
 * The fixes below are plain code: a middle-line style picked per video, a ban list, an ending check,
 * a number counter and a hard-word list. CONTENT_RULES=v2 turns them off with the rest of V3.
 */

/** One way to turn the story in the middle ("open_loop") scene. The example is only a shape, never copied. */
export type PivotStyle = { id: string; how: string; example: string };

export const PIVOT_STYLES: PivotStyle[] = [
  { id: "contrast", how: "a sharp contrast: what you expect vs what is true", example: "Size on a map doesn't measure height." },
  { id: "flip", how: "the numbers or the picture flip when you look another way", example: "Now look up, and the numbers flip completely." },
  { id: "stakes", how: "what was at stake or almost lost (only if the facts say so)", example: "And it almost ended there for good." },
  { id: "hidden", how: "a hidden detail most people miss", example: "Look closer, and there's a detail almost nobody notices." },
  { id: "how", how: "a short 'how is that possible?' question about THIS subject", example: "So how does a country this small pull that off?" },
  { id: "turn", how: "a turn in time: then something changed", example: "Then, in just a few years, everything changed." },
];

/** Small, stable hash of a text (the same topic always gets the same style, in Nepali and English). */
export function hashOf(text: string): number {
  let h = 2166136261;
  for (const ch of text.normalize("NFC")) h = Math.imul(h ^ ch.codePointAt(0)!, 16777619) >>> 0;
  return h;
}

/** The middle-line style of one video: picked from the topic title, so both languages get the same one. */
export function pickPivotStyle(seed: string): PivotStyle {
  return PIVOT_STYLES[hashOf(seed) % PIVOT_STYLES.length]!;
}

/** The prompt lines for the middle scene and the ending (used by the research plan and the script writer). */
export function pivotAndEndingRules(seed: string): string {
  const p = pickPivotStyle(seed);
  return `- The "open_loop" scene turns the story with ${p.how}. Write it in your OWN words for THIS subject
  (shape only, do not copy: "${p.example}"). NEVER write "But that's not even the strangest part", "but that's not all"
  or "but wait": viewers have heard them in every video.
- The last ("loop_back") scene gives ONE new, vivid final detail or a short question to the viewer, and it flows straight
  back into the hook when the video replays. It must NOT repeat or sum up the title, and must NOT start with "That's why".
  Example for a dog festival: "...and in Kathmandu that day, every dog wears a flower garland. Would you celebrate it?"
- At most 3 numbers in the WHOLE short: the big "before" and "after" (e.g. "fewer than a hundred" -> "over seven hundred
  fifty"), plus one more only if it is the payoff. Drop every other year, count and percentage.
- Plain words a 12-year-old knows. Explain science with an everyday picture, not a term:
  "the ground floats up like a boat when its cargo is unloaded", never "isostatic rebound".`;
}

/** Worn-out lines that every old script used (English and Nepali). */
const BANNED_PHRASES: { re: RegExp; label: string }[] = [
  { re: /\bstrangest part\b/i, label: "strangest part" },
  { re: /\bnot even the (strangest|craziest|weirdest|best) (part|thing)\b/i, label: "not even the strangest part" },
  { re: /\bbut that'?s not all\b/i, label: "but that's not all" },
  { re: /\bbut wait\b/i, label: "but wait" },
  { re: /सबैभन्दा\s*(अनौठो|अचम्मको|रोचक)\s*कुरा\s*(त\s*)?(यो\s*)?होइन/, label: "सबैभन्दा अनौठो कुरा होइन" },
  { re: /अझै\s*(अनौठो|अचम्मको)\s*कुरा/, label: "अझै अनौठो कुरा" },
  { re: /कुरा\s*यतिमै\s*(सकिँदैन|सकिदैन)/, label: "कुरा यतिमै सकिँदैन" },
];

/** The worn-out phrases found in the lines (empty = fine). */
export function bannedPhrasesIn(lines: string[]): string[] {
  const text = lines.join("\n").normalize("NFC");
  return [...new Set(BANNED_PHRASES.filter((b) => b.re.test(text)).map((b) => b.label))];
}

/** "Nepal Fact #5" style tail of a series title, removed before comparing. */
function withoutSeries(title: string): string {
  return title.replace(/\s*[|।]\s*[^|]*#[0-9०-९]+\s*$/u, "").trim();
}

/**
 * True when the last spoken line just repeats the title ("That is why ..." + the title's words):
 * a summary tells viewers the video is over, so they swipe before it loops.
 */
export function endingRepeatsTitle(lastLine: string, title: string): boolean {
  const line = lastLine.normalize("NFC").trim();
  if (!line) return false;
  if (/^\s*(and\s+)?(that'?s|that is|this is)\s+why\b/i.test(line)) return true;
  const titleWords = [...new Set(wordsOf(withoutSeries(title)).filter((w) => !STOP.has(w) && w.length >= 3))];
  if (titleWords.length < 3) return false;
  const lineWords = new Set(wordsOf(line));
  const shared = titleWords.filter((w) => lineWords.has(w)).length;
  return shared / titleWords.length >= 0.6;
}

/* Number words that start (or continue) a spoken number. "one" and Nepali "एक"/"छ" are left out ("a", "is"). */
const EN_NUMBER_WORD = /^(two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|hundreds|thousand|thousands|million|millions|billion|billions|percent)$/i;
const NE_NUMBER_STEMS = ["दुई", "तीन", "चार", "पाँच", "सात", "आठ", "नौ", "दश", "दस", "एघार", "बाह्र", "तेह्र", "चौध", "पन्ध्र", "सोह्र", "सत्र", "अठार", "उन्नाइस", "बीस", "तीस", "चालीस", "पचास", "साठी", "सत्तरी", "असी", "नब्बे", "सय", "हजार", "लाख", "करोड", "प्रतिशत"];
function isNumberToken(w: string): boolean {
  if (/^[0-9०-९][0-9०-९,.]*$/.test(w)) return true;
  if (EN_NUMBER_WORD.test(w)) return true;
  return NE_NUMBER_STEMS.some((n) => w === n || (w.startsWith(n) && n.length >= 3));
}
/** Words that may sit INSIDE one spoken number ("three hundred AND seventy-two", "एक सय"). */
const NUMBER_GLUE = new Set(["and", "one", "एक", "point"]);

/**
 * How many separate numbers the narration says (digits or spoken words; "three hundred and seventy-two" = 1).
 * Years count too. A rough count: good enough to flag a short that lists too many.
 */
export function countNumbers(lines: string[]): number {
  let count = 0;
  for (const line of lines) {
    const words = line.normalize("NFC").toLowerCase().split(/[^\p{L}\p{M}\p{N},.]+/u).flatMap((w) => w.split("-")).map((w) => w.replace(/[,.]+$/, "")).filter(Boolean);
    let inNumber = false;
    for (const w of words) {
      if (isNumberToken(w)) {
        if (!inNumber) count++;
        inNumber = true;
      } else if (!(inNumber && NUMBER_GLUE.has(w))) {
        inNumber = false;
      }
    }
  }
  return count;
}

/** Most numbers in one short (the big "before" and "after" + one payoff). */
export const MAX_SHORT_NUMBERS = 3;
/** Most animated number cards in one V3 short. */
export const MAX_SHORT_CARDS = 2;

/** Science words that slow a short down (English only: Nepali scripts are checked by the writer rule). */
const HARD_WORDS = /\b(isostatic|isostasy|tectonics?|subduction|sedimentary|sediments?|metamorphic|igneous|lithosphere|asthenosphere|geological|geologists?|seismic|photosynthesis|biodiversity|ecosystems?|endemic|taxonomy|symbiosis|symbiotic|atmospheric|precipitation|topography|topographic|geothermal|evaporation|condensation|metabolism|velocity|phenomenon|phenomena|anthropogenic|hypoxia|hypoxic|herbivorous|carnivorous|omnivorous|morphology|monsoonal|orographic|equilibrium|circumference|demographic)\b/gi;

/** The hard science words in the lines (empty = plain). */
export function hardWordsIn(lines: string[]): string[] {
  const found = lines.join(" ").match(HARD_WORDS) ?? [];
  return [...new Set(found.map((w) => w.toLowerCase()))];
}

/** Everything the 2026-12-06 review asks to fix in a short's narration (empty = fine). */
export function scriptProblems(opts: { lines: string[]; title: string }): string[] {
  const out: string[] = [];
  const banned = bannedPhrasesIn(opts.lines);
  if (banned.length) out.push(`worn-out line: ${banned.join(", ")}`);
  if (endingRepeatsTitle(opts.lines.at(-1) ?? "", opts.title)) out.push("the last line repeats the title");
  return out;
}

/* ---------------------------------------------------------------- 7. retention fix list (2026-12-10) */
/*
 * The owner's fix list from the channel analytics (2026-12-10):
 *   1. HOOK in the first 2 seconds: say the surprise first ("9% of Earth's birds live here", "3x deeper than the
 *      Grand Canyon"). Never "Discover how...". The biggest drop is at 0:04-0:06.
 *   2. ONE fact, ONE payoff: 25-30 seconds (was 38-40). Hook > Why > Payoff > a question people answer in ~3 words.
 *   3. A visual change (text pop + zoom) at about 4 seconds, to stop the drop at 0:04-0:06.
 *   4. CAPTION: 2 lines + question + at most 3 hashtags (#subject #nepal #NamasteFacts).
 *   5. TOPICS: more "Nepal vs World" and record facts (Bird 275 views / 39 shares, Gorge 296, Snow Leopard 232).
 *      No date-history topics ("first climbed in 1953" got 6 views).
 * It only changes V3 shorts (not news, not the weekly full video).
 * Off switch: RETENTION_RULES=off (back to the rules before 2026-12-10). CONTENT_RULES=v2 turns this off too.
 */

type Env = Record<string, string | undefined>;
const envOf = (): Env => (globalThis as { process?: { env: Env } }).process?.env ?? {};

/** RETENTION_RULES setting: on by default; "off" = the rules before 2026-12-10. Needs CONTENT_RULES v3. */
export function retentionRulesOn(env: Env = envOf()): boolean {
  return contentRules(env) === "v3" && (env.RETENTION_RULES ?? "").trim().toLowerCase() !== "off";
}

/**
 * FIRST 8 SECONDS (owner's OK, 2026-12-22): on the videos we checked, most viewers left at 0:04-0:08, right after the hook.
 * On = the pop text never covers a number card and only shows words the voice is saying, the follow pill
 * waits for the end, and scene 2 must add something new. FIRST_SECONDS=off = before. Needs RETENTION_RULES.
 */
export function firstSecondsOn(env: Env = envOf()): boolean {
  return retentionRulesOn(env) && (env.FIRST_SECONDS ?? "").trim().toLowerCase() !== "off";
}

/**
 * SHORT FACTS (owner's OK, 2026-12-22): a normal short is planned from free real pages (Wikipedia + Google News), and a
 * number those pages do not have is kept out of the video. SHORT_FACTS=off = before. Needs RETENTION_RULES.
 */
export function shortFactsOn(env: Env = envOf()): boolean {
  return retentionRulesOn(env) && (env.SHORT_FACTS ?? "").trim().toLowerCase() !== "off";
}

/** How long a short should be now (seconds). */
export const RETENTION_SECONDS = { min: 25, max: 30 } as const;

/**
 * Most spoken words in a 25-30 s short. Measured on the 4 videos of 2026-12-24, with the short pauses between lines:
 * about 1.85 (Aoede) to 2.2 (Charon) words/s in both languages. The words bring a script near the range and the voice
 * pace (packages/voice/src/pace.ts) does the last few seconds.
 */
export const RETENTION_MAX_WORDS: Record<Language, number> = { en: 66, ne: 62 };
/**
 * Fewer words than this = clearly under 25 s. On 2026-12-23 three of four night shorts were only 15-20 s long.
 * A little under the asked range, so a good script a few words short is left alone.
 */
export const RETENTION_MIN_WORDS: Record<Language, number> = { en: 53, ne: 49 };
/** Words for each line between the hook and the question, so the total lands in the range below. */
export const RETENTION_LINE_WORDS: Record<Language, string> = { en: "14-17", ne: "13-16" };
/** The word range the writer is asked for (a little under the maximum, so most scripts fit at once). */
export const RETENTION_TARGET_WORDS: Record<Language, string> = { en: "56-64", ne: "52-60" };

/** Updated winners (2026-12-10 analytics): Nepal vs World and record facts. Shown to the topic picker. */
export const RETENTION_WINNERS = [
  "Nepal has about 9% of the world's bird species (275 views, 39 shares)",
  "Nepal's Kali Gandaki gorge is about 3 times deeper than the Grand Canyon (296 views)",
  "Snow leopards of Nepal's Himalaya: the cat that cannot roar (232 views)",
  "Nepal had 100 rhinos left, now 752 (5,539 views)",
  "Nepal fits inside Chile about 5 times (967 views in 4 hours)",
];

/**
 * A NEW topic type to try (owner's sample, 2026-12-10): a Nepal hero / legend story. ONE real person from Nepal,
 * told through ONE verified record. Not measured yet, so it is offered as an idea, not as a winner.
 */
export const HERO_STORY_IDEA =
  'Nepal hero / legend: ONE real person from Nepal told through ONE verified record (e.g. "Mingma David Sherpa: one of the 10 Nepali climbers who made the first winter summit of K2, January 2021")';

/** Updated losers: date-history topics joined space and weather. */
export const RETENTION_LOSERS = [
  "Everest was first climbed in 1953 (a date from history: 6 views)",
  ...LOSING_EXAMPLES,
];

/** Growth series shares now: more Nepal vs World (it wins), less world mysteries. */
export const RETENTION_SERIES_SHARE: Record<string, number> = {
  "nepal-vs-world": 0.45,
  "nepal-fact": 0.35,
  "himalaya-files": 0.15,
  "duniya-rahasya": 0.05,
};

/** Record and comparison words: what our winners said in their first words. */
const RECORD_EN = /\b(deepest|highest|tallest|biggest|largest|smallest|oldest|longest|fastest|only|most|more than|times|than|percent|per cent|record|world'?s|every|no other|half|double|twice|triple)\b|%|\b[0-9]+x\b/i;
const RECORD_NE = /(सबैभन्दा|मात्र|मात्रै|गुणा|भन्दा|प्रतिशत|विश्वकै|संसारकै|एक्लो|आधा|दोब्बर|तेब्बर|%)/;

/** Openers that tell instead of surprise: "Discover how...", "Learn why...", "Meet the...". */
const TELL_OPENERS =
  /^\s*(discover|learn|find out|explore|meet|watch|imagine|ever wondered|have you ever|did you know|here'?s|here is|this is|let me|let'?s|today|in this video|welcome|hello|hi|namaste|so,|जान्नुहोस्|हेर्नुहोस्|आउनुहोस्|कल्पना गर्नुहोस्|के तपाईंलाई थाहा|के तपाईलाई थाहा|आज|नमस्ते|नमस्कार|यो भिडियोमा)/i;

/** An everyday-life comparison: "more times than you have flown in a plane", "taller than 3 Eiffel Towers". */
const EVERYDAY_EN = /\b(more|less|fewer|longer|higher|taller|faster|bigger|older|deeper|heavier)\b[^.?!]{0,30}\bthan\b|\b(times|as (big|tall|high|long|old|heavy) as)\b/i;
const EVERYDAY_NE = /(भन्दा\s*(बढी|धेरै|ठूलो|अग्लो|लामो|पुरानो|गहिरो)|गुणा|जत्तिकै)/;

/**
 * True when a hook says the surprise at once, and does not open with "Discover / Learn / Meet / Did you know...":
 *   - a number, a record or a comparison in its FIRST 4 words ("9% of Earth's birds live here."), or
 *   - (2026-12-10, owner's Sherpa sample) an everyday-life comparison in its first 10 words, in a hook of
 *     at most 18 words: "He has stood on top of the world more times than most people have flown in a plane."
 */
export function hookSaysSurpriseFirst(text: string, numberFree = false): boolean {
  const clean = text.normalize("NFC").trim();
  if (!clean || TELL_OPENERS.test(clean)) return false;
  if (numberFree) return true; // the check below looks for a number or a record, which this story does not have
  const words = clean.split(/\s+/);
  const first4 = words.slice(0, 4).join(" ");
  if (hasNumber(first4) || RECORD_EN.test(first4) || RECORD_NE.test(first4)) return true;
  const first10 = words.slice(0, 10).join(" ");
  return words.length <= 18 && (EVERYDAY_EN.test(first10) || EVERYDAY_NE.test(first10));
}

/** The words a viewer hears (any script), for the length check. */
export function spokenWordCount(lines: string[]): number {
  return lines.reduce((n, l) => n + l.normalize("NFC").split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length, 0);
}

/**
 * True when the last line ends with a short question people can answer in about 3 words
 * ("Which one would you visit?", "तपाईं कुन रोज्नुहुन्छ?"): its last sentence ends with "?" and has at most 12 words.
 */
export function endsWithShortQuestion(lastLine: string): boolean {
  const line = lastLine.normalize("NFC").trim();
  if (!/[?？]\s*["”']?$/.test(line)) return false;
  const sentences = line.split(/(?<=[.!।?？])\s+/).filter(Boolean);
  const question = sentences.at(-1) ?? line;
  return question.split(/\s+/).filter(Boolean).length <= 12;
}

/**
 * True for a date-history topic: the only number is a year ("first climbed in 1953", "founded in 1768")
 * and there is no record or comparison. These got the fewest views.
 */
export function isDateHistoryTopic(text: string): boolean {
  const t = text.normalize("NFC");
  const nums = numbersOf(t).map((n) => n.replace(/[,.]/g, ""));
  const years = nums.filter((n) => /^(1[0-9]{3}|20[0-9]{2})$/.test(n));
  const historyWords = /\b(first (climbed|ascent|summit|reached|built|opened|discovered)|founded|was born|anniversary|history of|in the year|since)\b|(पहिलो पटक|स्थापना|जन्म|इतिहास|सालमा)/i;
  const hasRecord = RECORD_EN.test(t.replace(/\b(1[0-9]{3}|20[0-9]{2})\b/g, "")) || RECORD_NE.test(t);
  if (years.length && years.length === nums.length && !hasRecord) return true;
  return historyWords.test(t) && !hasRecord && nums.every((n) => years.includes(n));
}

/** The start of the "too short" problem. Alone it is worth a retry only when enough free AI requests are left. */
export const TOO_SHORT = "too short";

/** What the fix list still finds wrong in a short's narration (empty = fine). */
export function retentionProblems(opts: { lines: string[]; language: Language; numberFree?: boolean }): string[] {
  const out: string[] = [];
  const label = hookRulesOn() ? hookLabelProblem(opts.lines[0] ?? "") : "";
  if (!hookSaysSurpriseFirst(opts.lines[0] ?? "", opts.numberFree)) out.push("the hook does not say the surprise first");
  else if (label) out.push(label);
  const words = spokenWordCount(opts.lines);
  if (words > RETENTION_MAX_WORDS[opts.language]) out.push(`too long (${words} words, max ${RETENTION_MAX_WORDS[opts.language]})`);
  if (words < RETENTION_MIN_WORDS[opts.language]) out.push(`${TOO_SHORT} (${words} words, at least ${RETENTION_MIN_WORDS[opts.language]})`);
  if (!endsWithShortQuestion(opts.lines.at(-1) ?? "")) out.push("the last line is not a short question");
  return out;
}

/** Most hashtags on a short now. */
export const RETENTION_HASHTAGS = 3;

const GENERIC_TAGS = new Set(["shorts", "facts", "didyouknow", "viral", "fyp", "trending", "foryou", "foryoupage", "explore", "reels", "nepali", "learnsomethingnew", "nepalifacts", "रोचकतथ्य"]);
const isNepalTag = (t: string) => ["nepal", "नेपाल"].includes(t.toLowerCase());

/**
 * At most 3 hashtags: one about the subject, one for Nepal, the brand ("#rhino #nepal #NamasteFacts").
 * Works on the V3 list (subject, subject, nepal, shorts, brand) and on any older, longer list.
 */
export function limitHashtags(tags: string[], opts: { language: Language; brand: string[]; max?: number }): string[] {
  const max = opts.max ?? RETENTION_HASHTAGS;
  const clean = [...new Set(tags.map(tagOf).filter(Boolean))];
  const lower = (t: string) => t.toLowerCase();
  const brandSet = new Set(opts.brand.map((b) => lower(tagOf(b))));
  const subject = clean.find((t) => !brandSet.has(lower(t)) && !isNepalTag(t) && !GENERIC_TAGS.has(lower(t)));
  const nepal = clean.find(isNepalTag) ?? (opts.language === "ne" ? "नेपाल" : "nepal");
  const brand = clean.find((t) => brandSet.has(lower(t))) ?? tagOf(opts.brand[0] ?? "");
  const out: string[] = [];
  for (const t of [subject, nepal, brand]) if (t && !out.some((o) => lower(o) === lower(t))) out.push(t);
  for (const t of clean) {
    if (out.length >= max) break;
    if (!out.some((o) => lower(o) === lower(t)) && !GENERIC_TAGS.has(lower(t))) out.push(t);
  }
  return out.slice(0, max);
}

/**
 * MORE HASHTAGS + OUR HANDLES (owner ask, 2026-12-23). SOCIAL_TAGS=off = before (3 hashtags on a short, no handle line).
 * 5 is the most that is safe: Instagram allows 5 per post (since December 2025) and TikTok is reported to allow 5.
 * The same text is pasted on every platform, so the smallest limit decides.
 */
export const POST_HASHTAGS = 5;

export function socialTagsOn(env: Env = envOf()): boolean {
  return contentRules(env) === "v3" && (env.SOCIAL_TAGS ?? "").trim().toLowerCase() !== "off";
}

/**
 * The 5 hashtags of a post: subject, Nepal, #NamasteFacts, this channel's handle, then a second subject tag.
 * The first 3 stay as before, because YouTube shows the first 3 with the title. Never a sister channel's tag.
 * Older videos were saved with one subject tag only; a Nepal tag fills their last place.
 */
export function postHashtags(tags: string[], language: Language, env: Env = envOf()): string[] {
  const lower = (t: string) => t.toLowerCase();
  const brand = channelHashtags(language, env).map(tagOf);
  const clean = tags.map(tagOf).filter(Boolean);
  const subjects = clean.filter((t) => !isUselessTag(t) && !isNepalTag(t) && !GENERIC_TAGS.has(lower(t)) && !lower(t).startsWith("namastefacts") && !brand.some((b) => lower(b) === lower(t)));
  const nepal = clean.find(isNepalTag) ?? (language === "ne" ? "नेपाल" : "nepal");
  const order = [...subjects.slice(0, 1), nepal, ...brand, ...subjects.slice(1), language === "ne" ? "nepal" : "NepalFacts"];
  return order.filter((t, i) => order.findIndex((x) => lower(x) === lower(t)) === i).slice(0, POST_HASHTAGS);
}

/** The handle line for the posted text, or "" (switch off, or the language is not known). */
function followText(opts: { language?: Language; env?: Env }): string {
  return opts.language && socialTagsOn(opts.env) ? followLine(opts.language) : "";
}

/** New words a line needs to say something of its own, even when it also has the title's words in it. */
const OWN_WORDS = 6;

/**
 * True when a description line only repeats the title (V3 descriptions started with the hook = the title).
 * A line that also tells something new is no repeat: the approved description of the yak cheese video had the words of its
 * short title in it and was dropped whole from the posted text (2026-12-31).
 */
export function repeatsTitle(line: string, title: string): boolean {
  const tw = [...new Set(wordsOf(title).filter((w) => !STOP.has(w)))];
  if (!tw.length) return false;
  const lw = new Set(wordsOf(line));
  if ([...lw].filter((w) => !STOP.has(w) && !tw.includes(w)).length >= OWN_WORDS) return false;
  return tw.filter((w) => lw.has(w)).length / tw.length >= 0.7;
}

/**
 * The fix-list caption: 2 lines (the title = the hook, then ONE key fact) + the question + at most 3 hashtags.
 * The one licence credit line stays when a picture needs it (owner's rule, 2026-12-08).
 */
export function captionTextShort(v: { title: string | null; description: string | null; hashtags: string[] }, language: Language, brand: string[], env?: Env): string {
  const title = stripLabels(v.title ?? "");
  const lines = shortDescription(v.description)
    .split("\n")
    .filter((l) => l && !repeatsTitle(l, title));
  const question = lines.find((l) => /[?？]\s*$/.test(l)) ?? "";
  const fact = lines.find((l) => l !== question) ?? "";
  const credit = requiredCredits(v.description);
  const tags = (socialTagsOn(env) ? postHashtags(v.hashtags, language, env) : limitHashtags(v.hashtags, { language, brand }))
    .map((h) => `#${h}`)
    .join(" ");
  return [[title, fact].filter(Boolean).join("\n"), question, followText({ language, env }), credit, tags].filter(Boolean).join("\n\n");
}

/* ---------------------------------------------------------------- 8. title and description apart (2026-12-10) */
/*
 * YouTube, TikTok and Facebook have a separate Title box and Description box, but the caption file
 * put both in one place (line 1 = title). The two functions below give each box its own text.
 * They use the same rules as captionText (no labels, no sources, the one required credit line,
 * max 3 hashtags on a short), so title + description together say exactly what the caption says.
 */

/** The title alone, one line, no labels: for the Title box. */
export function titleText(v: { title: string | null }): string {
  return stripLabels(v.title ?? "").replace(/\s*\n+\s*/g, " ").trim();
}

/**
 * Everything that goes in the Description box: the short description (on a short: one key fact +
 * the question), the ONE credit line only when a licence requires it, then the hashtags.
 * It never starts with the title.
 */
export function descriptionText(
  v: { title: string | null; description: string | null; hashtags: string[] },
  opts: DescriptionOpts = {},
): string {
  return [descriptionBody(v, opts), hashtagsLine(v, opts)].filter(Boolean).join("\n\n");
}

/**
 * Options of descriptionText / descriptionBody.
 * `sourcesLine` (2026-12-13): when given (even ""), it REPLACES the "📷 Credit: ..." line, so all credits
 * and sources are in ONE place ("Sources: A, B, C", names only, no links). Left out = the old credit line.
 */
export type DescriptionOpts = { language?: Language; format?: "SHORT" | "LONG"; env?: Record<string, string | undefined>; sourcesLine?: string };

/**
 * The description WITHOUT the hashtags: the short description (on a short: one key fact + the
 * question), then the ONE credit line only when a licence requires it. Never the title.
 */
export function descriptionBody(
  v: { title: string | null; description: string | null },
  opts: DescriptionOpts = {},
): string {
  const credit = opts.sourcesLine !== undefined ? opts.sourcesLine.trim() : requiredCredits(v.description);
  if (opts.language && opts.format === "SHORT" && retentionRulesOn(opts.env)) {
    // Same pick as captionTextShort: one fact line that is not the title again, then the question.
    const title = titleText(v);
    const lines = shortDescription(v.description)
      .split("\n")
      .filter((l) => l && !repeatsTitle(l, title));
    const question = lines.find((l) => /[?？]\s*$/.test(l)) ?? "";
    const fact = lines.find((l) => l !== question) ?? "";
    return [fact, question, followText(opts), credit].filter(Boolean).join("\n\n");
  }
  return [shortDescription(v.description), chapterList(v.description), followText(opts), credit].filter(Boolean).join("\n\n");
}

/** The hashtags on one line ("#a #b #c"): 5 (postHashtags). SOCIAL_TAGS=off: at most 3 on a short (fix list). */
export function hashtagsLine(
  v: { hashtags: string[] },
  opts: { language?: Language; format?: "SHORT" | "LONG"; env?: Record<string, string | undefined> } = {},
): string {
  if (opts.language && socialTagsOn(opts.env)) {
    return postHashtags(v.hashtags, opts.language, opts.env)
      .map((h) => `#${h}`)
      .join(" ");
  }
  if (opts.language && opts.format === "SHORT" && retentionRulesOn(opts.env)) {
    return limitHashtags(v.hashtags, { language: opts.language, brand: brandFor(opts.language, opts.env).hashtags })
      .map((h) => `#${h}`)
      .join(" ");
  }
  return v.hashtags.map((h) => `#${tagOf(h)}`).filter((h) => h.length > 1).join(" ");
}

/* ---------------------------------------------------------------- 9. ONE text file per video (2026-12-11) */
/*
 * Owner ask 2026-12-11: the zip had 4-5 text files per video (-title, -description, -caption,
 * -pinned-comment). Now each video gets ONE .txt, top to bottom: Title, Description, Hashtags, Sources.
 * The .srt subtitles stay a separate file.
 * Owner ask 2026-12-12: no headings inside the file any more, only the content (TEXT_HEADINGS=on = old).
 */

/** A web page a fact came from, e.g. { name: "Kathmandu Post", url: "https://..." }. */
export type FactSource = { name?: string | null; url: string };

/**
 * Every source of a video, one per line, no repeats:
 *   1. the credit / source lines the pipeline saved in the description ("📷 Photos: ...", "स्रोत: DNPWC"),
 *   2. the web pages the research used ("Name: https://...").
 */
export function sourceLines(description: string | null | undefined, factSources: FactSource[] = []): string[] {
  const lines: string[] = [];
  const add = (line: string) => {
    const l = line.trim();
    if (l && !lines.includes(l)) lines.push(l);
  };
  for (const l of stripLabels(description ?? "").split("\n")) if (CREDIT_LINE.test(l)) add(l);
  for (const s of factSources) {
    const url = s.url?.trim();
    if (!url || lines.some((l) => l.includes(url))) continue;
    const name = s.name?.trim();
    add(name && name !== url ? `${name}: ${url}` : url);
  }
  return lines;
}

/** Section headings of the one text file (same in both languages, so they are easy to spot). */
export const TEXT_FILE_HEADINGS = { title: "TITLE", description: "DESCRIPTION", hashtags: "HASHTAGS", sources: "SOURCES", comment: "PINNED COMMENT (post it, then pin it)" } as const;

/**
 * The ONE text file of a video (no headings, a blank line between parts, empty parts left out):
 *
 *   <the title>
 *
 *   <short text + question, and the one required credit line>
 *
 *   #a #b #c
 *
 *   <sources, one per line>
 *
 *   <the pinned comment, only when there is one>
 */
export function videoTextFile(
  v: { title: string | null; description: string | null; hashtags: string[]; comment?: string | null },
  opts: { language?: Language; format?: "SHORT" | "LONG"; env?: Record<string, string | undefined>; sources?: FactSource[] } = {},
): string {
  const env = opts.env ?? envOf();
  // Default (owner ask 2026-12-13): ONE "Sources: A, B" line, names only, no links (Facebook's free plan
  // refuses text with URLs), and the credit line leaves the description so credits are in ONE place.
  // SOURCE_LINKS=on = the old way: credit line in the description + every source line with its URL.
  const links = sourceLinks(env);
  const sources = links ? sourceLines(v.description, opts.sources) : [sourcesLine(v.description, opts.sources, opts.language)].filter(Boolean);
  const sections: [string, string][] = [
    [TEXT_FILE_HEADINGS.title, titleText(v)],
    [TEXT_FILE_HEADINGS.description, descriptionBody(v, links ? opts : { ...opts, sourcesLine: "" })],
    [TEXT_FILE_HEADINGS.hashtags, hashtagsLine(v, opts)],
    [TEXT_FILE_HEADINGS.sources, sources.join("\n")],
  ];
  if (v.comment?.trim()) sections.push([TEXT_FILE_HEADINGS.comment, v.comment.trim()]);
  // TEXT_HEADINGS=on brings back the 2026-12-11 file with a heading over each part ("-" for an empty part).
  if (textHeadings(env)) return sections.map(([h, text]) => `${h}\n${text || "-"}`).join("\n\n") + "\n";
  // Default (owner ask 2026-12-12): NO headings, only the content, one blank line between parts.
  // Empty parts are left out, so there are no stray "-" lines.
  return sections.map(([, text]) => text.trim()).filter(Boolean).join("\n\n") + "\n";
}

/** TEXT_HEADINGS=on (env): put the old TITLE / DESCRIPTION / HASHTAGS / SOURCES headings back in the .txt. */
export function textHeadings(env: Record<string, string | undefined> = envOf()): boolean {
  return ["on", "1", "true", "yes"].includes((env.TEXT_HEADINGS ?? "").trim().toLowerCase());
}

/* ---------------------------------------------------------------- 10. sources as NAMES only (2026-12-13) */
/*
 * Owner ask 2026-12-13: Facebook's free plan does not let them post text that has a URL in it.
 * So the sources are written as names only, comma-separated, on ONE line, with every credit in that
 * same place:   Sources: DNPWC, The Kathmandu Post, Hari B (CC BY 4.0, Wikimedia Commons)
 * SOURCE_LINKS=on (env) brings back the old lines with links.
 */

/** SOURCE_LINKS=on (env): the old source lines WITH their URLs, and the credit line inside the description. */
export function sourceLinks(env: Record<string, string | undefined> = envOf()): boolean {
  return ["on", "1", "true", "yes"].includes((env.SOURCE_LINKS ?? "").trim().toLowerCase());
}

const URL_IN_TEXT = /\b(?:https?:\/\/|www\.)\S+/giu;
const DOMAIN_ONLY = /^(?:[a-z0-9-]+\.)+[a-z]{2,}(?:\/\S*)?$/i;

/**
 * A name that can never become a link: URLs are removed, and a bare domain ("wwfnepal.org"), which
 * Facebook also turns into a link, becomes a known name ("Election Commission Nepal") or its main word ("wwfnepal").
 */
export function plainSourceName(raw: string): string {
  const name = raw
    .replace(URL_IN_TEXT, (url) => domainName(url.replace(/^https?:\/\//i, "")))
    .replace(/\s+/g, " ")
    .replace(/^[\s:·|,–—-]+|[\s:·|,–—-]+$/gu, "")
    .trim();
  return DOMAIN_ONLY.test(name) ? domainName(name) : name;
}

/** "election.gov.np/x" -> "Election Commission Nepal" (known), "www.wwfnepal.org/x" -> "wwfnepal", "nepalnews.com.np" -> "nepalnews". */
function domainName(urlWithoutScheme: string): string {
  const host = urlWithoutScheme.split(/[/?#]/)[0]!.toLowerCase().replace(/^www\./, "");
  const known = sourceName(host);
  if (known && !DOMAIN_ONLY.test(known)) return known;
  const labels = host.split(".");
  if (labels.length < 2) return host;
  const i = labels.length > 2 && /^(com|org|gov|edu|net|co|ac)$/.test(labels[labels.length - 2]!) ? labels.length - 3 : labels.length - 2;
  return labels[i] ?? "";
}

/** Splits "A · B, C | D" into names. */
function splitNames(text: string): string[] {
  return text.split(/\s*[·|]\s*|,\s+(?![^()]*\))/u).map((n) => n.trim()).filter(Boolean);
}

/** The names in ONE credit / source line the pipeline saved ("📷 Photos: Unsplash: Ram K · Wikimedia Commons: Hari B (CC BY 4.0)"). */
function namesInCreditLine(line: string): string[] {
  let l = line.trim().replace(/^[📷🎵🎶🎬🎞🎥🔗]\uFE0F?\s*/u, "");
  // "Photo by Sita M on Unsplash" -> "Sita M (Unsplash)"
  const by = l.match(/^(?:photos?|videos?|music|audio|footage|clips?|images?|pictures?)\s+by\s+(.+?)(?:\s+(?:on|from|via)\s+(.+))?$/iu);
  if (by) return [by[2] ? `${by[1]!.trim()} (${by[2]!.trim()})` : by[1]!.trim()];
  // Drop the label: "Photos:", "Source:", "स्रोत:", "फोटो:", "Credit:" ...
  l = l.replace(/^(?:photos?|videos?|music|audio|footage|clips?|credits?|sources?|images?|pictures?|स्रोत|फोटो(?:\/भिडियो)?|भिडियो|संगीत)\s*:\s*/iu, "");
  const names: string[] = [];
  for (const group of l.split(/\s+·\s+/u)) {
    // "Wikimedia Commons: Hari B (CC BY 4.0), Gita T (CC0)" / "Unsplash: Ram K, Sita M"
    const m = group.match(/^([^:()]{2,40}?):\s+(.+)$/u);
    if (m && !/^https?$/i.test(m[1]!.trim())) {
      const provider = m[1]!.trim();
      for (const who of splitNames(m[2]!)) {
        const lic = who.match(/^(.+?)\s*\(([^()]+)\)$/u);
        if (lic && /^cc[ -]?by\b/i.test(lic[2]!.trim())) names.push(`${lic[1]!.trim()} (${lic[2]!.trim()}, ${provider})`);
        else names.push(`${(lic ? lic[1]! : who).trim()} (${provider})`);
      }
    } else names.push(...splitNames(group));
  }
  return names;
}

/**
 * Every source and credit of a video as NAMES only, no repeats, no links:
 *   1. the credit / source lines the pipeline saved in the description,
 *   2. the web pages the research used (their name, never the URL).
 */
export function sourceNames(description: string | null | undefined, factSources: FactSource[] = []): string[] {
  const names: string[] = [];
  const add = (raw: string) => {
    const n = plainSourceName(raw);
    if (n && !names.some((x) => x.toLowerCase() === n.toLowerCase())) names.push(n);
  };
  for (const l of stripLabels(description ?? "").split("\n")) if (CREDIT_LINE.test(l)) namesInCreditLine(l).forEach(add);
  for (const s of factSources) {
    // News pages are saved as "Publisher: Headline": keep the publisher only.
    const name = (s.name ?? "").split(/:\s/u)[0]!.trim();
    add(name || s.url);
  }
  return names;
}

/** Most fact sources named in the posted text. All of them stay on the dashboard. */
export const MAX_POSTED_SOURCES = 2;

/**
 * The ONE sources line of the posted text: "Sources: Wikipedia, DNPWC · Photos (edited): Hari B (CC BY 4.0), Wikimedia Commons",
 * or "" when there is nothing. Owner, 2026-12-28: the credits were too long. Since 2026-12-13 this line had named every
 * photographer again, also those whose licence asks for no credit (Unsplash, Pexels, CC0, public domain).
 */
export function sourcesLine(description: string | null | undefined, factSources: FactSource[] = [], language?: Language): string {
  const nepali = language === "ne";
  // Photo and music lines are left out here: only "Source: ..." lines and the research pages are fact sources.
  const said = stripLabels(description ?? "").split("\n").filter((l) => /^\s*(sources?|स्रोत)\s*:/iu.test(l)).join("\n");
  const facts = sourceNames(said, factSources).slice(0, MAX_POSTED_SOURCES);
  return [facts.length ? `${nepali ? "स्रोत" : "Sources"}: ${facts.join(", ")}` : "", photoCredit(description, nepali)].filter(Boolean).join(" · ");
}
