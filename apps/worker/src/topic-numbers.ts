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

/** Why the idea's number cannot be used, in words the topic AI can act on. "" = confirmed, or the idea has no number. */
export function topicNumberProblem(idea: Pick<TopicIdea, "title" | "hook">, pack: ShortPack | null): string {
  const text = `${idea.title}\n${idea.hook ?? ""}`;
  // "Fits inside India twenty-two times" is worked out from two sizes, so no page has the number itself.
  const plain = text.replace(/\S+\s+times\b|\d+x\b/gi, " ");
  const numbers = numbersOf(plain);
  if (!numbers.length) return "";
  if (!pack) return `says ${numbers.join(", ")}, but no Wikipedia page about its subject was found to check it`;
  const newest = newestCount(pack, idea.title);
  const old = outdatedNumbers(numbers, pack, idea.title);
  if (old.length) return `says ${old.join(", ")}, an old count. The newest is ${newest!.number} (${newest!.date}: "${newest!.headline}")`;
  const sentences = numberSentences(pack, idea.title);
  const real = sentences.flatMap(numbersOf).map(Number);
  const missing = numbers.filter((n) => !real.some((r) => confirms(Number(n), r, plain)));
  if (!missing.length) return "";
  const said = sentences.slice(0, 3).map((s) => `"${s.slice(0, 200)}"`).join(" ");
  return `says ${missing.join(", ")}, which no real page confirms${said ? `. The pages say: ${said}` : ""}`;
}

/** The check to give suggestTopic, or undefined when SHORT_FACTS=off. */
export function topicNumberCheck(): ((idea: TopicIdea) => Promise<string>) | undefined {
  if (!shortFactsOn()) return undefined;
  return async (idea) => (numbersOf(`${idea.title}\n${idea.hook ?? ""}`).length ? topicNumberProblem(idea, await fetchShortPack(idea.title)) : "");
}
