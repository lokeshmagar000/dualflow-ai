/**
 * FULL VIDEO V2 step 4 (CHAPTER_PLAN=off = not used): numbers the narration says that are NOT in the
 * researched facts are fixed BEFORE the voice is made (before, the QC only reported them).
 *
 *   1. find the lines with such a number (the same check the QC report uses),
 *   2. ask the AI once to rewrite only those lines (`fixNumbers`),
 *   3. keep a rewritten line only when it passes the check and brings in no other number (`swappedNumbers`); otherwise the old line stays (and the QC still reports it),
 *   4. number cards whose big number is not in the facts are dropped (a card on screen must be true).
 */
import { compareValue, nepaliDigits, pickTitle, surpriseNumbers, type Language } from "@dualflow/shared";
import { fixNumbers, namesSource, namesTopic, newestCount, ON_SCREEN_LINE, ON_SUBJECT_FIT, titleFit, type CostLine, type LineToFix, type NumberFix, type Research, type Script, type ShortPack } from "@dualflow/ai";
import { numbersIn, unsupportedNumbers } from "@dualflow/video";
import { isWorldCount, numbersOf, outdatedNumbers, pageText, sentencesOf } from "../topic-numbers";
import { numberPhrase, saysStoryNumber, trueDescription, type StoryNumber } from "./story-number";

type Scene = Script["scenes"][number];

/** The lines that say a number the facts do not have, with their pieces (a line with no pieces = one piece). */
export function linesWithWrongNumbers(scenes: Scene[], facts: string[]): LineToFix[] {
  const out: LineToFix[] = [];
  for (const s of scenes) {
    const numbers = unsupportedNumbers([s.text], facts);
    if (numbers.length) out.push({ order: s.order, parts: s.parts.length ? s.parts.map((p) => p.text) : [s.text], numbers });
  }
  return out;
}

/**
 * "धेरै मिटरको लार्के ला पास" ("the pass of many metres"): the number is gone but its unit stayed (Manaslu, 2026-12-27).
 * The words go too: "लार्के ला पास".
 */
export function withoutEmptyMeasure(text: string): string {
  return text.replace(/धेरै\s+(मिटर|किलोमिटर|फिट|किलो)(को|का|की)\s+/g, "").replace(/\b(of|at) many (metres|meters|kilometres|kilometers|feet)\b\s*/gi, "").trim();
}

/** "तिनको औसत वजन धेरै किलोग्राम हुन्छ" ("they weigh many kilograms", 2026-12-28) says nothing: such a rewrite is not used. */
const EMPTY_MEASURE = /धेरै\s+(मिटर|किलोमिटर|फिट|किलो|किलोग्राम|टन|डिग्री)(?![\p{L}\p{M}])|\bmany (metres|meters|feet|kilograms|kilos|kg|pounds|tonnes|tons|degrees)\b/iu;

/** "30 times" for a record of 32 is the same thing told a little wrong; 527 for 2,860 is another thing. */
const SAME_THING = 0.1;
const isYear = (n: string) => /^(1[5-9]|20)\d\d$/.test(n);

/**
 * ONE RULE FOR EVERY FIX (2026-12-28): the numbers a rewrite brought in, although nothing shows that they measure the same thing.
 * "Is it in the facts?" is not enough. The AI took the runway's 527 m as the airport's height (Lukla, 26 Dec), and 2009, the year of
 * a tiger count, as the year of a national park (28 Dec). The first fix only stopped the story's main number; 2009 was another one
 * of the allowed numbers. So a fix may take a number out, or correct it a little (never a year). `may` = the number we asked for.
 */
export function swappedNumbers(before: string, after: string, may = ""): string[] {
  const old = unsupportedNumbers([before], []);
  const value = (n: string) => Number(n.split(" ")[0]);
  const unit = (n: string) => n.split(" ").slice(1).join(" ");
  const corrects = (n: string) => !isYear(n) && old.some((o) => !isYear(o) && unit(o) === unit(n) && Math.abs(value(n) - value(o)) <= SAME_THING * value(o));
  return unsupportedNumbers([after], [before]).filter((n) => n !== may && !corrects(n));
}

/**
 * Put the rewritten lines in. A line is replaced only when its new text has no wrong and no swapped number; else its version
 * without numbers is used. Its pieces keep their pictures (visualQuery, mustShow), only the words change.
 */
