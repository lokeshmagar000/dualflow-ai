/**
 * PERSON SHORTS (owner, 2026-12-16; PERSON_SHORTS=off = not used): a FREE fact pack about one real person.
 *
 * The free Gemini key often has no Google Search, and the Claude key may be empty, so a short about a
 * person was written from the AI's memory (the Kami Rita short said "over twenty times"; he has 32).
 * This pack needs no AI and no key:
 *   1. the person's English Wikipedia article (plain text, start of the article),
 *   2. the newest Google News headlines with their name (RSS, newest first).
 * The plan is made again with this pack on top of the research notes, so the facts, the latest record
 * and the real headline cards come from real pages.
 */
import { parseNewsRss, type NewsItem } from "./news";

export type PersonPack = {
  /** The Wikipedia article's title, e.g. "Kami Rita". */
  title: string;
  /** https://en.wikipedia.org/wiki/... */
  wikiUrl: string;
  /** Plain text of the article (cut to `maxChars`). */
  text: string;
  /** Newest news about the person first (real titles and papers, never written by the AI). */
  headlines: NewsItem[];
};

const UA = { "user-agent": "NamasteFactsBot/1.1 (https://github.com/lokeshmagar000/dualflow-ai; educational short videos)" };

/** The plain text of an English Wikipedia article (follows redirects). Null when there is no such page. */
async function wikipediaText(person: string, maxChars: number): Promise<{ title: string; text: string } | null> {
  const q = new URLSearchParams({
    action: "query",
    format: "json",
    titles: person,
    prop: "extracts|pageprops",
    explaintext: "1",
    exsectionformat: "plain",
    redirects: "1",
    origin: "*",
  });
  const res = await fetch(`https://en.wikipedia.org/w/api.php?${q}`, { headers: UA, signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`Wikipedia said ${res.status}`);
  const data = (await res.json()) as { query?: { pages?: Record<string, { title?: string; missing?: string; extract?: string; pageprops?: Record<string, string> }> } };
  const page = Object.values(data.query?.pages ?? {})[0];
  if (!page || page.missing !== undefined || !page.extract?.trim()) return null;
  // A "may refer to" page is not one person.
  if (page.pageprops?.disambiguation !== undefined) return null;
  return { title: page.title ?? person, text: cutText(page.extract, maxChars) };
}

/** Keep the start of the text, cut at the end of a sentence. */
export function cutText(text: string, maxChars: number): string {
  const clean = text.replace(/\n{3,}/g, "\n\n").trim();
  if (clean.length <= maxChars) return clean;
  const part = clean.slice(0, maxChars);
  const end = Math.max(part.lastIndexOf(". "), part.lastIndexOf(".\n"));
  return (end > maxChars * 0.6 ? part.slice(0, end + 1) : part).trim();
}

/** Newest Google News headlines that name the person (any date: the newest record matters most). */
async function personNews(person: string, max: number): Promise<NewsItem[]> {
  const url = `https://news.google.com/rss/search?q=${encodeURIComponent(`"${person}"`)}&hl=en-NP&gl=NP&ceid=NP:en`;
  const res = await fetch(url, { headers: { "user-agent": "Mozilla/5.0 (news reader)" }, signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new Error(`Google News said ${res.status}`);
  return newestAbout(parseNewsRss(await res.text()), person, max);
}

/** Headlines that really name the person (first name is enough: "Kami Rita"), newest first, one per title. */
export function newestAbout(items: NewsItem[], person: string, max: number): NewsItem[] {
  const first = person.trim().split(/\s+/).slice(0, 2).join(" ").toLowerCase();
  const seen = new Set<string>();
  return items
    .filter((i) => i.title.toLowerCase().includes(first))
    .sort((a, b) => b.publishedAt.getTime() - a.publishedAt.getTime())
    .filter((i) => {
      const key = i.title.toLowerCase().replace(/\W+/g, " ").trim();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, max);
}

/**
 * The fact pack for one person, or null when neither Wikipedia nor Google News knows them.
 * Never throws: a site that does not answer is skipped (the old research is then used as it is).
 */
export async function fetchPersonPack(person: string, opts: { maxChars?: number; maxNews?: number } = {}): Promise<PersonPack | null> {
  const name = person.trim();
  if (!name) return null;
  const [wiki, news] = await Promise.all([
    wikipediaText(name, opts.maxChars ?? 7000).catch((err: Error) => {
      console.warn(`[person] Wikipedia text for "${name}" not found (${err.message}).`);
      return null;
    }),
    personNews(name, opts.maxNews ?? 8).catch((err: Error) => {
      console.warn(`[person] Google News for "${name}" not read (${err.message}).`);
      return [] as NewsItem[];
    }),
  ]);
  if (!wiki && news.length === 0) return null;
  const title = wiki?.title ?? name;
  return {
    title,
    wikiUrl: `https://en.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, "_"))}`,
    text: wiki?.text ?? "",
    headlines: news,
  };
}

/** The pack as research notes. Newest news first, because a record in the news beats an older Wikipedia count. */
export function personPackNotes(pack: PersonPack, today = new Date()): string {
  const news = pack.headlines
    .map((h) => `- ${h.publishedAt.toISOString().slice(0, 10)} | ${h.publisher || "news"} | "${h.title}" | ${h.url}`)
    .join("\n");
  return `VERIFIED FACT PACK about ${pack.title} (read on ${today.toISOString().slice(0, 10)}). These pages win over the notes below
when they disagree. The NEWEST dated headline gives the LATEST record count (Wikipedia can be a year behind).
Use these URLs as the facts' sourceUrl. Every number the video says must be written in the facts list.

NEWS HEADLINES (newest first: date | paper | headline | link):
${news || "(none found)"}

WIKIPEDIA (${pack.wikiUrl}):
${pack.text || "(no article found)"}`;
}

/** The headlines for the script's headline card: real titles and papers only. */
export function packHeadlines(pack: PersonPack | null | undefined, max = 4): { title: string; publisher: string; date: string }[] {
  return (pack?.headlines ?? [])
    .filter((h) => h.publisher && h.title.split(/\s+/).length >= 4 && h.title.split(/\s+/).length <= 22)
    .slice(0, max)
    .map((h) => ({ title: h.title, publisher: h.publisher, date: h.publishedAt.toISOString().slice(0, 10) }));
}
