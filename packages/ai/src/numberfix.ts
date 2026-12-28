/**
 * FULL VIDEO V2 step 4 (CHAPTER_PLAN=off = not used): the QC used to only REPORT numbers that are
 * not in the researched facts (the Kami Rita video had 10 of them in Nepali). Now the script step
 * asks the AI to REWRITE just those lines before any voice is made: same meaning, same language,
 * same pieces (so every piece keeps its picture), and only numbers from the facts.
 *
 * One small AI call per language, and only when a line has such a number.
 * The caller checks the new lines again and keeps a line's old text when the new one is still wrong.
 */
import { z } from "zod/v4";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { Language } from "@dualflow/shared";
import { claude, currentModel, fallbackOptions } from "./client";
import { claudeCost, type CostLine } from "./cost";
import { askGeminiJson } from "./gemini";
import { isMockAI } from "./mock";
import { withGeminiBackup } from "./provider";

export const NumberFixSchema = z.object({
  lines: z
    .array(
      z.object({
        order: z.number().int().describe("The scene number of the line, as given"),
        parts: z.array(z.string()).describe("The rewritten pieces of the line, SAME count and order as given"),
        plain: z.array(z.string()).optional().describe("Always give it: the same pieces again (SAME count and order), true and complete, with NO number, year or measure in them"),
      }),
    )
    .describe("One entry per line you were given"),
});

/** Lines with this number or higher are on-screen texts (title, headline...), not narration (SHORT_FACTS). */
export const ON_SCREEN_LINE = 1001;

/** A narration line with a number that is not in the facts. */
export type LineToFix = {
  order: number;
  parts: string[];
  numbers: string[];
  /** STORY NUMBER: the number this line must say, as plain digits. */
  say?: string;
  /** FULL VIDEO SCRIPT: the line says where the fact was read ("Wikipedia says"); the voice must not. */
  source?: boolean;
};

/** A rewritten line; `plain` = the same line without any number. */
export type NumberFix = { order: number; parts: string[]; plain?: string[] };

export function numberFixPrompt(language: Language, facts: string[], lines: LineToFix[]): { system: string; prompt: string } {
  const lang = language === "ne" ? "NEPALI (Devanagari; write numbers as Nepali words, as the lines do)" : "ENGLISH";
  return {
    system: "You are a careful fact-checking editor for a documentary YouTube channel. You fix numbers, nothing else.",
    prompt: `These narration lines of a video say numbers that are NOT in the checked facts below.
Rewrite ONLY these lines so every number is one from the facts, or say it without a number ("many times", "for years").
- NEVER put another number in the place of a wrong one, also not another year: "opened in 1970" with 1970 marked wrong becomes "opened
  long ago" or just "opened", never "opened in 2009" because a count of 2009 is in the facts. Only the same thing, told a little wrong, is corrected ("30 times" -> "32 times").
- A number may only be used for what its fact measures: the length of a runway is never the height of the airport.
  When the facts do not have the number for this thing, say the line without a number.
  Then leave the measure out too: "the 5,106 metre pass" becomes "the high pass", never "the pass of many metres".
- Keep the meaning, the tone and about the same length (the voice timing must not change much).
- Also give "plain": each line once more with no number at all. It is used when a number in your rewrite can not be proven.
- Keep the SAME number of pieces, in the same order; each piece keeps its subject (it has its own picture).
- Write in ${lang}. Never add a new claim.${lines.some((l) => l.source) ? `\n- A line marked "names a source" must say the fact without the website, guide or source it came from. Keep the doubt: a claim that is not proven gets "probably" (Nepali: "सम्भवतः"), a belief gets "people believe" (Nepali: "मानिन्छ").` : ""}${language === "ne" ? `\n- Decimals are read digit by digit, each digit once: 110.76 = "एक सय दस दशमलव सात छ".` : ""}${lines.some((l) => l.order >= ON_SCREEN_LINE) ? `\n- Scenes ${ON_SCREEN_LINE} and above are READ on screen (title, headline), not spoken: write their numbers as digits and keep them as short as they are.` : ""}

Checked facts:
${facts.map((f) => `- ${f}`).join("\n")}

Lines to fix:
${lines.map((l) => `Scene ${l.order} (${[l.numbers.length ? `wrong numbers: ${l.numbers.join(", ")}` : "", l.say ? `MUST say the story's number ${l.say}` : "", l.source ? "names a source" : ""].filter(Boolean).join("; ")}):\n${l.parts.map((p, i) => `  piece ${i + 1}: ${p}`).join("\n")}`).join("\n")}`,
  };
}

/**
 * Ask for rewritten lines. Returns only the answers that keep the same number of pieces.
 * Practice mode: no AI call, nothing changes.
 */
export async function fixNumbers(language: Language, facts: string[], lines: LineToFix[]): Promise<{ lines: NumberFix[]; costs: CostLine[] }> {
  if (lines.length === 0 || isMockAI()) return { lines: [], costs: [] };
  const { system, prompt } = numberFixPrompt(language, facts, lines);
  const answer = await withGeminiBackup(
    `Number fix (${language})`,
    async () => {
      const model = currentModel();
      const response = await claude().beta.messages.parse({
        model,
        max_tokens: 8000,
        ...fallbackOptions(),
        output_config: { effort: "low", format: betaZodOutputFormat(NumberFixSchema) },
        system,
        messages: [{ role: "user", content: prompt }],
      });
      if (!response.parsed_output) throw new Error("Could not read the number fix from the model.");
      return { value: response.parsed_output, costs: [claudeCost(model, response.usage)] };
    },
    async () => {
      const { value, cost } = await askGeminiJson(NumberFixSchema, { system, prompt });
      return { value, costs: [cost] };
    },
  );
  const wanted = new Map(lines.map((l) => [l.order, l.parts.length]));
  const ok = answer.value.lines.filter((l) => wanted.get(l.order) === l.parts.length && l.parts.every((p) => p.trim()));
  const clean = (parts: string[]) => parts.map((p) => p.normalize("NFC").trim());
  return {
    lines: ok.map((l) => ({ order: l.order, parts: clean(l.parts), ...(l.plain?.length === l.parts.length && l.plain.every((p) => p.trim()) ? { plain: clean(l.plain) } : {}) })),
    costs: answer.costs,
  };
}
