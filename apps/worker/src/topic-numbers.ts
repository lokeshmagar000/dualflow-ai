/**
 * TOPIC NUMBERS (2026-12-24; SHORT_FACTS=off = not used): a topic's number must be on a real page BEFORE a video is made.
 *
 * The topic AI writes from memory. "Why Nepal packs over five hundred wild elephant residents" became two videos, but the
 * real estimate is about 230. The free pages (Wikipedia + Google News) are read before the idea is accepted, so a wrong
 * number costs one more question to the AI, not a whole story. Reading the pages needs no AI request.
 */
import { fetchShortPack, namesTopic, newestCount, type ShortPack, type TopicIdea } from "@dualflow/ai";
import { shortFactsOn } from "@dualflow/shared";
import { unsupportedNumbers } from "@dualflow/video";

/** Every number above 12 in a text ("over five hundred" -> ["500"]). Smaller ones are usually words, not statistics. */
export const numbersOf = (text: string): string[] => unsupportedNumbers([text], [], [], { measures: false });

/** A page's text without the news date in front ("2026-07-29: ..." would confirm the numbers 2026 and 29). */
export const pageText = (p: ShortPack["pages"][number]): string => p.text.replace(/^\d{4}-\d\d-\d\d: /, "");

export const sentencesOf = (text: string): string[] => text.split(/(?<=[.!?])\s+|\n+/).map((s) => s.trim()).filter(Boolean);

const COUNT_SENTENCE = /\b(population|census|count(ed)?|survey|estimated?|individuals|number of)\b/i;

/** The sentences with a number that are about the topic's subject (or about Nepal, on a page about the subject). */
function numberSentences(pack: ShortPack, title: string): string[] {
  return pack.pages.flatMap((p) => sentencesOf(pageText(p))).filter((s) => /\d/.test(s) && (/nepal/i.test(s) || namesTopic(s, title)));
}

/**
 * Old counts of the subject: numbers a page gives as a count, while a newer count is in the news.
 * Wikipedia said 355 tigers (2022) when the census of July 2026 had already found 429.
 */
export function outdatedNumbers(numbers: string[], pack: ShortPack, title: string): string[] {
  const newest = newestCount(pack, title);
  if (!newest) return [];
  const inNews = numbersOf(newest.headline);
  const counts = numberSentences(pack, title).filter((s) => COUNT_SENTENCE.test(s) && namesTopic(s, title)).flatMap(numbersOf);
  return numbers.filter((n) => !inNews.includes(n) && !/^(19|20)\d\d$/.test(n) && counts.includes(n));
}

/** "Over 500" is true for 510 or 600, "nearly 500" for 450; without such a word the number must be the same. */
function confirms(said: number, real: number, text: string): boolean {
  if (said === real || Math.trunc(real) === said) return true;
  if (/\b(over|more than|above|at least)\b|\+/i.test(text) && real > said && real <= said * 1.25) return true;
  if (/\b(nearly|almost|under|less than|up to)\b/i.test(text) && real < said && real >= said * 0.8) return true;
  return /\b(about|around|roughly)\b/i.test(text) && Math.abs(real - said) <= said * 0.1;
}