export function applyNumberFixes(scenes: Scene[], fixes: NumberFix[], facts: string[], story?: StoryNumber | null): { scenes: Scene[]; fixed: number[]; kept: number[] } {
  const byOrder = new Map(fixes.map((f) => [f.order, f]));
  const fixed: number[] = [];
  const kept: number[] = [];
  const out = scenes.map((s) => {
    const fix = byOrder.get(s.order);
    if (!fix) return s;
    const lead = s.order === 1 ? story?.lead : undefined;
    for (const version of [fix.parts, fix.plain ?? []]) {
      const parts = version.map(withoutEmptyMeasure);
      const text = parts.join(" ").replace(/\s+/g, " ").trim();
      if (!text || EMPTY_MEASURE.test(text) || unsupportedNumbers([text], story && s.order === 1 ? story.headline : facts).length || (story && s.order === 1 && !saysStoryNumber(text, story))) continue;
      const swapped = swappedNumbers(s.text, text, lead);
      // Large numbers carry no unit here, so "55 days" -> "57 days" would look like a small correction. Outside the hook the story's
      // own number therefore stays out completely, as since the Lukla case.
      if (story?.lead && s.order !== 1 && !swapped.length && saysStoryNumber(text, story) && !saysStoryNumber(s.text, story)) swapped.push(story.lead);
      if (swapped.length) {
        console.log(`[numbers] scene ${s.order}: the fix put ${swapped.join(", ")} in the place of another number, not used ("${text}")`);
        continue;
      }
      fixed.push(s.order);
      return { ...s, text, parts: s.parts.length === parts.length ? s.parts.map((p, i) => ({ ...p, text: parts[i] ?? p.text })) : s.parts };
    }
    kept.push(s.order);
    return s;
  });
  return { scenes: out, fixed, kept };
}

/** Number cards must show a number from the facts: the others are dropped. */
export function trueCards<T extends { big: string }>(cards: T[], facts: string[]): T[] {
  return cards.filter((c) => unsupportedNumbers([], facts, [c.big]).length === 0);
}

/** May this value stand on a graphic? Numbers up to 12 are words to unsupportedNumbers, but on a graphic they are claims. */
export function trueOnScreen(value: string, allowed: string[]): boolean {
  const n = compareValue(value);
  return n !== null && unsupportedNumbers([], allowed, [value]).length === 0 && (n > 12 || allowed.some((a) => numbersIn(a).includes(String(n))));
}

/** Fewer checked facts than this = true sentences from the pages are added. */
const MIN_CHECKED_FACTS = 3;

/** Another old culture: "the Roman calendar had a 10-month year" was told as a fact about Nepal's calendar (2026-12-28). */
const ELSEWHERE = /\b(roman|rome|latin|etruscan|greek|greece|french|france|english|england|german|germany|babylonian|egyptian|egypt|european|gregorian|julian)\b/i;
const fromElsewhere = (claim: string, topicTitle: string) => /nepal/i.test(topicTitle) && !/nepal/i.test(claim) && ELSEWHERE.test(claim) && !ELSEWHERE.test(topicTitle);

/** Real sentences to use as facts, best first: the newest count, then numbers about the subject, then what it is. */
function pageFacts(pack: ShortPack, topicTitle: string): Research["facts"] {
  const newest = newestCount(pack, topicTitle);
  // Only pages ABOUT the subject: "It lives at 3,000-4,500 m" on the page "Snow leopard" is not about the tahr (2026-12-25).
  const wiki = pack.pages.filter((p) => p.ref.startsWith("W") && titleFit(p.title.replace(/ - Wikipedia$/, ""), topicTitle) >= ON_SUBJECT_FIT);
  const lines = wiki.flatMap((p) => sentencesOf(p.text).map((claim) => ({ claim, sourceUrl: p.url }))).filter((f) => f.claim.length >= 25 && f.claim.length <= 300);
  const old = (text: string) => outdatedNumbers(numbersOf(text), pack, topicTitle).length > 0;
  const good = lines.filter((f) => !old(f.claim) && !isWorldCount(f.claim, topicTitle) && !fromElsewhere(f.claim, topicTitle));
  const about = good.filter((f) => /\d/.test(f.claim) && namesTopic(f.claim, topicTitle));
  return [
    ...(newest ? [{ claim: `${newest.headline} (${newest.date.slice(0, 4)})`, sourceUrl: newest.url }] : []),
    ...about.filter((f) => /nepal/i.test(f.claim)),
    ...about.filter((f) => !/nepal/i.test(f.claim)),
    ...good.slice(0, 2),
  ];
}

