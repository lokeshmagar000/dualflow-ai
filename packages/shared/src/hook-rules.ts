/**
 * HOOK RULES (owner's OK, 2026-12-27; HOOK_RULES=off = not used, needs RETENTION_RULES).
 *
 * The hook check passed ANY number in the first 4 words, so a sign like "1979 UNESCO Swayambhunath Stupa" counted as a
 * strong hook, and it even won against a real sentence. A hook must be a full thought that says the surprise:
 *   1. a bare year is a date, not a surprise,
 *   2. a number next to a name is a label: it needs a verb, a comparison or a record ("9% of Earth's birds LIVE here").
 * Plain code, no AI request. A label can ask the writer once more, in the one retry a script already has.
 */
import { hasComparison, hasNumber, retentionRulesOn } from "./content-rules";
import { surpriseNumbers } from "./title-rules";

type Env = Record<string, string | undefined>;
const envOf = (): Env => (globalThis as { process?: { env: Env } }).process?.env ?? {};

export function hookRulesOn(env: Env = envOf()): boolean {
  return retentionRulesOn(env) && !/^(off|no|false|0)$/i.test((env.HOOK_RULES ?? "").trim());
}

/** The problem texts (script.ts turns each one into an instruction for the retry). */
export const LABEL_HOOK = "the hook is a label, not a sentence";
export const YEAR_HOOK = "the hook has only a year, which is not a surprise";

const YEAR = /^[("'“‘]*(1[89][0-9]{2}|20[0-9]{2}|१[८९][०-९]{2}|२०[०-९]{2})(?:मा|को|देखि|सम्म)?[)"'”’.,:;!?।]*$/;
/** "2000 temples" and "2000 metres" count something; "1979 was" and "1979 UNESCO" do not. */
const COUNTED = /^(?!(?:was|is|has|as|this|its|unesco'?s?)\b)([a-z]{2,}s|km|m|ft|feet|kg|people|percent|मिटर|किलोमिटर|फिट|वर्ष|जना|वटा|प्रतिशत|किलो)(?![\p{L}\p{M}])/iu;

/** The words of a text without the bare years. */
function withoutYears(text: string): string[] {
  const words = text.normalize("NFC").trim().split(/\s+/).filter(Boolean);
  return words.filter((w, i) => !YEAR.test(w) || COUNTED.test(words[i + 1] ?? ""));
}

/** Common verbs of facts. English verbs have no fixed ending, so a rare one can be missing here: see LITTLE_EN. */
const VERB_EN = new RegExp(
  `\\b(${(
    "is are was were be been has have had do does did can could will would may might must " +
    "live lives grow grows stand stands sit sits rise rises fall falls fell run runs ran flow flows hold holds held hide hides hid keep keeps kept " +
    "watch watches see sees saw look looks stare stares make makes made take takes took give gives gave get gets got go goes went come comes came " +
    "eat eats ate drink drinks drank sleep sleeps slept fly flies flew swim swims climb climbs walk walks jump jumps carry carries cross crosses " +
    "beat beats fit fits need needs use uses cost costs weigh weighs reach reaches cover covers cut cuts hit hits break breaks broke win wins won " +
    "lose loses lost leave leaves left remain remains survive survives thrive thrives die dies kill kills protect protects save saves hunt hunts roam roams " +
    "move moves turn turns change changes start starts stop stops become becomes became begin begins began build builds built speak speaks spoke " +
    "say says said know knows knew call calls find finds found show shows feed feeds fed give share shares sink sinks melt melts shrink shrinks " +
    "sell sells sold pay pays paid buy buys play plays wear wears wore bloom blooms sing sings disappear disappears appear appears exist exists " +
    "contain contains belong belongs measure measures last lasts lie lies lay land lands drop drops send sends sent bring brings brought spend spends spent"
  ).split(" ").join("|")})\\b|\\b(?!united|sacred|red\\b)[a-z]{2,}ed\\b|\\w['’](s|re|ve|ll) (a|an|the|not|been|only|now)\\b|n['’]t\\b`,
  "i",
);
/** Little words of a sentence. A label has none of them, so a line with one is never called a label (better one label missed than a good hook refused). */
const LITTLE_EN = /\b(in|on|at|to|from|with|without|through|into|over|under|across|and|but|because|that|who|which|it|its|they|their|he|she|his|her|here|there|now|still|not|no|the|a|an)\b/i;
/** A Nepali sentence carries its verb at the end of a word: छ, छन्, हो, थियो, गर्छ, बस्छन्, भयो, पुगे, बाँकी थिए... */
const VERB_NE = /(छ|छन्|छु|छौं|हो|हुन्|हुन्छ|थियो|थिए|थिइन्|भयो|भए|गर्यो|गऱ्यो|गरे|र्‍यो|्यो|इन्|इन्छ|न्छ|न्छन्|्छ|्छन्|ँदैन|दैन|दैनन्|छैन|छैनन्|सक्छ|पर्छ|होइन|होइनन्)[।?!."'”’]*$/;

const isSentence = (text: string) => VERB_EN.test(text) || LITTLE_EN.test(text) || text.normalize("NFC").split(/\s+/).some((w) => VERB_NE.test(w));

/** What is wrong with the first spoken line under these rules, or "" when it is fine. */
export function hookLabelProblem(text: string): string {
  const all = text.normalize("NFC").trim().split(/\s+/).filter(Boolean);
  const words = withoutYears(text);
  const rest = words.join(" ");
  // A comparison or a record is a full thought even without a verb: "3x deeper than the Grand Canyon."
  if (hasComparison(rest)) return "";
  if (words.length < all.length && !hasNumber(rest)) return YEAR_HOOK;
  if (isSentence(rest)) return "";
  // Two numbers tell a change: "100 rhinos then, 752 today."
  return surpriseNumbers(rest).length >= 2 ? "" : LABEL_HOOK;
}

/** Most words of a spoken hook that still fit on frame 1 in two lines. */
const FRAME_WORDS = 8;

/**
 * The big text on frame 1 had the same fault ("1979 / UNESCO"). When its only number is a year and it compares nothing,
 * a short spoken hook takes its place, in two lines. Null = keep the text as it is.
 */
export function frameTextFromHook(hookLines: string[], hook: string): string[] | null {
  const shown = hookLines.join(" ");
  if (hookLabelProblem(shown) !== YEAR_HOOK || hookLabelProblem(hook)) return null;
  const words = hook.normalize("NFC").trim().replace(/[।.!]+$/, "").split(/\s+/).filter(Boolean);
  if (words.length < 3 || words.length > FRAME_WORDS) return null;
  const half = Math.ceil(words.length / 2);
  return [words.slice(0, half).join(" "), words.slice(half).join(" ")];
}