const SMALL = ["", "", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
/** "five climate zones", "8 lakes": a small number, at most two words, and the plural thing it counts. */
const SMALL_COUNT = new RegExp(`\\b(${SMALL.filter(Boolean).join("|")}|[2-9]|1[0-2])[ -](?:[a-z-]+ ){0,2}?([a-z]{3,}s)\\b`, "gi");
/** Units are measured, not counted: "four days" on another page says nothing about "five days". */
const NOT_COUNTED = /^(years|days|hours|minutes|seconds|weeks|months|times|metres|meters|kilometres|kilometers|miles|percent|degrees|others|this|its|was|has)$/i;

/** The small counts in a text: thing -> number. */
export function smallCounts(text: string): { thing: string; n: number }[] {
  return [...text.matchAll(SMALL_COUNT)]
    .map((m) => ({ thing: m[2]!.toLowerCase(), n: SMALL.indexOf(m[1]!.toLowerCase()) > 0 ? SMALL.indexOf(m[1]!.toLowerCase()) : Number(m[1]) }))
    .filter((c) => !NOT_COUNTED.test(c.thing));
}

/**
 * A small count that the subject's own page contradicts: "five climate zones" while Wikipedia says "six climatic zones"
 * (Manaslu, 2026-12-27). Only when a page counts the same thing and no page has the idea's number.
 */
export function smallCountProblem(text: string, pack: ShortPack, title: string): string {
  const pages = pack.pages.filter((p) => p.ref.startsWith("W") && namesTopic(p.title, title));
  const real = pages.flatMap((p) => sentencesOf(pageText(p)).flatMap((s) => smallCounts(s).map((c) => ({ ...c, s }))));
  for (const said of smallCounts(text)) {
    const same = real.filter((r) => r.thing === said.thing);
    if (same.length && !same.some((r) => r.n === said.n)) return `says ${said.n} ${said.thing}, but a real page says ${same[0]!.n}: "${same[0]!.s.slice(0, 200)}"`;
  }
  return "";
}

const NUMBER_WORD = "(?:\\d[\\d,.]*|(?:(?:twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|million|billion|lakh|crore|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|[a-z]+teen)[ -]?)+)";
/** "over sixty wild wolf packs in the ...": the number and the words after it, up to the plural thing it counts. */
const COUNTED = new RegExp(`\\b${NUMBER_WORD}\\s*((?:(?!(?:in|of|on|at|to|from|and|with|above|below|under|across|every|per|as)\\b)[a-z'-]+\\s*){1,4})`, "gi");

/** The things a title counts, as word stems ("sixty wild wolf packs" -> "pack"). Measures ("4,000 meters") are not counts. */
export function countedThings(text: string): string[] {
  return [...text.toLowerCase().matchAll(COUNTED)].flatMap((m) => {
    const words = m[1]!.trim().split(/\s+/);
    if (NOT_COUNTED.test(words[0]!) || /^(m|km|cm|kg|ft|feet|tons|tonnes|kilograms|kilos|pounds)$/.test(words[0]!)) return [];
    const thing = words.filter((w) => /[a-z]{3,}s$/.test(w) && !NOT_COUNTED.test(w)).at(-1);
    return thing ? [thing.replace(/(ie)?s$/, "")] : [];
  });
}

/**
 * A count of the whole world in a story about Nepal: "300,000 grey wolves" became "300,000 wild wolves roam Nepal"
 * (2026-12-28). A sentence that names Nepal, or a topic that compares Nepal with the world, is fine.
 */
export function isWorldCount(claim: string, topicTitle: string): boolean {
  if (!/nepal/i.test(topicTitle) || /\b(world|global|earth|planet|vs|versus|than)\b/i.test(topicTitle) || /nepal/i.test(claim)) return false;
  return /\b(global(ly)?|world-?wide|in the world|world population|world's (\w+ ){0,3}population)\b/i.test(claim) && COUNT_SENTENCE.test(claim) && numbersOf(claim).length > 0;
}

/** Why the idea's number cannot be used, in words the topic AI can act on. "" = confirmed, or the idea has no number. */
export function topicNumberProblem(idea: Pick<TopicIdea, "title" | "hook">, pack: ShortPack | null): string {
  const text = `${idea.title}\n${idea.hook ?? ""}`;
  // "Fits inside India twenty-two times" is worked out from two sizes, so no page has the number itself.
  const plain = text.replace(/\S+\s+times\b|\d+x\b/gi, " ");
  const numbers = numbersOf(plain);
  const small = pack ? smallCountProblem(plain, pack, idea.title) : "";
  if (small || !numbers.length) return small;
  if (!pack) return `says ${numbers.join(", ")}, but no Wikipedia page about its subject was found to check it`;
  const newest = newestCount(pack, idea.title);
  const old = outdatedNumbers(numbers, pack, idea.title);
  if (old.length) return `says ${old.join(", ")}, an old count. The newest is ${newest!.number} (${newest!.date}: "${newest!.headline}")`;
  const sentences = numberSentences(pack, idea.title);
  // A count needs a sentence that counts the same thing: "wolves weigh up to 65 kg" does not confirm "over sixty wolf packs".
  const things = countedThings(plain);
  const same = things.length ? sentences.filter((s) => things.some((t) => s.toLowerCase().includes(t)) || (/nepal/i.test(s) && COUNT_SENTENCE.test(s))) : sentences;
  const real = same.flatMap(numbersOf).map(Number);
  const missing = numbers.filter((n) => !real.some((r) => confirms(Number(n), r, plain)));
  if (!missing.length) return "";
  const said = sentences.slice(0, 3).map((s) => `"${s.slice(0, 200)}"`).join(" ");
  return `says ${missing.join(", ")}, which no real page confirms${said ? `. The pages say: ${said}` : ""}`;
}

/** The check to give suggestTopic, or undefined when SHORT_FACTS=off. */
export function topicNumberCheck(): ((idea: TopicIdea) => Promise<string>) | undefined {
  if (!shortFactsOn()) return undefined;
  return async (idea) => (numbersOf(`${idea.title}\n${idea.hook ?? ""}`).length || smallCounts(`${idea.title}\n${idea.hook ?? ""}`).length ? topicNumberProblem(idea, await fetchShortPack(idea.title)) : "");
}