/**
 * SHORT FACTS (SHORT_FACTS=off = not used): keep only the facts whose numbers are written in the free pages the short
 * was planned with, and no old count when the news has a newer one. `avoid` = the numbers from the topic, the plan and
 * the removed facts that the script must not say.
 *
 * 2026-12-24: when few facts were left, everything used to be kept unchecked, and "500 wild elephants" got through.
 * Now true sentences from the pages fill the gap (no AI request). `checked` is false only when not one fact is left.
 */
export function checkShortFacts<R extends Pick<Research, "facts" | "summary" | "visualPlan">>(
  research: R,
  pack: ShortPack,
  topicTitle: string,
): { research: R; avoid: string[]; checked: boolean } {
  const pages = pack.pages.flatMap((p) => [p.title, pageText(p)]);
  const oldIn = (text: string) => outdatedNumbers(numbersOf(text), pack, topicTitle);
  // The AI gets the start of an article and its best sentences; a true fact can stand in the rest (2026-12-29). There, ONE
  // sentence must have all numbers of the claim: somewhere in a long article there is nearly every number.
  // Not when the news has a newer count: the long article may still have the old one.
  const rest = newestCount(pack, topicTitle) ? [] : pack.pages.flatMap((p) => (p.full ? sentencesOf(p.full) : []));
  const notInPages = (text: string) => {
    const missing = unsupportedNumbers([text], pages);
    return missing.length && rest.some((s) => !unsupportedNumbers([text], [s]).length) ? [] : missing;
  };
  const wrongIn = (text: string) => [...notInPages(text), ...(numbersOf(text).includes(newestCount(pack, topicTitle)?.number ?? "") ? [] : oldIn(text))];
  // A true number about the whole world would be told as Nepal's number, so a Nepal story does not get it.
  const world = research.facts.filter((f) => isWorldCount(f.claim, topicTitle));
  for (const f of world) console.log(`[facts] Removed (a count of the whole world, the story is about Nepal): ${f.claim}`);
  const kept = research.facts.filter((f) => !world.includes(f) && wrongIn(f.claim).length === 0);
  const dropped = research.facts.filter((f) => !kept.includes(f) && !world.includes(f));
  for (const f of dropped) console.log(`[facts] Removed (its number is in none of the pages, or it is an old count): ${f.claim}`);
  for (const f of pageFacts(pack, topicTitle)) {
    if (kept.length >= MIN_CHECKED_FACTS && kept.some((k) => /\d/.test(k.claim))) break;
    if (kept.some((k) => k.claim === f.claim)) continue;
    kept.push(f);
    console.log(`[facts] Added from a real page: ${f.claim}`);
  }
  // The newest count first: it becomes the number of the story (story-number.ts).
  const newest = newestCount(pack, topicTitle)?.number;
  if (newest) kept.sort((a, b) => Number(numbersOf(b.claim).includes(newest)) - Number(numbersOf(a.claim).includes(newest)));
  const said = [topicTitle, research.summary, ...research.visualPlan.map((s) => s.idea), ...dropped.map((f) => f.claim)];
  // The topic's own number must be in the FACTS: a page can have "200" about something else (2026-12-23, tigers).
  const notInFacts = unsupportedNumbers([topicTitle], kept.map((f) => f.claim));
  const worldNumbers = unsupportedNumbers(world.map((f) => f.claim), kept.map((f) => f.claim));
  const avoid = [...new Set([...said.flatMap(wrongIn), ...notInFacts, ...worldNumbers])];
  if (avoid.length) console.log(`[facts] Numbers the script must not say: ${avoid.join(", ")}`);
  const sentences = research.summary.split(/(?<=[.!?])\s+/);
  const summary = sentences.filter((s) => wrongIn(s).length === 0 && !isWorldCount(s, topicTitle)).join(" ") || kept.map((f) => f.claim).join(" ");
  return { research: { ...research, facts: kept, summary }, avoid, checked: kept.length > 0 };
}

