/**
 * CINEMATIC DOCUMENTARY LOOK (the owner's "Namaste Facts master prompt", 2026-11-29).
 *
 * The rules a documentary editor follows, written as small functions so they can be tested:
 *   - one colour grade for the whole video, picked from the topic (wildlife, ocean, history...)
 *   - every shot gets a camera move that fits its shot type (wide -> slow pull-out, macro -> push-in)
 *   - transitions follow the story (same subject = zoom, new idea = blur, time jump = light,
 *     big reveal = flash), never a random effect on every cut
 *   - captions move away from the subject's face
 *   - a quality check before the video is saved (see qualityCheck)
 *
 * VIDEO_LOOK=v2 turns all of this off (back to the Style V2 look).
 */
import { bannedPhrasesIn, countNumbers, endingRepeatsTitle, hardWordsIn, MAX_SHORT_NUMBERS } from "@dualflow/shared";
import type { CameraMove, Grade, ShotType, TransitionKind } from "./v2types";

/** Is the cinematic look on? (VIDEO_LOOK=v2 turns it off; default on.) */
export function cinemaOn(): boolean {
  return (process.env.VIDEO_LOOK ?? "cinematic").toLowerCase() !== "v2";
}

export const SHOT_TYPES: readonly ShotType[] = ["wide", "close", "macro", "aerial", "underwater", "tracking", "detail", "map", "archive"];
export const GRADES: readonly Grade[] = ["wildlife", "ocean", "mountain", "sky", "history", "culture", "city", "science"];

