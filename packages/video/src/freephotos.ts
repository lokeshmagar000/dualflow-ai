/**
 * FREE PHOTO SOURCES for real Nepal pictures (2026-12-07, owner's OK):
 *
 *   unsplash  UNSPLASH_ACCESS_KEY (GitHub Secret). Good-looking real photos, many from Nepal.
 *             Unsplash License: free, also in videos that earn money; credit is asked for
 *             ("Photo by NAME on Unsplash"), so it goes in the video description.
 *             API rules: a new ("demo") key allows 50 API requests an hour (downloading the
 *             picture file itself does not count). When we USE a photo we must ping its
 *             `download_location` (that also counts). So we keep a small budget per run.
 *   commons   Wikimedia Commons (no key). Real photos of real Nepali places, people and festivals.
 *             Only CC0 / public domain / CC BY photos: they are free in paid videos with a credit.
 *             CC BY-SA is skipped (it can ask that the whole video is shared under the same licence),
 *             and NC (non-commercial) / ND (no changes) are never free for us.
 *
 * PICTURE_SOURCES=classic turns both off (only Pexels + Pixabay, like before).
 * Unsplash gives PHOTOS only. Commons also has real VIDEOS (searchCommonsVideos, SUBJECT RULES):
 * same licence rule, so a share-alike video is skipped too.
 */
import type { Candidate } from "./stock";

/** Photos from these sites get ids far away from Pixabay/Pexels ids, so "used" sets never mix them up. */
export const UNSPLASH_ID_OFFSET = 20_000_000_000;
export const COMMONS_ID_OFFSET = 30_000_000_000;

// Wikimedia asks every bot to name itself with a way to reach its owner; bots without one are
// throttled first (we saw many "429 Too Many Requests" on 2026-12-07). The public repository is that contact.
const UA = { "user-agent": "NamasteFactsBot/1.1 (https://github.com/lokeshmagar000/dualflow-ai; educational short videos)" };

/** "classic" = only the old sites (Pexels + Pixabay). Anything else = the new free photo sites too. */
export function freePhotoSources(): { unsplash: boolean; commons: boolean } {
  if ((process.env.PICTURE_SOURCES ?? "").trim().toLowerCase() === "classic") return { unsplash: false, commons: false };
  return { unsplash: Boolean(process.env.UNSPLASH_ACCESS_KEY?.trim()), commons: true };
}

/** Words that mean "this video is about Nepal": then the free sites search "<words> Nepal". */
const NEPAL_WORDS =
  /\b(nepal|nepali|nepalese|kathmandu|pokhara|lalitpur|patan|bhaktapur|lumbini|chitwan|everest|sagarmatha|annapurna|himalaya|himalayan|sherpa|gurkha|gorkha|newar|tharu|magar|gurung|tamang|rai|limbu|janakpur|mustang|dhaulagiri|kanchenjunga|bagmati|pashupatinath|swayambhu|boudha|dashain|tihar|dal bhat|momo)\b/i;
export function isNepalTopic(text: string): boolean {
  return NEPAL_WORDS.test(text) || /नेपाल/.test(text);
}

/** Countries and landmarks that are not Nepal, in the words photo sites use. India, Tibet and China are left to the picture check. */
const OTHER_PLACES =
  /\b(africa|african|kenya|tanzania|serengeti|botswana|namibia|zimbabwe|zambia|uganda|kruger|masai mara|maasai mara|amboseli|dolomites?|alps|switzerland|swiss|austria|italy|italian|france|germany|norway|iceland|scotland|patagonia|andes|peru|chile|argentina|canada|canadian|alaska|yosemite|colorado|new zealand|japan|japanese|korea|thailand|vietnam|indonesia|bali|sri lanka)\b/gi;

/**
 * True when the photo site itself says the picture is from another country: an African elephant was the thumbnail of a
 * Nepal video (2026-12-24). A picture also tagged Nepal is fine, and so is a place the video talks about ("vs the Alps").
 */
