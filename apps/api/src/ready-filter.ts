/**
 * The filters of the Ready to upload page (day, short / full, language still to post, search).
 *
 * Plain functions without a database, so they are easy to test. The route reads one small line per topic
 * ("index"), these functions pick and count, and only the topics of the open page are then loaded in full.
 * Nothing is ever dropped silently: the page always knows how many topics the tab has in total.
 */

/** One topic of the open tab, only what the filters need. */
export type IndexTopic = {
  id: string;
  createdAt: Date;
  format: string;
  topic: { title: string };
  variants: { language: string; title: string | null; outputKey: string | null; manualUploadedAt: Date | null }[];
};

export type ReadyFilter = {
  /** A day in Nepal, "2026-12-26". */
  day?: string;
  kind?: "short" | "full";
  /** Only topics where this language still waits for upload. */
  left?: "ne" | "en";
  /** Words to look for in the topic and in both titles. */
  q?: string;
};

const NEPAL_DAY = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kathmandu" });
/** The calendar day in Nepal, "2026-12-26". */
export const nepalDayKey = (d: Date): string => NEPAL_DAY.format(d);

/** Read the filters from the address. Anything unknown is ignored (= no filter), never an empty page. */
export function readFilter(query: Record<string, unknown>): ReadyFilter {
  const text = (k: string) => (typeof query[k] === "string" ? (query[k] as string).trim() : "");
  const f: ReadyFilter = {};
  if (/^\d{4}-\d{2}-\d{2}$/.test(text("day"))) f.day = text("day");
  const kind = text("kind");
  if (kind === "short" || kind === "full") f.kind = kind;
  const left = text("left");
  if (left === "ne" || left === "en") f.left = left;
  if (text("q")) f.q = text("q").slice(0, 80);
  return f;
}

const isFull = (t: IndexTopic) => t.format === "LONG";
const waits = (t: IndexTopic, lang: string) => t.variants.some((v) => v.language === lang && v.outputKey && !v.manualUploadedAt);

/** Same text for small and big letters, and for Nepali and English digits (the page shows "21", the database may hold "२१"). */
const plain = (text: string) => text.normalize("NFC").toLowerCase().replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x966));

/** Every word of the search must be in the topic or in one of its titles. */
function matches(t: IndexTopic, q: string): boolean {
  const text = plain([t.topic.title, ...t.variants.map((v) => v.title ?? "")].join(" "));
  return plain(q).split(/\s+/).every((word) => text.includes(word));
}

export function filterTopics<T extends IndexTopic>(topics: T[], f: ReadyFilter): T[] {
  return topics.filter(
    (t) =>
      (!f.day || nepalDayKey(t.createdAt) === f.day) &&
      (!f.kind || isFull(t) === (f.kind === "full")) &&
      (!f.left || waits(t, f.left)) &&
      (!f.q || matches(t, f.q)),
  );
}

/** The numbers on the filter buttons: always about the whole tab, so they do not change while you filter. */
export function countTopics(topics: IndexTopic[]) {
  const days = new Map<string, number>();
  for (const t of topics) days.set(nepalDayKey(t.createdAt), (days.get(nepalDayKey(t.createdAt)) ?? 0) + 1);
  const full = topics.filter(isFull).length;
  return {
    total: topics.length,
    days: [...days].map(([day, count]) => ({ day, count })).sort((a, b) => (a.day < b.day ? 1 : -1)),
    full,
    short: topics.length - full,
    left: { ne: topics.filter((t) => waits(t, "ne")).length, en: topics.filter((t) => waits(t, "en")).length },
  };
}

/** The page that holds a topic (1, 2, ...), or null when it is not in the list. */
export function pageOfTopic(topics: { id: string }[], id: string | undefined, pageSize: number): number | null {
  const i = id ? topics.findIndex((t) => t.id === id) : -1;
  return i < 0 ? null : Math.floor(i / pageSize) + 1;
}