/** The AI's answer -> a known shot type ("" or anything else = guess from the picture words). */
export function shotTypeOf(value: string | undefined | null, query = ""): ShotType {
  const v = (value ?? "").trim().toLowerCase();
  if ((SHOT_TYPES as readonly string[]).includes(v)) return v as ShotType;
  const q = query.toLowerCase();
  if (/\b(aerial|drone|from above|bird'?s? eye)\b/.test(q)) return "aerial";
  if (/\b(underwater|under water|coral|reef|scuba)\b/.test(q)) return "underwater";
  if (/\b(macro|eye|eyes|fur|feather|skin|insect|ant|bee|petal|dew)\b/.test(q)) return "macro";
  if (/\b(map|globe|earth from space)\b/.test(q)) return "map";
  if (/\b(close ?up|face|portrait)\b/.test(q)) return "close";
  if (/\b(running|flying|walking|swimming|driving|train)\b/.test(q)) return "tracking";
  return "wide";
}

/**
 * Words added to the stock search so we get the right kind of shot
 * ("snow leopard" + aerial -> "snow leopard aerial"). Empty = search as it is.
 */
export function shotSearchWords(shot: ShotType): string {
  return { aerial: "aerial", underwater: "underwater", macro: "macro close up", close: "close up", tracking: "", wide: "", detail: "", map: "", archive: "" }[shot];
}

/** The search phrases for a shot: the shot-type version first, then the plain words. */
export function cinematicQueries(queries: string[], shot: ShotType): string[] {
  const extra = shotSearchWords(shot);
  const first = queries[0];
  if (!extra || !first || first.toLowerCase().includes(extra.split(" ")[0]!)) return queries;
  return [...new Set([`${first} ${extra}`, ...queries])];
}

/** The AI's grade -> a known grade; "" = guess from the topic words. */
export function gradeFor(value: string | undefined | null, topic: string): Grade {
  const v = (value ?? "").trim().toLowerCase();
  if ((GRADES as readonly string[]).includes(v)) return v as Grade;
  const t = topic.toLowerCase();
  if (/\b(ocean|sea|fish|shark|whale|coral|reef|underwater|octopus|dolphin)s?\b/.test(t)) return "ocean";
  if (/\b(space|planet|moon|sun|star|galaxy|nasa|orbit|sky|comet|mars)s?\b/.test(t)) return "sky";
  if (/\b(animal|wildlife|tiger|leopard|rhino|elephant|bird|yak|snake|insect|jungle|forest|cat|dog|bear|deer|monkey|panda)s?\b/.test(t)) return "wildlife";
  if (/\b(everest|himalaya|mountain|peak|glacier|snow|trek)s?\b/.test(t)) return "mountain";
  if (/\b(history|king|kingdom|war|ancient|empire|old|century|treaty|dynasty|rana|shah)s?\b/.test(t)) return "history";
  if (/\b(festival|temple|culture|food|dance|religion|tradition|dashain|tihar|music)s?\b/.test(t)) return "culture";
  if (/\b(city|kathmandu|traffic|building|road|economy|money|business)s?\b/.test(t)) return "city";
  return "science";
}

/**
 * The documentary colour grade, as CSS (drawn by VideoV2.tsx).
 *   filter   on every picture: gentle contrast and saturation, never crushed blacks or HDR
 *   tint     a soft colour wash on top (soft-light blend), the "look" of the film
 */
export const GRADE_LOOK: Record<Grade, { filter: string; tint: string; tintOpacity: number }> = {
  // Natural forest greens and rich golden sunlight.
  wildlife: { filter: "contrast(1.06) saturate(1.08) brightness(1.02)", tint: "linear-gradient(160deg, #ffcf7a 0%, #6f8f3a 100%)", tintOpacity: 0.16 },
  // Deep cinematic blues, controlled highlights.
  ocean: { filter: "contrast(1.05) saturate(1.06) brightness(0.99)", tint: "linear-gradient(180deg, #5fb4d8 0%, #0b3b66 100%)", tintOpacity: 0.2 },
  // Cool clean snow, warm sun on the peaks.
  mountain: { filter: "contrast(1.07) saturate(1.02) brightness(1.02)", tint: "linear-gradient(180deg, #ffd9a0 0%, #7aa6d6 100%)", tintOpacity: 0.14 },
  // Deep blue night, cool highlights.
  sky: { filter: "contrast(1.08) saturate(1.04) brightness(0.98)", tint: "linear-gradient(180deg, #1c2a5c 0%, #4a6fb5 100%)", tintOpacity: 0.18 },
  // Warm, a little faded, like an old print (never sepia-brown).
  history: { filter: "contrast(1.04) saturate(0.86) brightness(1.01) sepia(0.12)", tint: "linear-gradient(180deg, #e8c48a 0%, #6b4a2b 100%)", tintOpacity: 0.16 },
  // Warm, rich colours of festivals and temples.
  culture: { filter: "contrast(1.06) saturate(1.1) brightness(1.01)", tint: "linear-gradient(160deg, #ffb35c 0%, #a3203a 100%)", tintOpacity: 0.13 },
  // Teal shadows, warm highlights (modern city look).
  city: { filter: "contrast(1.07) saturate(1.0) brightness(1.0)", tint: "linear-gradient(180deg, #ffb070 0%, #1f6f78 100%)", tintOpacity: 0.15 },
  // Clean and neutral, slightly cool.
  science: { filter: "contrast(1.05) saturate(1.02) brightness(1.01)", tint: "linear-gradient(180deg, #d8ecff 0%, #3a5f8f 100%)", tintOpacity: 0.12 },
};

/** Which code-made background sound fits the grade. */
export function ambienceFor(grade: Grade): "forest" | "ocean" | "wind" | "night" | "city" | null {
  return ({ wildlife: "forest", ocean: "ocean", mountain: "wind", sky: "night", history: null, culture: null, city: "city", science: null } as const)[grade];
}

/** One shot before the camera plan: its line, its purpose, its shot type, and whether it continues the line before it. */
export type PlanInput = {
  startMs: number;
  endMs: number;
  /** The spoken line (scene order) this shot belongs to. */
  order: number;
  purpose: string | null;
  shot: ShotType;
  /** True when this is another piece of the SAME line (same subject). */
  extra: boolean;
  /** The line has a year in it (a jump in time). */
  year?: boolean;
  /** The picture is a photo (photos get a 2.5D dolly instead of a flat zoom). */
  photo?: boolean;
};

/**
 * The camera plan: a move and a transition for every shot, from the story (never random).
 *   wide / establishing -> slow pull-out          close / macro / detail -> slow push-in (+ focus pull)
 *   aerial / tracking   -> pan, taking turns       map -> push-in            archive photo -> dolly (2.5D)
 *   payoff (big reveal) -> push-in + flash         hook -> push-in, hard cut (instant)
 * Transitions:
 *   same line, another view -> zoom (match cut)     new line -> blur in the last pan's direction, else cut
 *   new chapter / open loop / ending -> whip         year in the line -> light leak       payoff -> flash
 */
export function planCamera(shots: PlanInput[]): { move: CameraMove; transition: TransitionKind; focusPull: boolean }[] {
  let panTurn = 0;
  let lastPan: "panLeft" | "panRight" | null = null;
  return shots.map((s, i) => {
    const prev = shots[i - 1];
    const newLine = !prev || prev.order !== s.order;
    const payoffStart = s.purpose === "payoff" && newLine;
    let move: CameraMove;
    if (i === 0 || payoffStart) move = "push";
    else if (s.shot === "aerial" || s.shot === "tracking") move = panTurn++ % 2 === 0 ? "panRight" : "panLeft";
    else if (s.shot === "close" || s.shot === "macro" || s.shot === "detail" || s.shot === "map") move = "push";
    else if (s.shot === "archive") move = "dolly";
    else if (s.shot === "underwater") move = "rise";
    else move = newLine ? "pull" : "dolly";
    // A still photo of a wide scene: the 2.5D dolly looks more alive than a flat zoom.
    if (s.photo && move === "pull" && !newLine) move = "dolly";

    let transition: TransitionKind;
    if (i === 0) transition = "cut";
    else if (payoffStart) transition = "flash";
    else if (!newLine) transition = "zoom";
    else if (s.year) transition = "light";
    else if (s.purpose === "open_loop" || s.purpose === "loop_back" || s.purpose === "call_to_action") transition = "whip";
    else if (lastPan) transition = "blur";
    else transition = i % 3 === 0 ? "blur" : "cut";

    if (move === "panLeft" || move === "panRight") lastPan = move;
    else if (newLine) lastPan = null;
    const focusPull = (s.shot === "macro" || s.shot === "close") && newLine && i > 0;
    return { move, transition, focusPull };
  });
}

/** Does this line talk about a year (1000-2099, or the same in Nepali digits)? */
export function hasYear(text: string): boolean {
  return /(^|[^\d०-९])(1[0-9]{3}|20[0-9]{2}|[१][०-९]{3}|२०[०-९]{2})([^\d०-९]|$)/.test(text);
}

/**
 * Where the captions go so they never cover the subject (Shorts, 1080x1920):
 * subject at the bottom -> captions high; subject in the middle -> captions low (still above the
 * platform buttons); subject at the top or unknown -> the usual place.
 * `topBusy` = a big number or pop text is up there now: the captions stay low, so two texts are never on top of
 * each other (2026-12-23: "PROTECTS SWAYAMBHUNATH STUPA" was drawn over "1979").
 */
export function captionTop(zone: "top" | "middle" | "bottom" | undefined, wide: boolean, topBusy = false): string {
  if (topBusy && zone === "bottom") zone = undefined;
  if (wide) return zone === "bottom" ? "26%" : "72%";
  if (zone === "bottom") return "30%";
  if (zone === "middle") return "66%";
  return "60%";
}

/* ------------------------------------------------------------------------------------------
 * FACT CHECK (free, no AI): every number the narration says must be in the researched facts.
 * ---------------------------------------------------------------------------------------- */

const DEVA_DIGITS = "०१२३४५६७८९";
const WORD_NUMBERS: Record<string, number> = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
  twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
};

/** Words after a digit number that make it bigger ("50 million", "५ करोड", "४ हजार"). */
const DIGIT_SCALES: Record<string, number> = {
  hundred: 100, thousand: 1000, million: 1_000_000, billion: 1_000_000_000, lakh: 100_000, crore: 10_000_000,
  सय: 100, हजार: 1000, लाख: 100_000, करोड: 10_000_000, अर्ब: 1_000_000_000,
};
const SCALE = Object.keys(DIGIT_SCALES).join("|");
/** A scale word ends here, or carries a Nepali ending ("करोडको"). "करोडौं" (tens of millions) is not a scale of one number. */
const SCALE_END = "(?=$|[^\\p{L}\\p{M}]|भन्दा|वटा|ओटा|जना|को|मा|ले)";
const SCALED_NUMBER = new RegExp(`\\d[\\d,]*(?:\\.\\d+)?(?:[\\s-]*(?:${SCALE})${SCALE_END})+(?:\\s+\\d[\\d,]*(?:[\\s-]*(?:${SCALE})${SCALE_END})+)*`, "giu");

/**
 * "50 million", "५ करोड" and "पाँच करोड" are the same number, so all of them must become 50000000 before they are compared.
 * 2026-12-25: "५ करोड" was read as 10000000, so the right number was taken out of the Nepali script only.
 */
export function plainNumbers(text: string): string {
  const ascii = text.replace(/[०-९]/g, (d) => String(DEVA_DIGITS.indexOf(d)));
  return ascii.replace(SCALED_NUMBER, (match) => {
    let total = 0;
    let part = 0;
    for (const [token] of match.toLowerCase().matchAll(new RegExp(`\\d[\\d,]*(?:\\.\\d+)?|${SCALE}`, "gu"))) {
      if (token in DIGIT_SCALES) part *= DIGIT_SCALES[token]!;
      else (total += part), (part = Number(token.replace(/,/g, "")));
    }
    return ` ${Number((total + part).toPrecision(12))} `; // toPrecision: 1.1 * 1000000 is not exact in JavaScript
  });
}

/** The digit numbers in a text ("8,849 m", "१९६२", "4.5") as plain strings ("8849", "1962", "4.5"). */
export function numbersIn(text: string): string[] {
  const ascii = text.replace(/[०-९]/g, (d) => String(DEVA_DIGITS.indexOf(d)));
  return [...ascii.matchAll(/\d[\d,]*(?:\.\d+)?/g)].map((m) => m[0].replace(/,/g, "").replace(/\.0+$/, ""));
}

/**
 * English number words -> digits, for the check only ("three hundred" -> 300,
 * "nineteen sixty-two" -> 1962, "five thousand five hundred" -> 5500). Unknown words stay.
 */
export function spokenNumbers(text: string): string[] {
  const out: string[] = [];
  const words = text.toLowerCase().replace(/-/g, " ").split(/[^a-z]+/).filter(Boolean);
  let i = 0;
  while (i < words.length) {
    if (!(words[i]! in WORD_NUMBERS) && words[i] !== "hundred" && words[i] !== "thousand") {
      i++;
      continue;
    }
    const run: string[] = [];
    while (i < words.length && (words[i]! in WORD_NUMBERS || ["hundred", "thousand", "million", "and"].includes(words[i]!))) run.push(words[i++]!);
    while (run.at(-1) === "and") run.pop();
    if (run.length === 0) continue;
    // "nineteen sixty two" (a year said in two halves)
    const tens = (a: string, b?: string) => (WORD_NUMBERS[a] ?? 0) + (b && WORD_NUMBERS[b]! < 10 ? WORD_NUMBERS[b]! : 0);
    if (run.length >= 2 && WORD_NUMBERS[run[0]!]! >= 10 && WORD_NUMBERS[run[0]!]! < 100 && !run.includes("hundred") && !run.includes("thousand") && WORD_NUMBERS[run[1]!]! >= 10) {
      out.push(String(WORD_NUMBERS[run[0]!]! * 100 + tens(run[1]!, run[2])));
      continue;
    }
    // "one hundred ten point seven six" is 110.76 (it was read as 110 and 13).
    let decimals = "";
    if (words[i] === "point" && WORD_NUMBERS[words[i + 1] ?? ""]! <= 9) for (i++; WORD_NUMBERS[words[i] ?? ""]! <= 9; i++) decimals += WORD_NUMBERS[words[i]!];
    let total = 0;
    let part = 0;
    for (const w of run) {
      if (w === "and") continue;
      if (w === "hundred") part = (part || 1) * 100;
      else if (w === "thousand") (total += (part || 1) * 1000), (part = 0);
      else if (w === "million") (total += (part || 1) * 1_000_000), (part = 0);
      else part += WORD_NUMBERS[w]!;
    }
    out.push(decimals ? String(Number(`${total + part}.${decimals}`)) : String(total + part));
  }
  return out;
}

/**
 * Nepali number words (1-99 are all different words in Nepali, so they are listed one by one).
 * Spelling variants we see in AI scripts are listed too; ँ/ं and ई/इ are treated the same.
 */
const NE_UNITS: Record<string, number> = {};
[
  "एक", "दुई", "तीन", "चार", "पाँच", "छ", "सात", "आठ", "नौ", "दश|दस",
  "एघार", "बाह्र", "तेह्र", "चौध", "पन्ध्र", "सोह्र", "सत्र", "अठार", "उन्नाइस|उन्नीस", "बीस",
  "एक्काइस", "बाइस", "तेइस", "चौबीस", "पच्चीस", "छब्बीस", "सत्ताइस", "अठ्ठाइस|अट्ठाइस", "उनन्तीस", "तीस",
  "एकतीस", "बत्तीस", "तेत्तीस", "चौंतीस", "पैंतीस", "छत्तीस", "सैंतीस", "अठतीस|अड्तीस", "उनन्चालीस", "चालीस",
  "एकचालीस", "बयालीस", "त्रिचालीस", "चवालीस", "पैंतालीस", "छयालीस", "सतचालीस", "अठचालीस", "उनन्पचास|उनन्चास", "पचास",
  "एकाउन्न", "बाउन्न", "त्रिपन्न", "चवन्न", "पचपन्न", "छपन्न", "सन्ताउन्न", "अन्ठाउन्न", "उनन्साठी", "साठी|साठ",
  "एकसट्ठी", "बयसट्ठी|बैसट्ठी", "त्रिसट्ठी", "चौसट्ठी", "पैंसट्ठी", "छयसट्ठी", "सतसट्ठी", "अठसट्ठी", "उनन्सत्तरी", "सत्तरी|सत्तर",
  "एकहत्तर", "बहत्तर", "त्रिहत्तर", "चौहत्तर", "पचहत्तर", "छयहत्तर", "सतहत्तर", "अठहत्तर", "उनासी|उन्नासी", "असी|अस्सी",
  "एकासी|एक्कासी", "बयासी", "त्रियासी", "चौरासी", "पचासी", "छयासी", "सतासी", "अठासी", "उनान्नब्बे|उनानब्बे", "नब्बे",
  "एकानब्बे", "बयानब्बे", "त्रियानब्बे", "चौरानब्बे", "पन्चानब्बे|पञ्चानब्बे", "छयानब्बे", "सन्तानब्बे", "अन्ठानब्बे", "उनान्सय",
].forEach((words, i) => {
  for (const w of words.split("|")) NE_UNITS[neNorm(w)] = i + 1;
});
const NE_SCALES: Record<string, number> = { सय: 100, हजार: 1000, लाख: 100_000, करोड: 10_000_000 };
/**
 * Endings a number word can carry: "सयभन्दा" (more than a hundred), "बीसवटा", "पच्चीसमा".
 * Not "ौं": "सयौं" / "हजारौं" mean "hundreds / thousands of", not one number.
 */
const NE_ENDINGS = ["", "भन्दा", "वटा", "ओटा", "जना", "को", "मा", "ले"];

function neNorm(w: string): string {
  return w.normalize("NFC").replace(/ँ/g, "ं").replace(/ई/g, "इ");
}

/** The number a Nepali word stands for ("एक्कासी" -> 81, "सयभन्दा" -> 100 scale), or null. */
type NeWord = { unit?: number; scale?: number; ended: boolean };
function neWord(token: string): NeWord | null {
  const t = neNorm(token);
  for (const end of NE_ENDINGS) {
    if (end && !t.endsWith(end)) continue;
    const stem = end ? t.slice(0, -end.length) : t;
    if (stem in NE_UNITS) return { unit: NE_UNITS[stem], ended: end !== "" };
    if (stem in NE_SCALES) return { scale: NE_SCALES[stem], ended: end !== "" };
  }
  return null;
}

const isPoint = (token: string | undefined) => token === "दशमलव" || token === "पोइन्ट";

/**
 * The digits after "दशमलव": "सात छ" -> "76", "छयहत्तर" -> "76". A last "छ" can also be the word "is" ("... सात छ छ।"), so it
 * is a digit only when a unit or a bigger number word follows, or when it is the second digit.
 * 2026-12-26: "एक सय दस दशमलव सात छ छ मिलियन" (the fact was 110.76) passed the check, because only 110 was read.
 */
function neDecimals(tokens: string[], from: number): [digits: string, next: number] {
  let i = from;
  let digits = "";
  for (; i < tokens.length; i++) {
    const zero = neNorm(tokens[i]!) === "शून्य";
    const w = zero ? { unit: 0, ended: false } : neWord(tokens[i]!);
    if (!w || w.unit === undefined) break;
    const after = tokens[i + 1];
    if (tokens[i] === "छ" && digits.length >= 2 && !(after && (/^(मिलियन|बिलियन|अर्ब)/.test(after) || neWord(after)?.scale || unitOf(after)))) return [digits, i + 1];
    digits += String(w.unit);
    if (w.ended) return [digits, i + 1];
  }
  return [digits, i];
}

/**
 * Nepali number words -> digits, for the check only. The Nepali script writes every number as words
 * (the voice reads digits badly), so without this the Nepali video's numbers were never checked.
 * "एक सय एक्कासी" -> 181, "दुई हजार पच्चीस" -> 2025, "उन्नाइस सय बयसट्ठी" -> 1962, "एक सयभन्दा बढी" -> 100.
 */
export function nepaliSpokenNumbers(text: string): string[] {
  const out: string[] = [];
  const tokens = text.split(/[\s,.।!?;:"'()\-–—]+/u).filter(Boolean);
  let i = 0;
  while (i < tokens.length) {
    if (neNorm(tokens[i]!) === "शून्य" && isPoint(tokens[i + 1])) i++; // "शून्य दशमलव पाँच" = 0.5
    const run: NeWord[] = [];
    let w: NeWord | null;
    while (i < tokens.length && (w = neWord(tokens[i]!))) {
      run.push(w);
      i++;
      if (w.ended) break; // a word with an ending ("सयभन्दा") closes the number
    }
    const [decimals, next] = isPoint(tokens[i]) ? neDecimals(tokens, i + 1) : ["", i];
    i = next;
    if (!run.length && !decimals) {
      i++;
      continue;
    }
    let total = 0;
    let part = 0;
    for (const x of run) {
      if (x.unit !== undefined) part += x.unit;
      else if (x.scale === 100) part = (part || 1) * 100;
      else (total += (part || 1) * x.scale!), (part = 0);
    }
    out.push(decimals ? String(Number(`${total + part}.${decimals}`)) : String(total + part));
  }
  return out;
}

/**
 * Numbers the narration says that NO researched fact contains (a sign of an invented number).
 * Small counts ("one", "two brothers"...) are ignored: they are usually words, not statistics. Small MEASURES
 * ("eight meters") are checked and come back as "8 meters"; `measures: false` leaves them out.
 * `facts` = the research claims (English). `cards` = big texts on the animated cards.
 */
export function unsupportedNumbers(spoken: string[], facts: string[], cards: string[] = [], opts: { measures?: boolean } = {}): string[] {
  const known = new Set<string>();
  const all = (t: string) => [...numbersIn(t), ...spokenNumbers(t), ...nepaliSpokenNumbers(t)];
  // A fact keeps both readings: in "3 to 5 million" the 3 has no scale word of its own.
  for (const f of facts) for (const n of [...all(f), ...all(plainNumbers(f))]) known.add(n);
  const bad = new Set<string>();
  for (const text of [...spoken, ...cards]) {
    for (const n of all(plainNumbers(text))) {
      if (Number(n) <= 12) continue;
      // "8849" also matches "8,849" and "8849.86". Not "500" for "5000": that is another number.
      const ok = known.has(n) || [...known].some((k) => k.startsWith(n + ".") || n.startsWith(k + "."));
      if (!ok) bad.add(n);
    }
  }
  // Small numbers count only as a measure ("8 meters"): the fact must have the same number with the same unit.
  if (opts.measures !== false) {
    // A clock time in the facts ("UTC+5:45") also confirms "5 hours and 45 minutes".
    const real = new Set(facts.flatMap((f) => [...smallMeasures(f), ...[...plainNumbers(f).matchAll(/\b(\d{1,2}):\d\d\b/g)].map((m) => `${Number(m[1])} hours`)]));
    for (const m of [...spoken, ...cards].flatMap(smallMeasures)) if (!real.has(m)) bad.add(m);
  }
  return [...bad];
}

/** Units that make a small number a claim. The key is how the number fix and the log name it. */
const UNITS: [name: string, en: RegExp, ne: string[]][] = [
  ["kilometers", /^(km|kilomet(er|re)s?)$/, ["किलोमिटर", "किमी", "कि.मी"]],
  ["centimeters", /^(cm|centimet(er|re)s?)$/, ["सेन्टिमिटर", "सेमी"]],
  ["meters", /^(m|met(er|re)s?)$/, ["मिटर"]],
  ["feet", /^(ft|feet|foot)$/, ["फिट", "फुट"]],
  ["miles", /^miles?$/, ["माइल"]],
  ["kilograms", /^(kg|kgs|kilos?|kilograms?)$/, ["किलोग्राम", "केजी", "किलो"]],
  ["tons", /^(tons?|tonnes?)$/, ["टन"]],
  ["years", /^(years?|yrs?)$/, ["वर्ष", "बर्ष", "साल"]],
  ["months", /^months?$/, ["महिना"]],
  ["weeks", /^weeks?$/, ["हप्ता"]],
  ["days", /^days?$/, ["दिन"]],
  ["hours", /^(hours?|hrs?)$/, ["घण्टा", "घन्टा"]],
  ["minutes", /^(minutes?|mins?)$/, ["मिनेट"]],
  ["seconds", /^(seconds|secs?)$/, ["सेकेन्ड", "सेकेण्ड"]],
  ["percent", /^(%|percent)$/, ["प्रतिशत"]],
  ["degrees", /^(°c?|degrees?)$/, ["डिग्री"]],
];
const unitOf = (token: string | undefined): string | undefined => token && UNITS.find(([, en, ne]) => en.test(token) || ne.some((w) => token.startsWith(w)))?.[0];

/**
 * The small numbers (over 1, up to 12) that measure something: "eight meters", "५ घण्टा" -> "8 meters", "5 hours".
 * "Two brothers" or "three times" are words, not claims, and stay out. Before 2026-12-25 none of them was checked.
 */
export function smallMeasures(text: string): string[] {
  // A sentence end is a token too, so "... छ। वर्ष ..." ("is. Year") is not "6 years".
  const tokens = plainNumbers(text).toLowerCase().match(/\d[\d,]*(?:\.\d+)?|%|°c?|[\p{L}\p{M}]+|[.!?।,;:]|[-–—]/gu) ?? [];
  const valueOf = (t: string | undefined): number | null => {
    if (!t) return null;
    if (/^\d/.test(t)) return Number(t.replace(/,/g, ""));
    if (t in WORD_NUMBERS) return WORD_NUMBERS[t]!;
    const ne = neWord(t);
    return ne && !ne.ended ? (ne.unit ?? ne.scale ?? null) : null;
  };
  const isScale = (t: string | undefined) => Boolean(t && (t in DIGIT_SCALES || t in NE_SCALES));
  const out: string[] = [];
  tokens.forEach((t, i) => {
    const n = valueOf(t);
    if (n === null || n <= 1 || n > 12 || isScale(t)) return;
    // "Seven point five kilometers", "सात दशमलव पाँच किलोमिटर": a digit after the point is not a number of its own.
    let d = i - 1;
    while (d >= 0 && valueOf(tokens[d]) !== null) d--;
    if (tokens[d] === "point" || isPoint(tokens[d])) return;
    // "Twenty-five years", "a hundred and five years": this is the end of a bigger number.
    const before = tokens[i - 1] === "and" || tokens[i - 1] === "-" ? tokens[i - 2] : tokens[i - 1];
    if (isScale(before) || (tokens[i - 1] !== "and" && /^(twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)$/.test(before ?? ""))) return;
    let unit = unitOf(tokens[i + 1] === "-" ? tokens[i + 2] : tokens[i + 1]);
    // "3 to 5 years", "3-5 years", "तीन देखि पाँच वर्ष": both ends are years.
    if (!unit && /^([-–—]|to|or|and|देखि|वा)$/.test(tokens[i + 1] ?? "") && valueOf(tokens[i + 2]) !== null) unit = unitOf(tokens[i + 3]);
    if (unit) out.push(`${n} ${unit}`);
  });
  return [...new Set(out)];
}

/* ------------------------------------------------------------------------------------------
 * NO REPEATS: a shot with no picture is not filled with a copy of another shot's picture;
 * the shot before it simply stays on screen longer (one continuous shot, not a repeat).
 * ---------------------------------------------------------------------------------------- */

export function mergeEmptyShots<T extends { startMs: number; endMs: number }, M>(shots: T[], media: (M | null)[]): { shots: T[]; media: (M | null)[] } {
  const outShots: T[] = [];
  const outMedia: (M | null)[] = [];
  shots.forEach((s, i) => {
    const m = media[i] ?? null;
    if (m === null && outShots.length > 0) {
      outShots[outShots.length - 1] = { ...outShots[outShots.length - 1]!, endMs: s.endMs };
      return;
    }
    outShots.push({ ...s });
    outMedia.push(m);
  });
  // The first shots had no picture: the first real picture starts at 0 instead.
  const firstReal = outMedia.findIndex((m) => m !== null);
  if (firstReal > 0) {
    const start = outShots[0]!.startMs;
    outShots.splice(0, firstReal);
    outMedia.splice(0, firstReal);
    outShots[0] = { ...outShots[0]!, startMs: start };
  }
  return { shots: outShots, media: outMedia };
}

/* ------------------------------------------------------------------------------------------
 * FINAL QUALITY CHECK (the 12 questions of the master prompt), before the video is saved.
 * ---------------------------------------------------------------------------------------- */

export type QcItem = { key: string; label: string; ok: boolean; note: string };
export type QcReport = { score: number; total: number; items: QcItem[]; checkedAt: string };

export type QcInput = {
  language: "ne" | "en";
  hookLines: string[];
  /** One entry per shot after merging: an id of the picture (site:id or file), null = no picture. */
  shots: { id: string | null; checked: boolean; lowRes: boolean; durationMs: number; transition?: TransitionKind }[];
  /** ON SUBJECT only: how many shots the photo sites themselves name as the subject, and whether frame 1 is one of them. */
  subject?: { name: string; shown: number; first: boolean };
  spokenLines: string[];
  captionWords: string[];
  facts: string[];
  cards: string[];
  lastPurpose: string | null;
  musicVolume: number;
  logoScale: number;
  /** Devanagari share of the Nepali narration (0-1); ignored for English. */
  devanagari?: number;
  /**
   * CONTENT RULES V3 only (left out = not checked, so older reports keep their 12 checks):
   * the spoken hook has a number or comparison, and frame 1 shows the hero shot of the subject.
   */
  v3?: {
    hookStrong: boolean;
    hookText: string;
    heroFirst: boolean;
    /**
     * The video's title (2026-12-06 script review). Given = 3-4 more checks: no worn-out middle line,
     * an ending that does not repeat the title, at most 3 numbers, and (English) no hard science words.
     */
    title?: string;
  };
};

export function qualityCheck(q: QcInput): QcReport {
  const items: QcItem[] = [];
  const add = (key: string, label: string, ok: boolean, note: string) => items.push({ key, label, ok, note });
  const hookWords = q.hookLines.join(" ").split(/\s+/).filter(Boolean).length;
  add("hook", "Opening hook is short and has a picture", hookWords > 0 && hookWords <= 8 && Boolean(q.shots[0]?.id), `${hookWords} words${q.shots[0]?.id ? "" : ", no first picture"}`);
  const checked = q.shots.filter((s) => s.checked).length;
  add("relevance", "Every picture was checked against the narration", q.shots.length > 0 && checked / q.shots.length >= 0.8, `${checked}/${q.shots.length} pictures passed the AI picture check`);
  // 2026-12-25: "18/18 all good" for a tahr video without a tahr. The AI picture check alone is not proof.
  if (q.subject) {
    const { name, shown, first } = q.subject;
    add("subject", "The pictures show the video's subject", first && shown >= Math.ceil(q.shots.length / 2), `${shown}/${q.shots.length} pictures are named "${name}"${first ? "" : ", frame 1 is not"}`);
  }
  const ids = q.shots.map((s) => s.id).filter(Boolean) as string[];
  const repeats = ids.length - new Set(ids).size;
  add("repeats", "No picture is repeated", repeats === 0, repeats ? `${repeats} repeated` : "all different");
  const empty = q.shots.filter((s) => !s.id).length;
  const lowRes = q.shots.filter((s) => s.lowRes).length;
  const long = q.shots.filter((s) => s.durationMs > 7000).length;
  add("weak", "No empty, blurry or stuck scenes", empty === 0 && lowRes === 0 && long === 0, [empty && `${empty} without a picture`, lowRes && `${lowRes} low resolution`, long && `${long} longer than 7 s`].filter(Boolean).join(", ") || "all good");
  const odd = q.captionWords.filter((w) => /�|[\u0000-\u0008]/.test(w)).length;
  add("spelling", "Subtitles have no broken characters", odd === 0, odd ? `${odd} broken words` : "clean");
  if (q.language === "ne") add("nepali", "Nepali text is in Devanagari", (q.devanagari ?? 0) >= 0.6, `${Math.round((q.devanagari ?? 0) * 100)}% Devanagari`);
  else add("nepali", "Nepali text is in Devanagari", true, "English video");
  add("readable", "Subtitles readable on a phone", true, "1-3 big words at a time, inside the safe area (by design)");
  const tr = q.shots.slice(1).map((s) => s.transition ?? "cut");
  const loud = tr.filter((t) => t === "whip" || t === "flash").length;
  add("transitions", "Transitions follow the story (not random)", tr.length === 0 || loud / tr.length <= 0.35, `${loud} whip/flash of ${tr.length} cuts`);
  add("music", "Music stays under the voice", q.musicVolume <= 0.3, `music ${Math.round(q.musicVolume * 100)}%, ducked under the voice`);
  const unsupported = unsupportedNumbers(q.spokenLines, q.facts, q.cards);
  add("claims", "Every number is in the researched facts", unsupported.length === 0, unsupported.length ? `not in the facts: ${unsupported.join(", ")}` : "all numbers found in the sources");
  add("logo", "Logo is small", q.logoScale <= 0.75, `badge at ${Math.round(q.logoScale * 100)}% size`);
  const lastText = q.spokenLines.at(-1) ?? "";
  add("ending", "Ending loops back or asks a question", q.lastPurpose === "loop_back" || q.lastPurpose === "call_to_action" || /[?？]/.test(lastText), q.lastPurpose ?? "no purpose");
  if (q.v3) {
    add("hookNumber", "Hook says the big number or comparison at once", q.v3.hookStrong, `"${q.v3.hookText.slice(0, 60)}"`);
    add("heroFirst", "Frame 1 shows the strongest picture of the subject", q.v3.heroFirst, q.v3.heroFirst ? "hero shot" : "no hero shot found, scene 1's picture used");
    if (q.v3.title !== undefined) {
      const worn = bannedPhrasesIn(q.spokenLines);
      add("freshLines", "No worn-out line (\"strangest part\")", worn.length === 0, worn.length ? worn.join(", ") : "fresh");
      const repeats = endingRepeatsTitle(lastText, q.v3.title);
      add("endingNotTitle", "The last line does not repeat the title", !repeats, repeats ? `"${lastText.slice(0, 60)}"` : "new detail or question");
      const numbers = countNumbers(q.spokenLines);
      add("numbers", `At most ${MAX_SHORT_NUMBERS} numbers in the narration`, numbers <= MAX_SHORT_NUMBERS, `${numbers} number${numbers === 1 ? "" : "s"}`);
      if (q.language === "en") {
        const hard = hardWordsIn(q.spokenLines);
        add("plainWords", "Plain words (no hard science terms)", hard.length === 0, hard.length ? hard.join(", ") : "plain");
      }
    }
  }
  const score = items.filter((i) => i.ok).length;
  return { score, total: items.length, items, checkedAt: new Date().toISOString() };
}

/** One line for the logs: "QC 11/12 · weak: 1 without a picture". */
export function qcSummary(r: QcReport): string {
  const bad = r.items.filter((i) => !i.ok).map((i) => `${i.key}: ${i.note}`);
  return `QC ${r.score}/${r.total}${bad.length ? ` · ${bad.join(" · ")}` : " · all good"}`;
}