/** The on-screen texts of a short that can repeat a wrong number. */
type OnScreen = Pick<Script, "title" | "description" | "thumbnailHeadline" | "hookLines">;

/** These texts as lines to fix (the hook lines are the pieces of one line). */
function onScreenLines(s: OnScreen): { order: number; parts: string[] }[] {
  return [[s.title], [s.thumbnailHeadline], s.hookLines, [s.description]]
    .map((parts, i) => ({ order: ON_SCREEN_LINE + i, parts }))
    .filter((l) => l.parts.some((p) => p?.trim()));
}

/**
 * TITLE = THUMBNAIL = VOICE (2026-12-24, no AI request): the big number of the title and the thumbnail must be said in
 * the video. A title with another number is swapped for one of the writer's other titles; a thumbnail with another
 * number shows the title's number. Nothing better found = the text stays and the log says so.
 */
export function agreeNumbers(script: Pick<Script, "scenes" | "title" | "thumbnailHeadline"> & Partial<Pick<Script, "titleOptions" | "topicChip">>, language: Language, story?: StoryNumber | null): void {
  const spoken = script.scenes.map((s) => s.text);
  // STORY NUMBER: the title may only have the number both languages share, also when the voice says another one.
  const unsaid = (text: string) => [...new Set([...unsupportedNumbers([text], spoken), ...(story ? unsupportedNumbers([text], story.headline) : [])])];
  if (story && !saysStoryNumber(script.title, story)) {
    const shared = (script.titleOptions ?? []).filter((t) => t.trim() && !unsaid(t).length && saysStoryNumber(t, story));
    if (shared.length) {
      const better = pickTitle(shared);
      console.log(`[numbers] ${language}: title "${script.title}" does not have the story's number ${story.lead}, using "${better}"`);
      script.title = better;
    }
  }
  if (unsaid(script.title).length) {
    const said = (script.titleOptions ?? []).filter((t) => t.trim() && !unsaid(t).length);
    if (said.length) {
      const better = pickTitle(said);
      console.log(`[numbers] ${language}: title "${script.title}" has a number the video does not say, using "${better}"`);
      script.title = better;
    } else console.warn(`[numbers] ${language}: the title's number (${unsaid(script.title).join(", ")}) is not said in the video`);
  }
  if (unsaid(script.thumbnailHeadline).length && !unsaid(script.title).length) {
    const number = surpriseNumbers(script.title).length ? numberPhrase(script.title) : "";
    const text = number ? `${language === "ne" ? nepaliDigits(number) : number} ${script.topicChip ?? ""}`.trim() : script.title.split(/\s+/).slice(0, 5).join(" ");
    console.log(`[numbers] ${language}: thumbnail "${script.thumbnailHeadline}" has a number the video does not say, using "${text}"`);
    script.thumbnailHeadline = text;
  }
}

/**
 * Steps 1-4 for one script. Changes `script` in place; returns the AI costs (none when nothing is wrong).
 * `noSources` (FULL VIDEO SCRIPT) = also rewrite lines that say where a fact was read ("Wikipedia says"), in the same request.
 * `onScreen` (SHORT FACTS) = also fix the title, headline, hook lines and description, in the same single request.
 */