export function fromAnotherPlace(tags: string, topic: string): boolean {
  if (!isNepalTopic(topic) || isNepalTopic(tags)) return false;
  const said = topic.toLowerCase();
  return [...tags.matchAll(OTHER_PLACES)].some((m) => !said.includes(m[0].toLowerCase()));
}

/** Words of pictures that carry somebody's own message (a flag, banner or shirt with a slogan). */
const OTHER_MESSAGES = /\b(vegan\w*|veganism|animal rights|protest\w*|slogans?|charity|fundrais\w*|sponsor\w*|advert\w*|greenpeace|peta)\b/gi;
/** Land and water that Nepal does not have (Mustang is dry, but its photos say Mustang or Nepal). */
const NOT_NEPAL_LAND = /\b(sahara|deserts?|sand dunes?|dunes?|beach(es)?|oceans?|seaside|coastline|palm trees?|savannah?)\b/gi;
/** Holidays that say "not Nepal" at once: an Advent calendar stood for Nepal's calendar (2026-12-28). Nepal's own New Year is tagged Nepal. */
const WESTERN_HOLIDAYS = /\b(christmas|xmas|advent|santa|halloween|easter|thanksgiving|new year'?s?( eve| day)?)\b/gi;

/**
 * True when the photo site's own words show that the picture is about something else: a climber with a "VEGAN" flag and
 * a man in a brown desert stood for lines about Everest's height (test video of 2026-12-25). Words that the video
 * itself uses are fine ("fossils from an ancient ocean").
 */
export function aboutSomethingElse(tags: string, topic: string): boolean {
  const said = topic.toLowerCase();
  const strange = (words: RegExp) => [...tags.matchAll(words)].some((m) => !said.includes(m[0].toLowerCase().replace(/(es|s)$/, "")));
  return strange(OTHER_MESSAGES) || (isNepalTopic(topic) && !isNepalTopic(tags) && (strange(NOT_NEPAL_LAND) || strange(WESTERN_HOLIDAYS)));
}

/** The search words for the free sites: add "Nepal" for Nepal videos (unless the words already say it). */
export function nepalQuery(query: string, topic: string): string {
  const q = query.trim();
  if (!isNepalTopic(topic) || /\bnepal/i.test(q)) return q;
  return `${q} Nepal`;
}

/** A small, stable number for an Unsplash id like "Dwu85P9SOIk" (ids must be numbers in our "used" sets). */
export function unsplashNumber(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return UNSPLASH_ID_OFFSET + h;
}

/* ----------------------------------------------- Unsplash ----------------------------------------------- */

export type UnsplashPhoto = {
  id: string;
  width: number;
  height: number;
  description?: string | null;
  alt_description?: string | null;
  urls: { raw: string; small?: string; regular?: string };
  links: { html: string; download_location: string };
  user: { name?: string; username?: string; links?: { html?: string } };
  tags?: { title?: string }[];
  location?: { title?: string | null; country?: string | null } | null;
};

/** What a free-site search gives back: a stock Candidate + the photo's real size + the credit. */
export type FreeCandidate = Omit<Candidate, "sharpness"> & {
  width: number;
  height: number;
  credit: string;
  /** Unsplash only: the address we must ping when we use the photo (API rule). */
  trackUrl?: string;
};

/** Turn an Unsplash search answer into candidates. `tall` = 1080x1920 Short, else 1920x1080. */
export function unsplashCandidates(results: UnsplashPhoto[], tall: boolean): FreeCandidate[] {
  const [w, h] = tall ? [1080, 1920] : [1920, 1080];
  return results
    .filter((p) => p?.id && p.urls?.raw && p.links?.download_location)
    .map((p) => {
      const name = (p.user?.name || p.user?.username || "Unknown").trim().slice(0, 60);
      // Unsplash images are served by imgix: ask for our exact size, cut around the most interesting part.
      const sep = p.urls.raw.includes("?") ? "&" : "?";
      return {
        id: unsplashNumber(p.id),
        provider: "unsplash" as const,
        kind: "image" as const,
        tags: [p.description, p.alt_description, ...(p.tags ?? []).map((t) => t.title), p.location?.title, p.location?.country].filter(Boolean).join(" "),
        duration: 0,
        rightShape: p.height > p.width === tall,
        downloadUrl: `${p.urls.raw}${sep}w=${w}&h=${h}&fit=crop&crop=entropy&fm=jpg&q=85`,
        sourceUrl: p.links.html,
        preview: p.urls.small ?? p.urls.regular,
        width: p.width,
        height: p.height,
        credit: `Photo by ${name} on Unsplash`,
        trackUrl: p.links.download_location,
      };
    });
}

/** API requests left this run (searches + download pings). A new key allows 50 an hour in total. */
let unsplashBudget: number | null = null;
let unsplashResting = false;
function budgetLeft(): number {
  if (unsplashBudget === null) {
    const n = Number(process.env.UNSPLASH_MAX_REQUESTS ?? "");
    unsplashBudget = Number.isFinite(n) && n > 0 ? Math.floor(n) : 15;
  }
  return unsplashBudget;
}
/** For tests: start a new run. */
export function resetUnsplashBudget(): void {
  unsplashBudget = null;
  unsplashResting = false;
}

async function unsplashGet(url: string): Promise<Response> {
  unsplashBudget = budgetLeft() - 1;
  const res = await fetch(url, {
    headers: { Authorization: `Client-ID ${process.env.UNSPLASH_ACCESS_KEY!.trim()}`, "Accept-Version": "v1" },
    signal: AbortSignal.timeout(20_000),
  });
  // Unsplash tells us how many requests are left this hour: stop early instead of getting errors.
  const left = Number(res.headers.get("x-ratelimit-remaining"));
  if (Number.isFinite(left) && left <= 2) unsplashResting = true;
  if (res.status === 403 || res.status === 429) unsplashResting = true;
  return res;
}

/** Search Unsplash photos. Returns [] when there is no key, the budget is used up, or it fails. */
export async function searchUnsplash(query: string, tall: boolean): Promise<FreeCandidate[]> {
  if (!freePhotoSources().unsplash || unsplashResting || budgetLeft() <= 1 || !query.trim()) return [];
  const q = new URLSearchParams({
    query: query.trim().slice(0, 100),
    per_page: "15",
    orientation: tall ? "portrait" : "landscape",
    content_filter: "high",
  });
  try {
    const res = await unsplashGet(`https://api.unsplash.com/search/photos?${q}`);
    if (!res.ok) {
      console.warn(`unsplash: search "${query}" failed (${res.status}).`);
      return [];
    }
    const data = (await res.json()) as { results?: UnsplashPhoto[] };
    return unsplashCandidates(data.results ?? [], tall);
  } catch (err) {
    console.warn(`unsplash: search "${query}" failed (${(err as Error).message}).`);
    return [];
  }
}

/** Unsplash API rule: tell Unsplash when we really use a photo. Never stops the video if it fails. */
export async function trackUnsplashUse(trackUrl: string | undefined): Promise<void> {
  if (!trackUrl || !freePhotoSources().unsplash) return;
  try {
    await unsplashGet(trackUrl);
  } catch {
    /* only statistics for the photographer: ignore */
  }
}

/* ------------------------------------------- Wikimedia Commons ------------------------------------------- */

/**
 * Wikimedia's API rules: ask one thing at a time (no parallel requests) and slow down when told.
 * 2026-12-07 test video: 24 Commons searches failed with 429 because photo + video searches
 * ran in parallel. Now every Commons API call waits its turn, at least COMMONS_GAP_MS apart,
 * and a 429 / 503 is tried once more after the wait the server asks for (at most 8 s).
 */
const COMMONS_GAP_MS = 1100;
let commonsQueue: Promise<unknown> = Promise.resolve();
let commonsLast = 0;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
export function commonsGet(url: string, gapMs = COMMONS_GAP_MS): Promise<Response> {
  const run = async () => {
    for (let attempt = 0; ; attempt++) {
      const since = Date.now() - commonsLast;
      if (since < gapMs) await wait(gapMs - since);
      commonsLast = Date.now();
      const res = await fetch(url, { headers: UA, signal: AbortSignal.timeout(20_000) });
      if ((res.status !== 429 && res.status !== 503) || attempt >= 1) return res;
      const after = Number(res.headers.get("retry-after"));
      await wait(Math.min(8000, Number.isFinite(after) && after > 0 ? after * 1000 : 3000));
    }
  };
  const next = commonsQueue.then(run, run);
  commonsQueue = next.catch(() => undefined);
  return next;
}

export type CommonsPage = {
  pageid?: number;
  title: string;
  imageinfo?: {
    thumburl?: string;
    url?: string;
    descriptionurl?: string;
    width?: number;
    height?: number;
    /** Size of `thumburl` (the file we download). */
    thumbwidth?: number;
    thumbheight?: number;
    mime?: string;
    extmetadata?: Record<string, { value?: string } | undefined>;
  }[];
};

const stripHtml = (s = "") => s.replace(/<[^>]*>/g, " ").replace(/&[a-z#0-9]+;/gi, " ").replace(/\s+/g, " ").trim();

/**
 * Is this Commons licence free for a paid video WITHOUT share-alike?
 * Yes: CC0, public domain (PD...), CC BY x.x. No: CC BY-SA, anything NC / ND, unknown licences.
 */
export function freeForVideo(licence: string): boolean {
  const l = licence.trim().toLowerCase();
  if (!l) return false;
  if (/\b(sa|nc|nd)\b|share ?alike|non-?commercial|no ?deriv/.test(l)) return false;
  return /^(cc0|public domain|pd\b|pd-|cc[ -]?by( \d(\.\d)?)?( [a-z]+)?$)/.test(l);
}

/** Wikimedia's standard thumbnail widths (other widths can be refused): pick the smallest that is big enough. */
const THUMB_STEPS = [250, 330, 500, 960, 1280, 1920, 3840];
function thumbWidth(need: number): number {
  return THUMB_STEPS.find((s) => s >= need) ?? 3840;
}

/** Turn a Commons answer into candidates: real photos only, free licence only, big enough for a video. */
export function commonsCandidates(pages: CommonsPage[], tall: boolean): FreeCandidate[] {
  const out: FreeCandidate[] = [];
  for (const p of pages) {
    const info = p.imageinfo?.[0];
    if (!info?.thumburl || !p.pageid) continue;
    if (!/\.(jpe?g|png|webp)$/i.test(p.title)) continue; // no drawings (svg), documents or videos
    const width = info.width ?? 0;
    const height = info.height ?? 0;
    if (Math.max(width, height) < 1000) continue; // too small: blurry in a video
    const meta = info.extmetadata ?? {};
    if (/true/i.test(meta.NonFree?.value ?? "")) continue;
    const licence = stripHtml(meta.LicenseShortName?.value);
    if (!freeForVideo(licence)) continue;
    const author = stripHtml(meta.Artist?.value).slice(0, 60) || "Unknown author";
    const name = p.title.replace(/^File:/i, "").replace(/\.[a-z]+$/i, "").replace(/[_-]+/g, " ");
    out.push({
      id: COMMONS_ID_OFFSET + p.pageid,
      provider: "commons",
      kind: "image",
      tags: `${name} ${stripHtml(meta.ImageDescription?.value).slice(0, 300)} ${stripHtml(meta.Categories?.value).replace(/\|/g, " ")}`,
      duration: 0,
      rightShape: height > width === tall,
      downloadUrl: info.thumburl,
      sourceUrl: info.descriptionurl ?? `https://commons.wikimedia.org/wiki/${encodeURIComponent(p.title)}`,
      // A small picture for the picture check (a standard Wikimedia size).
      // (thumb addresses look like .../1920px-Name.jpg?utm_source=..., checked 2026-12-07)
      preview: info.thumburl.replace(/\/\d+px-([^/?]+)(\?.*)?$/, "/500px-$1"),
      // The size of the file we really download (it decides how sharp it looks).
      // (when the photo is smaller than asked, Commons sends the original but still says the asked size)
      width: Math.min(info.thumbwidth ?? width, width),
      height: Math.min(info.thumbheight ?? height, height),
      credit: `Photo: ${author}, ${licence}, Wikimedia Commons`,
    });
  }
  return out;
}

/** Commons answered, but its search is overloaded: that is NOT "no photos exist". */
export class CommonsBusyError extends Error {}
const COMMONS_BUSY = /too-busy|ratelimited|maxlag|readonly/i;
const COMMONS_BUSY_WAITS_MS = [2500, 5000];
/** Searches in a row that stayed busy. After 3 we stop waiting, so a bad night never adds many minutes. */
let commonsBusyStreak = 0;
/** For tests: start a new run. */
export function resetCommons(): void {
  commonsBusyStreak = 0;
  subjectCache.clear();
}

/**
 * One Commons API answer. The API reports an overloaded search as HTTP 200 with an "error" inside
 * ("cirrussearch-too-busy-error"). Until 2026-12-25 that was read as "0 photos", without a word in the log: the
 * Himalayan tahr video had no tahr, although Commons has many free photos of it.
 */
export async function commonsJson<T>(params: Record<string, string>, waits = COMMONS_BUSY_WAITS_MS): Promise<T> {
  const url = `https://commons.wikimedia.org/w/api.php?${new URLSearchParams({ format: "json", origin: "*", ...params })}`;
  const isSearch = params.generator === "search";
  for (let attempt = 0; ; attempt++) {
    const res = await commonsGet(url);
    if (!res.ok) throw new Error(String(res.status));
    const data = (await res.json()) as T & { error?: { code?: string; info?: string } };
    if (!data.error) {
      if (isSearch) commonsBusyStreak = 0;
      return data;
    }
    const code = data.error.code ?? "unknown error";
    if (!COMMONS_BUSY.test(code)) throw new Error(code);
    if (attempt >= waits.length || (isSearch && commonsBusyStreak >= 3)) {
      if (isSearch) commonsBusyStreak++;
      throw new CommonsBusyError(`busy: ${code}`);
    }
    await wait(waits[attempt]!);
  }
}

/** What we ask Commons about every photo. 1920 wide for both shapes: a landscape photo is then ~1280 high, sharp enough in a tall Short too. */
const PHOTO_INFO = {
  action: "query",
  prop: "imageinfo",
  iiprop: "url|size|extmetadata",
  iiextmetadatafilter: "LicenseShortName|Artist|ImageDescription|Categories|NonFree",
  iiurlwidth: String(thumbWidth(1920)),
};
type PhotoAnswer = { query?: { pages?: Record<string, CommonsPage> } };
const pagesOf = (d: PhotoAnswer) => Object.values(d.query?.pages ?? {});

/** Most photos on Commons are share-alike (not free for us), so 50 results are read, not 20. */
const photoSearch = (query: string) =>
  commonsJson<PhotoAnswer>({ ...PHOTO_INFO, generator: "search", gsrsearch: `${query.trim().slice(0, 100)} filetype:bitmap`, gsrnamespace: "6", gsrlimit: "50" }).then(pagesOf);

/* ---- The subject's own photos ---- */

export type SubjectPhotos = { photos: FreeCandidate[]; /** false = a request failed, so "none found" proves nothing. */ sure: boolean };
const subjectCache = new Map<string, Promise<SubjectPhotos>>();

/**
 * Free photos of the subject itself ("Himalayan tahr"), without scene words and without "Nepal": long searches found
 * nothing. It also reads the subject's category and the files whose name starts with it; these two do not use the
 * overloaded search. Asked once per subject and run (4 small requests, no key, no AI).
 */
export function commonsSubjectPhotos(subject: string, tall: boolean): Promise<SubjectPhotos> {
  const name = subject.replace(/^(the|a|an)\s+/i, "").replace(/\s+/g, " ").trim().slice(0, 80);
  if (!freePhotoSources().commons || !name) return Promise.resolve({ photos: [], sure: false });
  const key = `${tall}:${name.toLowerCase()}`;
  let job = subjectCache.get(key);
  if (!job) subjectCache.set(key, (job = readSubjectPhotos(name, tall)));
  return job;
}

async function readSubjectPhotos(name: string, tall: boolean): Promise<SubjectPhotos> {
  const first = name[0]!.toUpperCase() + name.slice(1);
  const titled = name.replace(/(^|\s)\p{L}/gu, (c) => c.toUpperCase()); // file names are case-sensitive: "Himalayan Tahr of Kedarnath.jpg"
  const byName = (prefix: string) => commonsJson<PhotoAnswer>({ ...PHOTO_INFO, generator: "allimages", gaiprefix: prefix.replace(/ /g, "_"), gailimit: "50" }).then(pagesOf);
  const jobs = [
    () => photoSearch(name),
    () => commonsJson<PhotoAnswer>({ ...PHOTO_INFO, generator: "categorymembers", gcmtitle: `Category:${first}`, gcmtype: "file", gcmlimit: "50" }).then(pagesOf),
    () => byName(first),
    ...(titled !== first ? [() => byName(titled)] : []),
  ];
  const found = new Map<number, FreeCandidate>();
  let sure = true;
  for (const job of jobs) {
    try {
      for (const c of commonsCandidates(await job(), tall)) if (!found.has(c.id)) found.set(c.id, c);
    } catch (err) {
      sure = false;
      console.warn(`commons: photos of "${name}": one list failed (${(err as Error).message}).`);
    }
  }
  console.log(`commons: ${found.size} free photo(s) of "${name}"${sure ? "" : " (not every list answered)"}.`);
  return { photos: [...found.values()], sure };
}

/** The words that name the subject, without place words: "Himalayan tahr" -> tahr. "Fossils of Mustang" -> fossils. */
function subjectNameWords(subject: string): string[] {
  const words = (t: string) => t.toLowerCase().replace(/['’]s\b/g, "").match(/[\p{L}\p{M}\p{N}]+/gu)?.filter((w) => w.length > 2 && !/^(the|and|for|with)$/.test(w)) ?? [];
  const main = words(subject.split(/\s+(?:of|in|at|on|from|near)\s+/i)[0]!);
  const own = main.filter((w) => !NEPAL_WORDS.test(w));
  return own.length ? own : words(subject);
}
const singular = (w: string) => (w.length > 3 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w);

/** Things that look different in every country. Only the last word of a subject is compared with this. */
const EVERY_COUNTRY_HAS = /^(calendar|clock|map|book|script|alphabet|language|festival|food|dish|dress|clothe|costume|hat|cap|flag|currency|coin|money|passport|wedding)$/;
const NEPAL_TAG = /\bnepal(i|ese)?\b/i;

/**
 * Do the photo site's own words name the subject? Its last word ("tahr", "airport") or at least half of its words.
 * "Himalayan" alone is not enough: hikers in the Himalaya passed the AI check as a Himalayan tahr (2026-12-25).
 */
export function tagsNameSubject(tags: string, subject: string): boolean {
  const want = subjectNameWords(subject).map(singular);
  if (!want.length) return false;
  const have = new Set((tags.toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? []).map(singular));
  // "Advent calendar" is no picture of Nepal's calendar: a thing every country has needs one more word of the subject, or Nepal.
  if (EVERY_COUNTRY_HAS.test(want.at(-1)!)) return have.has(want.at(-1)!) && (NEPAL_TAG.test(tags) || want.slice(0, -1).some((w) => have.has(w)));
  return have.has(want.at(-1)!) || want.filter((w) => have.has(w)).length / want.length >= 0.5;
}

/** Search Wikimedia Commons photos. Returns [] when it fails (never stops the video). */
export async function searchCommons(query: string, tall: boolean): Promise<FreeCandidate[]> {
  if (!freePhotoSources().commons || !query.trim()) return [];
  try {
    return commonsCandidates(await photoSearch(query), tall);
  } catch (err) {
    console.warn(`commons: search "${query}" failed (${(err as Error).message}).`);
    return [];
  }
}

/** Download with the polite user agent Wikimedia asks for. */
export const FREE_PHOTO_HEADERS = UA;

/* --------------------------------------- Wikimedia Commons VIDEOS --------------------------------------- */

/**
 * A Commons video page (prop=videoinfo). Checked 2026-12-07 in a browser: videoinfo gives
 * duration, width/height, thumburl (a still frame, for the picture check), extmetadata and
 * "derivatives": ready-made smaller copies like ".../Name.webm.1080p.vp9.webm".
 */
export type CommonsVideoPage = {
  pageid?: number;
  title: string;
  videoinfo?: {
    width?: number;
    height?: number;
    duration?: number;
    thumburl?: string;
    descriptionurl?: string;
    mediatype?: string;
    extmetadata?: Record<string, { value?: string } | undefined>;
    derivatives?: { src: string; type?: string; transcodekey?: string; width?: number; height?: number }[];
  }[];
};

/** The best copy to download: a VP9 WebM, sharp enough (short side 480+), never bigger than 1080p. */
export function pickDerivative(d: NonNullable<NonNullable<CommonsVideoPage["videoinfo"]>[number]["derivatives"]>) {
  const short = (x: { width?: number; height?: number }) => Math.min(x.width ?? 0, x.height ?? 0);
  return d
    .filter((x) => /\.webm$/i.test(x.src) && /vp9|vp8/i.test(`${x.type ?? ""} ${x.transcodekey ?? ""}`))
    .filter((x) => short(x) >= 480 && short(x) <= 1080)
    .sort((a, b) => short(b) - short(a))[0];
}

/** Turn a Commons video answer into clip candidates (free licence only, 3-120 s long). */
export function commonsVideoCandidates(pages: CommonsVideoPage[], tall: boolean): FreeCandidate[] {
  const out: FreeCandidate[] = [];
  for (const p of pages) {
    const info = p.videoinfo?.[0];
    if (!info || !p.pageid || (info.mediatype && info.mediatype !== "VIDEO")) continue;
    const duration = info.duration ?? 0;
    if (duration < 3 || duration > 120) continue; // too short to use, or a long film (big download)
    const meta = info.extmetadata ?? {};
    if (/true/i.test(meta.NonFree?.value ?? "")) continue;
    const licence = stripHtml(meta.LicenseShortName?.value);
    if (!freeForVideo(licence)) continue;
    const copy = pickDerivative(info.derivatives ?? []);
    if (!copy || !info.thumburl) continue;
    const author = stripHtml(meta.Artist?.value).slice(0, 60) || "Unknown author";
    const name = p.title.replace(/^File:/i, "").replace(/\.[a-z0-9]+$/i, "").replace(/[_-]+/g, " ");
    out.push({
      id: COMMONS_ID_OFFSET + p.pageid,
      provider: "commons",
      kind: "video",
      tags: `${name} ${stripHtml(meta.ImageDescription?.value).slice(0, 300)} ${stripHtml(meta.Categories?.value).replace(/\|/g, " ")}`,
      duration,
      rightShape: (info.height ?? 0) > (info.width ?? 0) === tall,
      downloadUrl: copy.src,
      sourceUrl: info.descriptionurl ?? `https://commons.wikimedia.org/wiki/${encodeURIComponent(p.title)}`,
      preview: info.thumburl,
      width: copy.width ?? 0,
      height: copy.height ?? 0,
      credit: `Video: ${author}, ${licence}, Wikimedia Commons`,
    });
  }
  return out;
}

/** Search Wikimedia Commons videos. Returns [] when it fails (never stops the video). */
export async function searchCommonsVideos(query: string, tall: boolean): Promise<FreeCandidate[]> {
  if (!freePhotoSources().commons || !query.trim()) return [];
  try {
    const data = await commonsJson<{ query?: { pages?: Record<string, CommonsVideoPage> } }>({
      action: "query",
      generator: "search",
      gsrsearch: `${query.trim().slice(0, 100)} filetype:video`,
      gsrnamespace: "6",
      gsrlimit: "15",
      prop: "videoinfo",
      viprop: "url|size|mediatype|derivatives|extmetadata",
      viextmetadatafilter: "LicenseShortName|Artist|ImageDescription|Categories|NonFree",
      viurlwidth: "500",
    });
    return commonsVideoCandidates(Object.values(data.query?.pages ?? {}), tall);
  } catch (err) {
    console.warn(`commons: video search "${query}" failed (${(err as Error).message}).`);
    return [];
  }
}
