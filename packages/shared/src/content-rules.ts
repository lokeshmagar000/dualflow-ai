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
 * Credit / source lines the pipeline adds to the saved description (e.g. "📷 Photos: Unsplash: Ram K",
 * "📷 फोटो: ...", "Source: ..."). They stay in the database, but the owner does not want them in the
 * text they copy or download.
 */
const CREDIT_LINE =
  /^\s*(?:[📷🎵🎶🎬🎞🎥🔗]|(?:photos?|videos?|music|audio|footage|clips?|credits?|sources?|images?|pictures?)\b\s*(?:by\b|:)|स्रोत\s*:|फोटो\s*:|भिडियो\s*:|संगीत\s*:)/iu;

/** Most lines a "light" description keeps (V3 writes 3: hook, key fact, question). */
export const SHORT_DESCRIPTION_LINES = 3;

/**
 * The description as the owner pastes it: no labels, no credit/source lines, no hashtags inside,
 * at most SHORT_DESCRIPTION_LINES lines.
 */
export function shortDescription(description: string | null | undefined): string {
  return stripLabels(description ?? "")
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l !== "" && !CREDIT_LINE.test(l) && !/^(#\S+\s*)+$/u.test(l))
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
  const line = (description ?? "").split("\n").find((l) => l.trim().startsWith("📷"));
  if (!line) return "";
  const nepali = /फोटो/.test(line);
  const MARK = "Wikimedia Commons:";
  const group = line.split(" · ").find((g) => g.includes(MARK));
  if (!group) return "";
  const commons = group.slice(group.indexOf(MARK) + MARK.length);
  const names: string[] = [];
  for (const m of commons.matchAll(/\s*([^,()][^()]*?) \(([^()]+)\)(?:,|$)/g)) {
    const [, author, licence] = m;
    if (/^cc[ -]?by\b/i.test(licence!.trim())) names.push(`${author!.trim()} (${licence!.trim()})`);
  }
  if (!names.length) return "";
  return `${nepali ? "📷 फोटो/भिडियो:" : "📷 Credit:"} ${[...new Set(names)].join(", ")}, Wikimedia Commons`;
}

/**
 * The ready-to-paste caption for TikTok, Facebook and Instagram: the title (the hook) on the first line,
 * a short description (no sources), the ONE credit line only when a picture's licence requires it,
 * then the hashtags. No labels, no file names.
 */
export function captionText(v: { title: string | null; description: string | null; hashtags: string[] }): string {
  const title = stripLabels(v.title ?? "");
  const description = shortDescription(v.description);
  const credit = requiredCredits(v.description);
  const tags = v.hashtags.map((h) => `#${tagOf(h)}`).filter((h) => h.length > 1).join(" ");
  return [title, description, credit, tags].filter(Boolean).join("\n\n");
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
function hashOf(text: string): number {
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