export async function fixScriptNumbers(script: Pick<Script, "scenes" | "cards">, language: Language, facts: string[], onScreen?: OnScreen, story?: StoryNumber | null, opts: { noSources?: boolean } = {}): Promise<CostLine[]> {
  const before = script.cards.length;
  // STORY NUMBER: a number can be in the facts and still not be the one the other language says.
  const allowed = story ? story.allowed : facts;
  script.cards = trueCards(script.cards, allowed);
  if (script.cards.length < before) console.log(`[numbers] ${language}: dropped ${before - script.cards.length} card(s) with a number not in the facts`);
  // The opening texts of both languages may only say the same few numbers (story.headline).
  const allowedIn = (order: number) => (story && (order === 1 || (order >= ON_SCREEN_LINE && order < ON_SCREEN_LINE + 3)) ? story.headline : allowed);
  const hook = script.scenes.find((s) => s.order === 1);
  const wrong = [...(hook ? linesWithWrongNumbers([hook], allowedIn(1)) : []), ...linesWithWrongNumbers(script.scenes.filter((s) => s.order !== 1), allowed)];
  if (story && hook && !saysStoryNumber(hook.text, story)) {
    const line = wrong.find((l) => l.order === 1);
    if (line) line.say = story.lead;
    else wrong.unshift({ order: 1, parts: hook.parts.length ? hook.parts.map((p) => p.text) : [hook.text], numbers: [], say: story.lead });
  }
  for (const line of onScreen ? onScreenLines(onScreen) : []) {
    const numbers = unsupportedNumbers(line.parts, allowedIn(line.order));
    if (numbers.length) wrong.push({ ...line, numbers });
  }
  const sourceLines = opts.noSources ? script.scenes.filter((s) => namesSource(s.text)) : [];
  for (const s of sourceLines) {
    const line = wrong.find((l) => l.order === s.order);
    if (line) line.source = true;
    else wrong.push({ order: s.order, parts: s.parts.length ? s.parts.map((p) => p.text) : [s.text], numbers: [], source: true });
  }
  if (sourceLines.length) console.log(`[script] ${language}: ${sourceLines.length} line(s) name a source in the voice (scene ${sourceLines.map((s) => s.order).join(", ")})`);
  if (wrong.length === 0) {
    console.log(`[numbers] ${language}: every number is in the facts`);
    return [];
  }
  const answer = await fixNumbers(language, story ? story.facts : facts, wrong).catch((err: Error) => {
    // The fix is a bonus: if the AI is down, the video is still made and the QC report shows the numbers.
    console.warn(`[numbers] ${language}: could not fix (${err.message?.slice(0, 160)})`);
    return { lines: [], costs: [] as CostLine[] };
  });
  const result = applyNumberFixes(script.scenes, answer.lines, allowed, story);
  script.scenes = result.scenes;
  const stillNamed = opts.noSources ? script.scenes.filter((s) => namesSource(s.text)).map((s) => s.order) : [];
  if (stillNamed.length) console.warn(`[script] ${language}: scene ${stillNamed.join(", ")} still names a source`);
  for (const line of onScreen ? answer.lines.filter((l) => l.order >= ON_SCREEN_LINE) : []) {
    // The title, headline and hook lines are about the story's number; the description tells the other facts too.
    const lead = line.order < ON_SCREEN_LINE + 3 ? story?.lead : undefined;
    const before = wrong.find((w) => w.order === line.order)?.parts.join(" ") ?? "";
    const good = [line.parts, line.plain ?? []].find((p) => p.length && !unsupportedNumbers(p, allowedIn(line.order)).length && !swappedNumbers(before, p.join(" "), lead).length);
    if (!good) continue; // still wrong: the old text stays and is reported below
    const [first = ""] = good;
    if (line.order === ON_SCREEN_LINE) onScreen!.title = first;
    else if (line.order === ON_SCREEN_LINE + 1) onScreen!.thumbnailHeadline = first;
    else if (line.order === ON_SCREEN_LINE + 2) onScreen!.hookLines = good;
    else if (line.order === ON_SCREEN_LINE + 3) onScreen!.description = first;
    else continue;
    result.fixed.push(line.order);
  }
  console.log(
    `[numbers] ${language}: ${wrong.length} line(s) had a wrong or missing number${sourceLines.length ? " or named a source" : ""}; fixed ${result.fixed.length}` +
      (result.kept.length || wrong.length > result.fixed.length ? `, still wrong: scene ${wrong.map((w) => w.order).filter((o) => !result.fixed.includes(o)).join(", ")}` : ""),
  );
  return answer.costs;
}

/**
 * The posted description of a full video or a person short: a sentence with a number the facts do not have is left out
 * (free, no AI request). Until 2026-12-29 nothing checked it there; normal shorts do this in keepStoryNumber.
 */
export function fixDescription(script: Pick<Script, "title" | "description">, language: Language, facts: string[]): void {
  const better = trueDescription(script.description, script.title, facts);
  if (better === script.description) return;
  console.log(`[numbers] ${language}: the description had a number the facts do not have, now "${better.replace(/\n/g, " / ")}"`);
  script.description = better;
}
