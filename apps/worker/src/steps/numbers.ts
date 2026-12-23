/**
 * FULL VIDEO V2 step 4 (CHAPTER_PLAN=off = not used): numbers the narration says that are NOT in the
 * researched facts are fixed BEFORE the voice is made (before, the QC only reported them).
 *
 *   1. find the lines with such a number (the same check the QC report uses),
 *   2. ask the AI once to rewrite only those lines (`fixNumbers`),
 *   3. keep a rewritten line only when it passes the check; otherwise the old line stays (and the QC still reports it),
 *   4. number cards whose big number is not in the facts are dropped (a card on screen must be true).
 */
import type { Language } from "@dualflow/shared";
import { fixNumbers, ON_SCREEN_LINE, type CostLine, type LineToFix, type Research, type Script, type ShortPack } from "@dualflow/ai";
import { unsupportedNumbers } from "@dualflow/video";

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
 * Put the rewritten lines in. A line is replaced only when its new text has no wrong number;
 * its pieces keep their pictures (visualQuery, mustShow), only the words change.
 */
export function applyNumberFixes(scenes: Scene[], fixes: { order: number; parts: string[] }[], facts: string[]): { scenes: Scene[]; fixed: number[]; kept: number[] } {
  const byOrder = new Map(fixes.map((f) => [f.order, f.parts]));
  const fixed: number[] = [];
  const kept: number[] = [];
  const out = scenes.map((s) => {
    const parts = byOrder.get(s.order);
    if (!parts) return s;
    const text = parts.join(" ").replace(/\s+/g, " ").trim();
    if (!text || unsupportedNumbers([text], facts).length) {
      kept.push(s.order);
      return s;
    }
    fixed.push(s.order);
    return { ...s, text, parts: s.parts.length === parts.length ? s.parts.map((p, i) => ({ ...p, text: parts[i] ?? p.text })) : s.parts };
  });
  return { scenes: out, fixed, kept };
}

/** Number cards must show a number from the facts: the others are dropped. */
export function trueCards<T extends { big: string }>(cards: T[], facts: string[]): T[] {
  return cards.filter((c) => unsupportedNumbers([], facts, [c.big]).length === 0);
}

/** Fewer checked facts than this = the pages are too thin to judge by, so nothing is removed. */
const MIN_CHECKED_FACTS = 3;

/**
 * SHORT FACTS (SHORT_FACTS=off = not used): keep only the facts whose numbers are written in the free pages the short
 * was planned with. `avoid` = the numbers from the topic, the plan and the removed facts that no page has: the script
 * is told not to say them. When too little would be left, everything is kept and `checked` is false.
 */
export function checkShortFacts<R extends Pick<Research, "facts" | "summary" | "visualPlan">>(
  research: R,
  pack: ShortPack,
  topicTitle: string,
): { research: R; avoid: string[]; checked: boolean } {
  const pages = pack.pages.flatMap((p) => [p.title, p.text]);
  const wrongIn = (text: string) => unsupportedNumbers([text], pages);
  const kept = research.facts.filter((f) => wrongIn(f.claim).length === 0);
  const dropped = research.facts.filter((f) => !kept.includes(f));
  if (kept.length < MIN_CHECKED_FACTS || !kept.some((f) => /\d/.test(f.claim))) {
    console.warn(`[facts] Only ${kept.length} of ${research.facts.length} facts are in the pages: too few, so all are kept NOT CHECKED.`);
    return { research, avoid: [], checked: false };
  }
  const notInPages = unsupportedNumbers([topicTitle, research.summary, ...research.visualPlan.map((s) => s.idea), ...dropped.map((f) => f.claim)], pages);
  // The topic's own number must be in the FACTS: a page can have "200" about something else (2026-12-23, tigers).
  const notInFacts = unsupportedNumbers([topicTitle], kept.map((f) => f.claim));
  const avoid = [...new Set([...notInPages, ...notInFacts])];
  for (const f of dropped) console.log(`[facts] Removed (its number is in none of the pages): ${f.claim}`);
  if (avoid.length) console.log(`[facts] Numbers the script must not say: ${avoid.join(", ")}`);
  const sentences = research.summary.split(/(?<=[.!?])\s+/);
  const summary = sentences.filter((s) => wrongIn(s).length === 0).join(" ") || kept.map((f) => f.claim).join(" ");
  return { research: { ...research, facts: kept, summary }, avoid, checked: true };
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
 * Steps 1-4 for one script. Changes `script` in place; returns the AI costs (none when nothing is wrong).
 * `onScreen` (SHORT FACTS) = also fix the title, headline, hook lines and description, in the same single request.
 */
export async function fixScriptNumbers(script: Pick<Script, "scenes" | "cards">, language: Language, facts: string[], onScreen?: OnScreen): Promise<CostLine[]> {
  const before = script.cards.length;
  script.cards = trueCards(script.cards, facts);
  if (script.cards.length < before) console.log(`[numbers] ${language}: dropped ${before - script.cards.length} card(s) with a number not in the facts`);
  const wrong = linesWithWrongNumbers(script.scenes, facts);
  for (const line of onScreen ? onScreenLines(onScreen) : []) {
    const numbers = unsupportedNumbers(line.parts, facts);
    if (numbers.length) wrong.push({ ...line, numbers });
  }
  if (wrong.length === 0) {
    console.log(`[numbers] ${language}: every number is in the facts`);
    return [];
  }
  const answer = await fixNumbers(language, facts, wrong).catch((err: Error) => {
    // The fix is a bonus: if the AI is down, the video is still made and the QC report shows the numbers.
    console.warn(`[numbers] ${language}: could not fix (${err.message?.slice(0, 160)})`);
    return { lines: [], costs: [] as CostLine[] };
  });
  const result = applyNumberFixes(script.scenes, answer.lines, facts);
  script.scenes = result.scenes;
  for (const line of onScreen ? answer.lines.filter((l) => l.order >= ON_SCREEN_LINE) : []) {
    if (unsupportedNumbers(line.parts, facts).length) continue; // still wrong: the old text stays and is reported below
    const [first = ""] = line.parts;
    if (line.order === ON_SCREEN_LINE) onScreen!.title = first;
    else if (line.order === ON_SCREEN_LINE + 1) onScreen!.thumbnailHeadline = first;
    else if (line.order === ON_SCREEN_LINE + 2) onScreen!.hookLines = line.parts;
    else if (line.order === ON_SCREEN_LINE + 3) onScreen!.description = first;
    else continue;
    result.fixed.push(line.order);
  }
  console.log(
    `[numbers] ${language}: ${wrong.length} line(s) had a number not in the facts; fixed ${result.fixed.length}` +
      (result.kept.length || wrong.length > result.fixed.length ? `, still wrong: scene ${wrong.map((w) => w.order).filter((o) => !result.fixed.includes(o)).join(", ")}` : ""),
  );
  return answer.costs;
}
