/**
 * READS NUMBERS IN A SENTENCE, as digits and as English or Nepali words ("एक सय एक्कासी" = 181), and finds the numbers that
 * no fact has. Used by the video's quality report, the number fix, and the check of the pasted scripts.
 * (Moved here from packages/video/src/cinema.ts on 2026-12-29, not changed.)
 */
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
