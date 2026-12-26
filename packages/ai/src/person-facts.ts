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
export async function wikipediaText(person: string, maxChars: number): Promise<{ title: string; text: string } | null> {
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

/** Words that say nothing about WHO a person is (for the same-name check below). */
const COMMON = new Set(["about", "after", "again", "their", "there", "which", "would", "could", "says", "said", "with", "from", "over", "into", "will", "what", "when", "year", "years", "time", "times", "news", "nepal", "nepali", "nepals", "this", "that", "have", "been", "were", "first", "more", "most", "than", "also", "born"]);
function contextWords(text: string, person: string): Set<string> {
  const name = new Set(person.toLowerCase().split(/\s+/));
  return new Set(
    text
      .toLowerCase()
      .replace(/['’]s\b/g, "")
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length >= 4 && !COMMON.has(w) && !name.has(w))
      .map((w) => w.replace(/s$/, "")),
  );
}

/**
 * SAME NAME, OTHER PERSON (night 21-22 Dec: "Kami Rita Sherpa inspires Canada to two-wicket win over UAE" is a
 * cricketer, not the climber): a headline is kept only when it shares a word with what the story / Wikipedia say
 * about the person ("everest", "summit", "climb", "sherpa guide"...). With no context, all are kept.
 */
export function aboutSamePerson(items: NewsItem[], person: string, context: string): NewsItem[] {
  const known = contextWords(context, person);
  if (known.size === 0) return items;
  // The word right after the name is often a clan / family name ("Kami Rita SHERPA"): the other person shares it too.
  const escape = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const nameAndNext = new RegExp(`${person.trim().split(/\s+/).map(escape).join("\\s+")}(\\s+[\\p{L}]+)?`, "giu");
  return items.filter((i) => [...contextWords(i.title.replace(nameAndNext, " "), person)].some((w) => known.has(w)));
}

/**
 * The fact pack for one person, or null when neither Wikipedia nor Google News knows them.
 * Never throws: a site that does not answer is skipped (the old research is then used as it is).
 * `context` = what the story says about the person (title, summary): used to drop news about someone
 * else with the same name.
 */
export async function fetchPersonPack(person: string, opts: { maxChars?: number; maxNews?: number; context?: string } = {}): Promise<PersonPack | null> {
  const name = person.trim();
  if (!name) return null;
  const [wiki, news] = await Promise.all([
    wikipediaText(name, opts.maxChars ?? 7000).catch((err: Error) => {
      console.warn(`[person] Wikipedia text for "${name}" not found (${err.message}).`);
      return null;
    }),
    personNews(name, 20).catch((err: Error) => {
      console.warn(`[person] Google News for "${name}" not read (${err.message}).`);
      return [] as NewsItem[];
    }),
  ]);
  // Wikipedia's first lines say who they are ("a Nepali Sherpa mountaineer ... Everest").
  const context = `${opts.context ?? ""} ${wiki?.text.slice(0, 800) ?? ""}`;
  const same = aboutSamePerson(news, name, context);
  if (same.length < news.length) console.log(`[person] Dropped ${news.length - same.length} headline(s) about someone else named "${name}".`);
  const headlines = same.slice(0, opts.maxNews ?? 8);
  if (!wiki && headlines.length === 0) return null;
  const title = wiki?.title ?? name;
  return {
    title,
    wikiUrl: `https://en.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, "_"))}`,
    text: wiki?.text ?? "",
    headlines,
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

/* ------------------------------------------------------------------------------------------------
 * TOPIC FACT PACK (FULL_RESEARCH, owner 2026-12-21): the same free pack for ANY full-video topic
 * ("The Mystery of Nepal's Ten Thousand Sky Caves"), used when no AI could search the web.
 * Wikipedia's own search finds the best article for the topic; Google News gives the newest headlines.
 * ---------------------------------------------------------------------------------------------- */

/** Words that only make a title catchy; Wikipedia's search works better without them. */
const TITLE_FILLER = /\b(the|a|an|of|in|on|why|how|what|who|is|are|does|do|mystery|secret|secrets|story|truth|behind|really|amazing|incredible|surprising|facts?)\b/gi;

/** "The Mystery of Nepal's Ten Thousand Sky Caves" -> "Nepal's Ten Thousand Sky Caves". */
export function topicSearchWords(topic: string): string {
  const words = topic.replace(/[|:?!"“”]/g, " ").replace(TITLE_FILLER, " ").replace(/\s+/g, " ").trim();
  return words || topic.trim();
}

/** The best English Wikipedia article titles for a topic, best first. */
export async function wikipediaSearch(query: string, max = 1): Promise<string[]> {
  const q = new URLSearchParams({ action: "query", format: "json", list: "search", srsearch: query, srlimit: String(max), origin: "*" });
  const res = await fetch(`https://en.wikipedia.org/w/api.php?${q}`, { headers: UA, signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`Wikipedia search said ${res.status}`);
  const data = (await res.json()) as { query?: { search?: { title?: string }[] } };
  return (data.query?.search ?? []).map((s) => s.title ?? "").filter(Boolean);
}

/** Newest Google News headlines for a topic (no name filter: the words are the search). */
export async function topicNews(query: string, max: number): Promise<NewsItem[]> {
  const url = `https://news.google.com/rss/search?q=${encodeURIComponent(query)}&hl=en-NP&gl=NP&ceid=NP:en`;
  const res = await fetch(url, { headers: { "user-agent": "Mozilla/5.0 (news reader)" }, signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new Error(`Google News said ${res.status}`);
  return newestFirst(parseNewsRss(await res.text())).slice(0, max);
}

export function newestFirst(items: NewsItem[]): NewsItem[] {
  return [...items].sort((a, b) => b.publishedAt.getTime() - a.publishedAt.getTime());
}

/** The link of an English Wikipedia article. */
export function wikiUrl(title: string): string {
  return `https://en.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, "_"))}`;
}

/**
 * The free fact pack for a topic (or for a person: then the person's own pack is used).
 * Null when Wikipedia has no article for it. Never throws.
 */
export async function fetchTopicPack(topic: string, opts: { person?: string; maxChars?: number; maxNews?: number } = {}): Promise<PersonPack | null> {
  if (opts.person?.trim()) return fetchPersonPack(opts.person, opts);
  const words = topicSearchWords(topic);
  if (!words) return null;
  const title = await wikipediaSearch(words).then((t) => t[0] ?? null).catch((err: Error) => {
    console.warn(`[facts] Wikipedia search for "${words}" failed (${err.message}).`);
    return null;
  });
  // A full video needs real article text: headlines alone are not enough facts for 4-5 minutes.
  const wiki = title
    ? await wikipediaText(title, opts.maxChars ?? 9000).catch((err: Error) => {
        console.warn(`[facts] Wikipedia text for "${title}" not read (${err.message}).`);
        return null;
      })
    : null;
  if (!wiki) return null;
  const news = await topicNews(words, opts.maxNews ?? 6).catch((err: Error) => {
    console.warn(`[facts] Google News for "${words}" not read (${err.message}).`);
    return [] as NewsItem[];
  });
  return {
    title: wiki.title,
    wikiUrl: `https://en.wikipedia.org/wiki/${encodeURIComponent(wiki.title.replace(/ /g, "_"))}`,
    text: wiki.text,
    headlines: news,
  };
}
