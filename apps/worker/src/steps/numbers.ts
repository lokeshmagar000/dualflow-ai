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
import { fixNumbers, type CostLine, type LineToFix, type Script } from "@dualflow/ai";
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

/** Steps 1-4 for one script. Changes `script` in place; returns the AI costs (none when nothing is wrong). */
export async function fixScriptNumbers(script: Pick<Script, "scenes" | "cards">, language: Language, facts: string[]): Promise<CostLine[]> {
  const before = script.cards.length;
  script.cards = trueCards(script.cards, facts);
  if (script.cards.length < before) console.log(`[numbers] ${language}: dropped ${before - script.cards.length} card(s) with a number not in the facts`);
  const wrong = linesWithWrongNumbers(script.scenes, facts);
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
  console.log(
    `[numbers] ${language}: ${wrong.length} line(s) had a number not in the facts; fixed ${result.fixed.length}` +
      (result.kept.length || wrong.length > result.fixed.length ? `, still wrong: scene ${wrong.map((w) => w.order).filter((o) => !result.fixed.includes(o)).join(", ")}` : ""),
  );
  return answer.costs;
}
