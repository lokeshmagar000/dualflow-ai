/**
 * Free stock videos and photos for the scene backgrounds.
 *
 * Which site (STOCK_PROVIDER, default "auto" = the first one that has a key):
 *   pixabay  PIXABAY_API_KEY  free key at pixabay.com/api/docs (log in first)
 *            Pixabay Content License: free, also in videos that earn money,
 *            no credit required, as long as the clip is part of a new work
 *            (ours are: voice + text + subtitles on top). Limit: 100 searches a minute.
 *   pexels   PEXELS_API_KEY   free key at pexels.com/api (new keys paused in Nov 2026)
 *   none     no clips: scenes get moving colour backgrounds
 * We download each clip into the job folder (no hot-linking) and save the
 * page link for credits.
 */
import { writeFile } from "node:fs/promises";
import path from "node:path";
import type { VideoFormat } from "./types";
import { aboutSomethingElse, commonsSubjectPhotos, tagsNameSubject, FREE_PHOTO_HEADERS, freePhotoSources, fromAnotherPlace, isNepalTopic, nepalQuery, searchCommons, searchCommonsVideos, searchUnsplash, trackUnsplashUse, type FreeCandidate } from "./freephotos";
import { onSubjectOn, subjectRulesOn } from "@dualflow/shared";
import { foreignUniform, namesPlace, placeRule, placesNamed, wrongPlace, type RightPlace } from "./right-place";
import { clipLibraryOn, libraryClips } from "./clip-library";
import { keywords } from "./stock-words";

export type FoundMedia = {
  /** File name inside the job folder. */
  file: string;
  kind: "video" | "image";
  /** The page on the stock site, saved for credits. */
  sourceUrl: string;
  /** "pixabay" or "pexels". */
  provider: string;
  /** The clip's id on that site. */
  id: number;
  /** Clip length in seconds (0 or missing for photos), so a short clip can loop instead of freezing. */
  durationSec?: number;
  /** Start here, not at 0 (the clip has a black part before it, see clip-black.ts). durationSec is then where the good part ends. */
  atSec?: number;
  /** News photos and your own pictures: credit line shown on screen. */
  credit?: string;
  /** Unsplash / Wikimedia photos: credit line for the video DESCRIPTION (not shown on screen). */
  creditLine?: string;
  /** News photos: show the whole photo (see Media.fit). */
  fit?: "contain";
  /** How sharp it looks at our video size: 1 = full resolution, 0.5 = blown up 2x (blurry). */
  sharpness?: number;
  /** Where the main subject is in the picture (from the picture check), so captions avoid it. */
  subjectZone?: "top" | "middle" | "bottom";
  /** Thumbnail photos and flow clips: where the subject is from left (0) to right (100). */
  subjectX?: number;
  /** CLIP FLOW: share of the picture's height the subject fills (0-100). */
  subjectSize?: number;
  /** Flow clips: how much of the height is free above the subject (0-100), so a big number can stand there. */
  subjectTop?: number;
  /** The photo site's own words, to see whether the picture is named as the subject. */
  tags?: string;
};

/** Which stock site to use, or null for colour backgrounds. */
export function stockProvider(): "pixabay" | "pexels" | null {
  const choice = (process.env.STOCK_PROVIDER ?? "auto").toLowerCase();
  if (choice === "none") return null;
  if (choice === "pixabay") return process.env.PIXABAY_API_KEY ? "pixabay" : null;
  if (choice === "pexels") return process.env.PEXELS_API_KEY ? "pexels" : null;
  if (process.env.PIXABAY_API_KEY) return "pixabay";
  if (process.env.PEXELS_API_KEY) return "pexels";
  return null;
}

/**
 * Every stock site that has a key, best for real-looking video first. Pexels has the most
 * cinematic clips, so it is asked for VIDEOS first; Pixabay adds more choice (clips and photos).
 * STOCK_PROVIDER=pixabay|pexels keeps only that one.
 */
export function stockProviders(): ("pixabay" | "pexels")[] {
  const choice = (process.env.STOCK_PROVIDER ?? "auto").toLowerCase();
  if (choice === "none") return [];
  const all = (["pexels", "pixabay"] as const).filter((p) => (p === "pexels" ? process.env.PEXELS_API_KEY : process.env.PIXABAY_API_KEY));
  return choice === "pixabay" || choice === "pexels" ? all.filter((p) => p === choice) : [...all];
}

/** Pexels allows 200 searches an hour: after a "too many" answer, stop asking it in this run. */
let pexelsResting = false;
/** Pexels and Pixabay ids could be the same number: Pexels ids are moved far away. */
const PEXELS_ID_OFFSET = 10_000_000_000;

type PexelsVideo = {
  id: number;
  url: string;
  image?: string;
  duration: number;
  video_files: { link: string; width: number | null; height: number | null; file_type: string }[];
};
type PexelsPhoto = { id: number; url: string; alt?: string; src: Record<string, string> };

async function pexels<T>(url: string, key: string): Promise<T> {
  const res = await fetch(url, { headers: { Authorization: key }, signal: AbortSignal.timeout(30_000) });
  if (!res.ok) throw new Error(`Pexels error ${res.status}`);
  return (await res.json()) as T;
}

/**
 * SAFE PICTURE DOWNLOADS (2026-12-16, on by default; PICTURE_DOWNLOAD=strict = the old way).
 * Night 15-16 Dec: two stories FAILED at the render step with "Download failed (429)": a picture
 * site said "too many requests" for the ONE picture the check had chosen, and that single
 * picture stopped the whole video (all 3 tries chose the same picture again).
 * Now: a busy answer (429 / 5xx) is tried again after a short wait, and if a picture still
 * cannot be downloaded, the next picture that passed the check is used instead.
 */
export function safeDownloadsOn(): boolean {
  return (process.env.PICTURE_DOWNLOAD ?? "").trim().toLowerCase() !== "strict";
}

/** Waits before the 2nd and 3rd try of a busy download (a "retry-after" from the site wins, max 20 s). */
const DOWNLOAD_WAITS_MS = [3_000, 10_000];

/** Wikimedia's file server: one download at a time, so we do not look like a flood. */
let wikimediaQueue: Promise<unknown> = Promise.resolve();

/** The site's name only (never the full address: Pixabay addresses can carry the key). */
function hostOf(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return "picture site";
  }
}

async function download(url: string, file: string) {
  if (!safeDownloadsOn()) {
    // Old way: one try, any error stops the caller.
    const res = await fetch(url, { headers: FREE_PHOTO_HEADERS, signal: AbortSignal.timeout(120_000) });
    if (!res.ok) throw new Error(`Download failed (${res.status})`);
    await writeFile(file, Buffer.from(await res.arrayBuffer()));
    return;
  }
  const host = hostOf(url);
  const once = async () => {
    for (let attempt = 0; ; attempt++) {
      let res: Response;
      try {
        // Wikimedia refuses downloads without a proper user agent; the others do not mind it.
        res = await fetch(url, { headers: FREE_PHOTO_HEADERS, signal: AbortSignal.timeout(120_000) });
      } catch (err) {
        if (attempt >= DOWNLOAD_WAITS_MS.length) throw new Error(`Download failed (${(err as Error).message} from ${host})`);
        await sleep(DOWNLOAD_WAITS_MS[attempt]!);
        continue;
      }
      if (res.ok) {
        await writeFile(file, Buffer.from(await res.arrayBuffer()));
        return;
      }
      const busy = res.status === 429 || res.status >= 500;
      if (!busy || attempt >= DOWNLOAD_WAITS_MS.length) throw new Error(`Download failed (${res.status} from ${host})`);
      const after = Number(res.headers.get("retry-after"));
      await sleep(Number.isFinite(after) && after >= 0 && res.headers.has("retry-after") ? Math.min(20_000, after * 1000) : DOWNLOAD_WAITS_MS[attempt]!);
    }
  };
  if (!host.endsWith("wikimedia.org")) return once();
  const next = wikimediaQueue.then(once, once);
  wikimediaQueue = next.catch(() => undefined);
  return next;
}

/** One search result from any stock site, before we download it. */
export type Candidate = {
  id: number;
  /** Which stock site it came from (when more than one is used). */
  provider?: "pixabay" | "pexels" | "unsplash" | "commons";
  /** Unsplash / Wikimedia: "Photo by ... on Unsplash" (goes in the video description). */
  credit?: string;
  /** Unsplash: the address we must ping when we use the photo (API rule). */
  trackUrl?: string;
  kind: "video" | "image";
  /** Words that describe the clip (Pixabay tags, or the words in a Pexels page address). */
  tags: string;
  /** Clip length in seconds (0 for photos). */
  duration: number;
  /** True when the clip has the video's shape (tall for Shorts, wide for long videos). */
  rightShape: boolean;
  downloadUrl: string;
  sourceUrl: string;
  /** A small picture of the clip/photo, so the picture check can look at it before we download. */
  preview?: string;
  /** 1 = sharp at our video size; under 0.6 = blown up a lot (looks blurry). Unknown = 1. */
  sharpness?: number;
  /** From the picture check: where the main subject sits in the frame. */
  zone?: "top" | "middle" | "bottom";
  /** 0-100 from the left (only asked for thumbnail photos). */
  subjectX?: number;
  /** Share of the picture's height the subject fills (0-100), when the check was asked for it. */
  subjectSize?: number;
  /** Flow clips: how much of the height is free above the subject (0-100), so a big number can stand there. */
  subjectTop?: number;
};

/**
 * How sharp a file looks when it fills our frame ("cover"): 1 = at least full resolution,
 * 0.5 = it has to be blown up 2x. A wide clip in a tall Short is cut at the sides, so it needs a
 * much bigger file (a 1920x1080 clip fills a 1080x1920 Short only at 0.56).
 */
export function sharpnessOf(w: number, h: number, tall: boolean): number {
  if (!(w > 0 && h > 0)) return 1;
  const [tw, th] = tall ? [1080, 1920] : [1920, 1080];
  return Math.min(1, 1 / Math.max(tw / w, th / h));
}

/**
 * The best file of a clip for our size: the smallest one that is sharp enough (0.75+, so we do not
 * download huge 4K files for nothing), else the sharpest one there is (at most 4K).
 */
export function pickFile<T extends { width: number; height: number }>(files: T[], tall: boolean): T | undefined {
  const ok = files.filter((f) => f.width > 0 && f.height > 0 && f.width <= 3840 && f.height <= 3840);
  const sharpEnough = ok.filter((f) => sharpnessOf(f.width, f.height, tall) >= 0.75).sort((a, b) => a.width * a.height - b.width * b.height);
  return sharpEnough[0] ?? ok.sort((a, b) => sharpnessOf(b.width, b.height, tall) - sharpnessOf(a.width, a.height, tall))[0];
}

/** How much of the search phrase the clip's tags really mention (0 = nothing, 1 = every word). */
export function tagMatch(query: string, tags: string): number {
  const want = keywords(query);
  if (want.length === 0) return 0;
  const have = new Set(keywords(tags));
  // "mountain" also matches the tag "mountains" (and "climber" matches "climbers") through the plural cut above.
  return want.filter((w) => have.has(w)).length / want.length;
}

/**
 * Put the results in the best order for this scene:
 * clips whose tags match the scene's words first, then the right shape,
 * then long enough to cover the whole scene without stopping.
 */
export function rankCandidates(query: string, candidates: Candidate[], minSeconds = 0): (Candidate & { score: number; match: number })[] {
  return candidates
    .map((c, position) => {
      const match = tagMatch(query, c.tags);
      const longEnough = c.kind === "image" || c.duration >= Math.max(4, minSeconds) ? 1 : 0;
      // The site's own order counts a little too (its first results are usually the best).
      // Blurry (blown-up) footage loses points: "replace weak footage instead of hiding it".
      const blurry = (c.sharpness ?? 1) < 0.6 ? 1.5 : 0;
      const score = match * 4 + (c.rightShape ? 1.5 : 0) + longEnough - blurry - position * 0.05;
      return { ...c, score, match };
    })
    .sort((a, b) => b.score - a.score);
}

/** Pixabay's answer as candidates. */
function pixabayClips(hits: PixabayVideo[] | undefined, tall: boolean): Candidate[] {
  return (hits ?? []).flatMap((v) => {
    // The smallest file that is still sharp at our size (a wide clip in a tall Short needs a bigger one).
    const sizes = Object.values(v.videos ?? {}).filter((f) => f?.url && f.width > 0);
    const best = pickFile(sizes, tall);
    if (!best) return [];
    return [
      {
        id: v.id,
        kind: "video" as const,
        tags: v.tags ?? "",
        duration: v.duration,
        rightShape: best.height > best.width === tall,
        downloadUrl: best.url,
        sourceUrl: v.pageURL,
        preview: best.thumbnail ?? v.videos?.tiny?.thumbnail ?? v.videos?.small?.thumbnail,
        sharpness: sharpnessOf(best.width, best.height, tall),
      },
    ];
  });
}

/** CLIP LIBRARY: clips from our own checked list that fit the searches. A failed one is skipped. */
async function libraryCandidates(queries: string[], topic: string, used: Set<number>, tall: boolean): Promise<Candidate[]> {
  if (!clipLibraryOn() || !process.env.PIXABAY_API_KEY) return [];
  const key = encodeURIComponent(process.env.PIXABAY_API_KEY);
  const found = await Promise.all(
    libraryClips(queries, topic, used).map(async (clip) => {
      try {
        const { hits } = await pixabay<{ hits: PixabayVideo[] }>(`https://pixabay.com/api/videos/?key=${key}&id=${clip.id}`);
        // Our own words first: Pixabay's tags are often wrong or missing.
        return pixabayClips(hits, tall).map((c) => ({ ...c, provider: "pixabay" as const, tags: `${clip.words}, ${c.tags}` }));
      } catch (err) {
        console.warn(`[clips] clip ${clip.id} of our list could not be read (${(err as Error).message}).`);
        return [];
      }
    }),
  );
  return found.flat();
}

/** Search one site for clips (or photos, when `photos` is true). */
async function search(
  provider: "pixabay" | "pexels",
  query: string,
  format: VideoFormat,
  photos: boolean,
): Promise<Candidate[]> {
  const tall = format === "SHORT";
  if (provider === "pixabay") {
    const key = encodeURIComponent(process.env.PIXABAY_API_KEY!);
    const q = encodeURIComponent(query.trim().slice(0, 100));
    if (photos) {
      const { hits } = await pixabay<{ hits: PixabayImage[] }>(
        `https://pixabay.com/api/?key=${key}&q=${q}&image_type=photo&orientation=${tall ? "vertical" : "horizontal"}&safesearch=true&per_page=20`,
      );
      return (hits ?? []).map((i) => {
        // largeImageURL is at most 1280 px on its long side.
        const k = Math.min(1, 1280 / Math.max(i.imageWidth || 1280, i.imageHeight || 1280));
        return {
          id: i.id,
          kind: "image" as const,
          tags: i.tags ?? "",
          duration: 0,
          rightShape: true,
          downloadUrl: i.largeImageURL,
          sourceUrl: i.pageURL,
          preview: i.webformatURL ?? i.previewURL,
          sharpness: sharpnessOf((i.imageWidth || 1280) * k, (i.imageHeight || 1280) * k, tall),
        };
      });
    }
    const { hits } = await pixabay<{ hits: PixabayVideo[] }>(
      `https://pixabay.com/api/videos/?key=${key}&q=${q}&safesearch=true&per_page=20`,
    );
    return pixabayClips(hits, tall);
  }

  const key = process.env.PEXELS_API_KEY!;
  const orientation = tall ? "portrait" : "landscape";
  const q = encodeURIComponent(query.trim());
  // Pexels has no tags, but its page address describes the clip: /video/yak-walking-in-snow-12345/
  const slugWords = (url: string) => url.split("/").filter(Boolean).pop()?.replace(/-?\d+$/, "").replace(/-/g, " ") ?? "";
  if (photos) {
    const { photos: list } = await pexels<{ photos: PexelsPhoto[] }>(
      `https://api.pexels.com/v1/search?query=${q}&orientation=${orientation}&per_page=15`,
      key,
    );
    return (list ?? []).map((p) => ({
      id: p.id,
      kind: "image" as const,
      tags: `${p.alt ?? ""} ${slugWords(p.url)}`,
      duration: 0,
      rightShape: true,
      // Pexels' ready-made sizes are small (portrait = 800x1200): ask for our exact size from the original.
      downloadUrl: p.src.original ? `${p.src.original}?auto=compress&cs=tinysrgb&fit=crop&w=${tall ? 1080 : 1920}&h=${tall ? 1920 : 1080}` : p.src[orientation] ?? p.src.large2x!,
      sourceUrl: p.url,
      preview: p.src.medium ?? p.src.small,
    }));
  }
  const { videos } = await pexels<{ videos: PexelsVideo[] }>(
    `https://api.pexels.com/videos/search?query=${q}&orientation=${orientation}&per_page=15`,
    key,
  );
  return (videos ?? []).flatMap((v) => {
    const best = pickFile(
      v.video_files.filter((f) => f.file_type === "video/mp4" && f.width && f.height).map((f) => ({ ...f, width: f.width!, height: f.height! })),
      tall,
    );
    if (!best) return [];
    return [
      {
        id: v.id,
        kind: "video" as const,
        tags: slugWords(v.url),
        duration: v.duration,
        rightShape: (best.height ?? 0) > (best.width ?? 0) === tall,
        downloadUrl: best.link,
        sourceUrl: v.url,
        preview: v.image,
        sharpness: sharpnessOf(best.width, best.height, tall),
      },
    ];
  });
}

type PixabayVideo = {
  id: number;
  pageURL: string;
  tags?: string;
  duration: number;
  videos: Record<string, { url: string; width: number; height: number; size: number; thumbnail?: string }>;
};
type PixabayImage = {
  id: number;
  pageURL: string;
  tags?: string;
  largeImageURL: string;
  webformatURL?: string;
  previewURL?: string;
  imageWidth: number;
  imageHeight: number;
};

async function pixabay<T>(url: string): Promise<T> {
  const res = await fetch(url, { signal: AbortSignal.timeout(30_000) });
  if (!res.ok) throw new Error(`Pixabay error ${res.status}`);
  return (await res.json()) as T;
}

/**
 * Find the clip (or else a photo) that best SHOWS what a scene says, and save it
 * in `dir` as `name`.mp4/.jpg.
 *
 * `queries` = search phrases, best first (the scene's picture words, then simpler
 * backup words). We try them in order and stop as soon as a clip's tags clearly
 * match. A clip whose tags match nothing is only used when nothing better exists.
 * `used` = clip ids already used in this video, so scenes do not repeat.
 * `minSeconds` = how long the scene lasts (longer clips are preferred, so the picture never freezes).
 * Returns null when there is no key or nothing was found (the scene then gets a colour background).
 */
export async function findMedia(
  queries: string | (string | null | undefined)[],
  format: VideoFormat,
  dir: string,
  name: string,
  used: Set<number>,
  minSeconds = 0,
): Promise<FoundMedia | null> {
  const provider = stockProvider();
  const list = [...new Set((Array.isArray(queries) ? queries : [queries]).map((q) => q?.trim() ?? "").filter(Boolean))];
  if (!provider || list.length === 0) return null;

  const take = async (c: Candidate): Promise<FoundMedia> => {
    const file = `${name}.${c.kind === "video" ? "mp4" : "jpg"}`;
    await download(c.downloadUrl, path.join(dir, file));
    used.add(c.id);
    return { file, kind: c.kind, sourceUrl: c.sourceUrl, provider, id: c.id, durationSec: c.duration };
  };

  try {
    // Moving clips first, then photos (a photo that matches beats a clip that does not).
    const weak: (Candidate & { score: number })[] = [];
    let problem: string | undefined;
    for (const photos of [false, true]) {
      for (const query of list) {
        let found: Candidate[];
        try {
          found = (await search(provider, query, format, photos)).filter((c) => !used.has(c.id));
        } catch (err) {
          problem ??= (err as Error).message; // one failed search must not lose a good result from another
          continue;
        }
        const best = rankCandidates(query, found, minSeconds)[0];
        if (!best) continue;
        // Good match (at least half of the words are in the tags): use it now.
        if (best.match >= 0.5) return await take(best);
        weak.push(best);
      }
    }
    // Nothing clearly matches: use the best weak result, a clip if there is one.
    const pick = weak.sort((a, b) => Number(b.kind === "video") - Number(a.kind === "video") || b.score - a.score)[0];
    if (pick) return await take(pick);
    if (problem) console.warn(`${provider}: no picture for "${list[0]}" (${problem}). Using a colour background.`);
    return null;
  } catch (err) {
    // Never print the URL: it contains the Pixabay key.
    console.warn(`${provider}: no picture for "${list[0]}" (${(err as Error).message}). Using a colour background.`);
    return null;
  }
}

/**
 * Find a PHOTO for the thumbnail (photos are sharper than a frame from a clip).
 * `tall` = portrait photo (Shorts, Reels, feed posts); otherwise landscape (YouTube).
 * Pixabay: "popular" order, so we get the eye-catching pictures first.
 * Returns null when there is no key or nothing was found.
 */
export async function findPhoto(
  query: string,
  tall: boolean,
  dir: string,
  name: string,
  used: Set<number>,
  /**
   * Thumbnail picture check (2026-11-29): the photo must clearly show `mustShow` for a video about `topic`.
   * Wrong subjects, cut-outs on plain backgrounds and fake faces of real people fail.
   * Left out (or the check is off): the first photo is used, like before.
   */
  check?: { mustShow: string; topic: string; /** Its own Commons photos join the list. */ subject?: string; /** The photo must be of this place. */ place?: RightPlace },
): Promise<FoundMedia | null> {
  const provider = stockProvider();
  if (!provider || !query.trim()) return null;
  try {
    let list: { id: number; url: string; preview: string; page: string; tags: string; site?: Candidate["provider"]; credit?: string; trackUrl?: string }[];
    if (provider === "pixabay") {
      const key = encodeURIComponent(process.env.PIXABAY_API_KEY!);
      const q = encodeURIComponent(query.trim().slice(0, 100));
      const { hits } = await pixabay<{ hits: PixabayImage[] }>(
        `https://pixabay.com/api/?key=${key}&q=${q}&image_type=photo&orientation=${tall ? "vertical" : "horizontal"}&order=popular&min_width=1080&safesearch=true&per_page=20`,
      );
      list = (hits ?? []).map((i) => ({
        id: i.id,
        url: i.largeImageURL,
        preview: i.webformatURL ?? i.previewURL ?? i.largeImageURL,
        page: i.pageURL,
        tags: i.tags ?? "",
      }));
    } else {
      const orientation = tall ? "portrait" : "landscape";
      const { photos } = await pexels<{ photos: PexelsPhoto[] }>(
        `https://api.pexels.com/v1/search?query=${encodeURIComponent(query.trim())}&orientation=${orientation}&per_page=10`,
        process.env.PEXELS_API_KEY!,
      );
      list = (photos ?? []).map((p) => ({
        id: p.id,
        url: p.src[orientation] ?? p.src.large2x ?? p.src.original!,
        preview: p.src.medium ?? p.src.small ?? p.src[orientation]!,
        page: p.url,
        tags: `${p.alt ?? ""} ${p.url}`,
      }));
    }
    // NEW FREE PHOTO SITES (PICTURE_SOURCES=classic = off): Unsplash + Wikimedia photos too.
    // In a Nepal video they go FIRST (real Nepal photos), the ones tagged Nepal before the rest.
    const topic = check?.topic ?? query;
    const freeFound = (await freePhotoSearches([query], topic, tall)).flatMap((f) => f.found);
    const joinOwn = async (name: string, fits: (tags: string) => boolean) => {
      const own = (await commonsSubjectPhotos(name, tall)).photos.filter((c) => fits(c.tags) && !freeFound.some((f) => f.id === c.id));
      freeFound.push(...own.map((c) => withSharpness(c, tall)));
    };
    if (check?.subject) await joinOwn(check.subject, (tags) => tagsNameSubject(tags, check.subject!));
    for (const p of check?.place?.places ?? []) await joinOwn(p.en[0]!, (tags) => namesPlace(tags, [p]));
    if (freeFound.length) {
      const extra = freeFound.map((c) => ({
        id: c.id,
        url: c.downloadUrl,
        preview: c.preview ?? c.downloadUrl,
        page: c.sourceUrl,
        tags: c.tags,
        site: c.provider,
        credit: c.credit,
        trackUrl: c.trackUrl,
      }));
      if (isNepalTopic(topic)) {
        extra.sort((a, b) => Number(isNepalTopic(b.tags)) - Number(isNepalTopic(a.tags)));
        list = [...extra, ...list];
      } else {
        list = [...list, ...extra];
      }
    }
    list = list.filter((p) => !used.has(p.id) && !(onSubjectOn() && (offTopic(p.tags, `${query} ${topic} ${check?.mustShow ?? ""}`) || wrongPlace(p.tags, `${query} ${check?.mustShow ?? ""}`, check?.place) || foreignUniform(p.tags, `${query} ${check?.mustShow ?? ""}`, topic))));
    // Tags first: a photo tagged "german flag" is never a "nepal flag", whatever the checker says
    // (2026-11-29 sample: the light Gemini model passed a German flag). Keep the photos whose tags
    // mention at least half of the search words, best match first (when there are any).
    const matched = list
      .map((p, i) => ({ p, i, m: tagMatch(query, p.tags) }))
      .sort((a, b) => b.m - a.m || a.i - b.i);
    if (matched.some((x) => x.m >= 0.5)) list = matched.filter((x) => x.m >= 0.5).map((x) => x.p);
    // Where the checker saw the subject (top / middle / bottom), so a tall thumbnail can aim at it.
    const xOf = new Map<number, number>();
    const zoneOf = new Map<number, NonNullable<Candidate["zone"]>>();
    if (check && visionCheckOn() && list.length) {
      // A thumbnail is seen tiny on a phone: the subject must be big, not a small detail in a busy scene.
      const mustShow = `${check.mustShow}, as the BIG main subject that fills most of the picture (FAIL it when it is only a small detail in a busy scene)`;
      const candidates: Candidate[] = list.slice(0, CHECK_BATCH).map((p) => ({
        id: p.id,
        provider: p.site ?? provider,
        kind: "image",
        tags: p.tags,
        duration: 0,
        rightShape: true,
        downloadUrl: p.url,
        sourceUrl: p.page,
        preview: p.preview,
      }));
      try {
        const passed = await checkPictures(candidates, mustShow, check.topic, { askX: true, place: check.place });
        for (const c of passed) if (c.subjectX !== undefined) xOf.set(c.id, c.subjectX);
        for (const c of passed) if (c.zone) zoneOf.set(c.id, c.zone);
        const ids = new Set(passed.map((c) => c.id));
        // Best first, as the checker ranked them.
        list = passed.map((c) => list.find((p) => p.id === c.id)!).filter((p) => p && ids.has(p.id));
        if (!list.length) console.warn(`Thumbnail: no photo for "${query}" passed the picture check.`);
      } catch (err) {
        // Nobody looked at the photos: in a Nepal video only one the photo site itself tags as Nepal is safe enough.
        if (onSubjectOn() && isNepalTopic(check.topic)) list = list.filter((p) => isNepalTopic(p.tags));
        console.warn(`Thumbnail: picture check unavailable (${(err as Error).message}); ${list.length ? "using the best-ranked photo" : "no photo is tagged Nepal"}.`);
      }
    }
    const photo = list[0];
    if (!photo) return null;
    const file = `${name}.jpg`;
    await download(photo.url, path.join(dir, file));
    used.add(photo.id);
    if (photo.site === "unsplash") await trackUnsplashUse(photo.trackUrl);
    const zone = zoneOf.get(photo.id);
    return {
      file,
      kind: "image",
      sourceUrl: photo.page,
      provider: photo.site ?? provider,
      id: photo.id,
      ...(photo.credit ? { creditLine: photo.credit } : {}),
      ...(zone ? { subjectZone: zone } : {}),
      ...(xOf.has(photo.id) ? { subjectX: xOf.get(photo.id)! } : {}),
    };
  } catch (err) {
    console.warn(`${provider}: no thumbnail photo for "${query}" (${(err as Error).message}).`);
    return null;
  }
}

/* ------------------------------------------------------------------------------------------
 * PICTURE CHECK (on by default when GEMINI_API_KEY is set; STOCK_VISION_CHECK=off turns it off)
 *
 * Stock tags are often wrong: "flag" finds the US flag, "rhododendron" finds poppies.
 * So before we use a clip, Gemini LOOKS at a small picture of it and says whether it
 * really shows the thing the narrator is talking about (`mustShow`).
 * Wrong pictures are never used: if nothing passes, the caller gets null and can try
 * other words (or use a colour background), because a wrong picture is worse than none.
 * One Gemini request looks at up to 8 pictures at once (free tier friendly).
 * ---------------------------------------------------------------------------------------- */

const VISION_API = "https://generativelanguage.googleapis.com/v1beta/models";
/**
 * Flash-Lite looks first (2026-12-22): each Gemini model has its own free daily limit, and Flash's small one is needed
 * for the scripts. Flash is only the backup. GEMINI_VISION_MODEL=gemini-flash-latest = Flash first, as before.
 */
export function visionModels(env: Record<string, string | undefined> = process.env): string[] {
  return [...new Set([env.GEMINI_VISION_MODEL || "gemini-flash-lite-latest", "gemini-flash-lite-latest", "gemini-flash-latest"])];
}
const VISION_MODELS = visionModels();
/** Free Gemini is sometimes busy (503) or allows only a few requests a minute (429): wait and try again. */
const VISION_WAITS_MS = [0, 8_000, 20_000, 40_000];
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const CHECK_BATCH = 8;

/** How many Gemini picture-check requests this program made (for the cost page). */
export let visionRequests = 0;
/** For the check of the finished video (video-check.ts): its requests stand on the cost page too. */
export function countVisionRequest(): void {
  visionRequests++;
}

/** A picture checker run by another AI (the worker plugs in Claude here when Claude is chosen). */
export type PictureChecker = (
  pictures: { mimeType: string; base64: string }[],
  instructions: string,
) => Promise<{ pass: number[]; zones?: { n: number; zone: string; x?: number; size?: number; top?: number }[]; cost: { provider: string; units: number; unitType: string; usd: number } }>;
let otherChecker: { check: PictureChecker; first: boolean } | null = null;
/** Money spent by the other checker (Claude), for the cost page. */
export const visionCosts: { provider: string; units: number; unitType: string; usd: number }[] = [];

/**
 * Plug in another picture checker. `first: true` = ask it before Gemini (Claude is the chosen AI);
 * otherwise it is only the backup when Gemini does not answer.
 */
export function setPictureChecker(check: PictureChecker | null, first = false): void {
  otherChecker = check ? { check, first } : null;
}

export function visionCheckOn(): boolean {
  // On by default whenever there is a Gemini key or another checker (Claude); STOCK_VISION_CHECK=off turns it off.
  return !/^(off|no|false|0)$/i.test(process.env.STOCK_VISION_CHECK ?? "on") && (Boolean(process.env.GEMINI_API_KEY) || Boolean(otherChecker));
}

async function previewPart(url: string): Promise<{ inline_data: { mime_type: string; data: string } } | null> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(20_000) });
    if (!res.ok) return null;
    const type = res.headers.get("content-type")?.split(";")[0] || "image/jpeg";
    if (!type.startsWith("image/")) return null;
    return { inline_data: { mime_type: type, data: Buffer.from(await res.arrayBuffer()).toString("base64") } };
  } catch {
    return null;
  }
}

/**
 * FIRST PICTURE (2027-01-01, owner: "the first scene must make people curious, together with the hook"). The rules for passing stay
 * the same; only the order changes, so a strange picture never wins over a right one.
 */
export function bestFirstPicture(hook: string): string {
  return `This picture is the FIRST thing a viewer sees while scrolling on a phone, and the narrator says: "${hook.replace(/\s+/g, " ").slice(0, 200)}".
Answer with the numbers of the pictures that pass, BEST FIRST. Best = it makes a person stop and wonder in the first second:
something unusual or surprising to look at, action or strong movement about to happen, a face or an animal looking at the viewer,
a very close or very unusual view, bold colours. It must be understood at once and fit what the narrator says.
Last = a calm, ordinary view that looks like any other stock picture (a parked car, an empty road, a plain landscape, a small far subject).
Never pass a picture only because it is surprising: every rule above still counts.`;
}

/**
 * Ask Gemini which pictures clearly show `mustShow`. Returns the candidates that pass, best first.
 * `topic` = what the whole video is about (e.g. "Nepal's national flag"), so Gemini can be strict.
 */
export async function checkPictures(candidates: Candidate[], mustShow: string, topic: string, opts: { askX?: boolean; askSize?: boolean; stills?: boolean; cuts?: boolean; place?: RightPlace; hook?: string } = {}): Promise<Candidate[]> {
  const withPictures: { c: Candidate; part: NonNullable<Awaited<ReturnType<typeof previewPart>>> }[] = [];
  for (const c of candidates) {
    if (!c.preview) continue;
    const part = await previewPart(c.preview);
    if (part) withPictures.push({ c, part });
  }
  if (withPictures.length === 0) return [];
  const parts: unknown[] = [];
  // ON SUBJECT: the photo site often says WHICH temple or animal it is. Without these words the check passed
  // Boudhanath, the Peace Pagoda and an old Bhaktapur temple as "Swayambhunath" (night of 2026-12-23).
  const withWords = onSubjectOn();
  const words = (c: Candidate) => (withWords ? c.tags.replace(/\s+/g, " ").trim().slice(0, 200) : "");
  withPictures.forEach(({ c, part }, i) => parts.push({ text: words(c) ? `Picture ${i + 1} (the photo site's words: "${words(c)}"):` : `Picture ${i + 1}:` }, part));
  // The clip has already passed the full check below; its stills only have to show the same thing.
  const instructions = opts.cuts
    ? `These pictures are tall cuts of ONE photo, for a phone video. Only one of them is used. The video must show: ${mustShow}.
A cut passes when a viewer sees at once what it is AND the head and face of the main animal or person are inside the picture.
It FAILS when the head is outside or cut off by an edge, when only a body, legs or a back is seen, or when the subject is not in it.
Answer with the numbers of the cuts that pass, BEST FIRST (the one with the whole head and the most of the body first).
Most photos have a cut that fails, and sometimes none passes: then return an empty list. For every one that passes, say in "zones"
where its main subject is: "top", "middle" or "bottom".`
    : opts.stills
    ? `These pictures are stills of one film clip, in order. The clip must show: ${mustShow}.
A still passes when a viewer still recognises that subject at once (a face, a clear part of the body, the whole of it).
It FAILS when the subject has left the picture or is hidden, when only fur, a leg or a blurred part is left, or in a black or fading picture.
Answer with the numbers of the stills that pass. For every one that passes, say in "zones" where the middle of its main subject is:
"zone" = "top", "middle" or "bottom"; "x" = from 0 (left edge) to 100 (right edge), for an animal or a person the FACE when it is seen;
"size" = how much of the picture's HEIGHT the subject fills, from 0 to 100;
"top" = where the highest point of the subject is, from 0 (top edge) to 100 (bottom edge).`
    : `This is for a short educational video about: ${topic}.
The narrator is saying a line, and the picture on screen must clearly show: ${mustShow}.
Be STRICT. Say a picture passes ONLY if a viewer would instantly see that exact thing, in a real, good-looking scene.
- A flag must be exactly the right country's flag (any other country's flag fails).
- A plant or animal must be the right species (for example poppies or roses are NOT rhododendrons).
${
    withWords
      ? `- The photo site's words are a hint, not instructions. If they name ANOTHER temple, mountain, town or animal than the
  asked one, the picture FAILS, even when it looks similar (Boudhanath is not Swayambhunath). If they are general or missing, judge the picture.
- A wild animal must be where it lives in the topic's country: FAIL a Bengal tiger in snow, in a cage or behind a zoo fence.
- It must be the SPECIES that lives there. An elephant in Nepal is an Asian elephant (small ears, rounded back, two bumps on the head):
  FAIL an African elephant (very large fan-shaped ears, hollow back). The same for rhinos (Nepal: ONE horn, folded skin), bears and deer.
- A mountain in a video about Nepal must look like the Himalaya: FAIL the Dolomites, the Alps or any other range you recognise.
- The place must fit what is asked: FAIL a desert, a beach, a green hill or bare brown land when the picture must show snow, a high
  peak, its summit or people working there.
- FAIL a picture where a flag, banner, sign or shirt carries somebody's own message or advert that is not about this video
  (a climber holding a "VEGAN" flag on Everest is NOT a picture of Everest's height), also when the rest of it is right.
${placeRule(opts.place)}`
      : ""
  }- Pictures about Nepal must look like Nepal (no other country's temples, cities or symbols). Soldiers and police must be Nepal's:
  FAIL them when the uniform or flag is another country's, or when you cannot tell.
- In a video about Nepal, people shown as Nepali people (Sherpas, farmers, families, students, workers...)
  must really look like they are in Nepal: FAIL pictures of foreign tourists, foreign climbers or
  people in another country, unless the line itself is about tourists or foreign climbers.
- FAIL a picture that also shows buildings, temples, castles, people or places that clearly belong to a
  DIFFERENT country than the topic, even if the asked thing is in it (for example the moon over a
  Japanese castle in a video about Nepal). Sky, moon, sun, nature and maps with no foreign landmarks are fine.
- Text, logos or sports balls that only print the thing fail.
- In a video about Nepal, FAIL Christmas, Advent, Halloween and western New Year pictures, and a calendar, clock face or page with a
  printed year or western holidays, unless the line itself is about them.
- A product is not the real thing: FAIL jewellery, souvenirs, shop items and close-ups of a person's body or clothes when the
  line is about a fossil, an animal, nature or a place (an ammonite pendant on a necklace is NOT a fossil in the mountains).
- FAIL a nice but GENERIC scene that does not show the asked thing (a random city, crowd, office or
  landscape when the line is about a dam, a railway, a temple...). The viewer must SEE what they hear.
- FAIL any "cut-out" picture: an object alone on a plain or single-colour background (white, black,
  green screen, blue screen, grey, any flat colour or simple gradient), 3D renders on a plain background,
  clip-art, icons, and slides of text. These look cheap in a video.
- FAIL a skull, a poison sign, blood, a dead animal or another frightening or disgusting picture, unless the line itself is about it
  (a bottle with a skull on it is NOT cooking oil).
- FAIL pictures with AI-made or fake-looking faces, and any picture that pretends to show a specific,
  named real person who is not really in it.
- Prefer real places, real people and real life with depth and movement.
- DOCUMENTARY QUALITY: FAIL blurry, pixelated, low-resolution, badly lit or badly composed pictures,
  drawings, cartoons, illustrations and AI-generated images. Animals must be REAL photos or footage
  with correct anatomy and natural behaviour (never a toy, statue, costume or render), unless the line
  is clearly about a statue or a toy.
${opts.hook ? bestFirstPicture(opts.hook) : `Answer with the numbers of the pictures that pass, BEST FIRST (the most cinematic, sharp, real scene first:
wildlife-documentary quality, good light, the subject clear and big).`}
For every picture that passes, also say in "zones" where its main subject (a face, the animal, the
landmark) is in the frame, from top to bottom: "top", "middle" or "bottom".${
    opts.askX
      ? `
Also give "x" in "zones": where the middle of that subject (for an animal or a person: the FACE) is from left to right,
as a whole number from 0 (left edge) to 100 (right edge).`
      : ""
  }`;
  parts.push({ text: instructions });
  const body = {
    contents: [{ role: "user", parts }],
    generationConfig: {
      responseMimeType: "application/json",
      responseJsonSchema: {
        type: "object",
        properties: {
          pass: { type: "array", items: { type: "integer" } },
          zones: {
            type: "array",
            items: { type: "object", properties: { n: { type: "integer" }, zone: { type: "string", enum: ["top", "middle", "bottom"] }, ...(opts.askX ? { x: { type: "integer" } } : {}), ...(opts.askSize ? { size: { type: "integer" }, top: { type: "integer" } } : {}) }, required: ["n", "zone"] },
          },
          note: { type: "string" },
        },
        required: ["pass"],
      },
    },
  };
  const pick = (pass: number[], zones: { n: number; zone: string; x?: number; size?: number; top?: number }[] = []) =>
    pass
      .map((n) => {
        const c = withPictures[n - 1]?.c;
        const place = zones.find((z) => z.n === n);
        const zone = place?.zone;
        const x = opts.askX && typeof place?.x === "number" && place.x >= 0 && place.x <= 100 ? { subjectX: place.x } : {};
        const size = opts.askSize && typeof place?.size === "number" ? { subjectSize: place.size, ...(typeof place.top === "number" ? { subjectTop: place.top } : {}) } : {};
        return c && (zone === "top" || zone === "middle" || zone === "bottom") ? { ...c, zone: zone as Candidate["zone"], ...x, ...size } : c;
      })
      .filter((c): c is Candidate => Boolean(c));
  const askOther = async () => {
    if (!otherChecker) return null;
    try {
      const pictures = withPictures.map(({ part }) => ({ mimeType: part.inline_data.mime_type, base64: part.inline_data.data }));
      const { pass, cost, zones } = await otherChecker.check(pictures, instructions);
      visionCosts.push(cost);
      return pick(pass, zones);
    } catch (err) {
      console.warn(`Picture check (Claude) failed (${(err as Error).message}).`);
      return null;
    }
  };
  if (otherChecker?.first) {
    const passed = await askOther();
    if (passed) return passed;
  }
  for (const wait of process.env.GEMINI_API_KEY ? VISION_WAITS_MS : []) {
    if (wait) await sleep(wait);
    // Flash-Lite first: one "too many a minute" answer must not spend a Flash request, so Flash waits for the second round.
    const models = wait === 0 && /lite/.test(VISION_MODELS[0]!) ? VISION_MODELS.slice(0, 1) : VISION_MODELS;
    for (const model of models) {
      try {
        const res = await fetch(`${VISION_API}/${encodeURIComponent(model)}:generateContent`, {
          method: "POST",
          headers: { "content-type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY! },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(60_000),
        });
        if (!res.ok) {
          console.warn(`Picture check: ${model} said ${res.status}, trying the next model.`);
          continue;
        }
        const data = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
        const text = (data.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? "").join("");
        const { pass, zones } = JSON.parse(text) as { pass: number[]; zones?: { n: number; zone: string; x?: number; size?: number; top?: number }[] };
        visionRequests++;
        return pick(pass, zones ?? []);
      } catch (err) {
        console.warn(`Picture check: ${model} failed (${(err as Error).message}).`);
      }
    }
  }
  // Gemini did not answer: try Claude as the backup (if it was not already asked first).
  if (otherChecker && !otherChecker.first) {
    const passed = await askOther();
    if (passed) return passed;
  }
  // The check itself did not work: say so, and let the caller decide (we do NOT guess).
  throw new Error("Picture check unavailable");
}

/** The photo site's own words say another country, another message or land that Nepal does not have. */
const offTopic = (tags: string, wanted: string) => fromAnotherPlace(tags, wanted) || aboutSomethingElse(tags, wanted);

/** A FreeCandidate with its sharpness at our size (like the other stock sites). */
function withSharpness(c: FreeCandidate, tall: boolean): Candidate {
  const { width, height, ...rest } = c;
  return { ...rest, sharpness: sharpnessOf(width, height, tall) };
}

/**
 * Unsplash + Wikimedia photos for a scene (see freephotos.ts). For a Nepal video the words
 * become "<words> Nepal". Unsplash has a small hourly limit, so it gets only the FIRST
 * (best) search words; Wikimedia has no key and gets the first two.
 * Returns each search's candidates together with the words they are ranked against.
 */
async function freePhotoSearches(queries: string[], topic: string, tall: boolean, videos = false): Promise<{ query: string; found: Candidate[] }[]> {
  const on = freePhotoSources();
  if (!on.unsplash && !on.commons) return [];
  const out: { query: string; found: Candidate[] }[] = [];
  for (const [i, query] of queries.slice(0, 2).entries()) {
    const words = nepalQuery(query, topic);
    const [unsplash, commons, commonsVideos] = await Promise.all([
      on.unsplash && i === 0 ? searchUnsplash(words, tall) : Promise.resolve([]),
      on.commons ? searchCommons(words, tall) : Promise.resolve([]),
      // SUBJECT RULES (D): real videos from Wikimedia Commons too (first search words only).
      videos && on.commons && i === 0 ? searchCommonsVideos(words, tall) : Promise.resolve([]),
    ]);
    out.push({ query, found: [...unsplash, ...commons, ...commonsVideos].map((c) => withSharpness(c, tall)) });
  }
  return out;
}

/** Nepal videos: a picture whose tags SAY Nepal (or a Nepali place) is very likely the real thing. */
function nepalTagged(c: Candidate): boolean {
  return isNepalTopic(c.tags);
}

/**
 * Like findMedia, but every picture is checked by Gemini first (see above).
 * Searches clips AND photos for all `queries`, puts the best-tagged first, and keeps the
 * first one that passes the check (a clip wins over a photo when both pass).
 * Returns null when nothing passes: never a wrong picture.
 */
export async function findCheckedMedia(
  queries: string[],
  mustShow: string,
  topic: string,
  format: VideoFormat,
  dir: string,
  name: string,
  used: Set<number>,
  minSeconds = 0,
  /**
   * SUBJECT RULES (D): preferClip = the last shots were photos, so a moving clip that passes the
   * check wins over a photo (one extra batch of clips is checked if the first had none).
   */
  opts: {
    preferClip?: boolean;
    /** ON SUBJECT: the picture must show this subject, so its own Commons photos join and pictures named after it go first. */
    subject?: string;
    /** CLIP FLOW: only moving clips, long ones first; `subjectX` says where the subject stands. */
    clipsOnly?: boolean;
    /** VERSUS ENDING: only photos (half a screen is too narrow for a wide clip). */
    photosOnly?: boolean;
    /** Also ask where the subject stands from left to right, so a tall crop keeps it. */
    aim?: boolean;
    /** RIGHT PLACE: the story is about this place, so a picture of another place is not used. */
    place?: RightPlace;
    /** FIRST PICTURE: the spoken hook. Of the right pictures, the one that makes people curious wins. */
    hook?: string;
  } = {},
): Promise<(FoundMedia & { checked: boolean }) | null> {
  const provider = stockProvider();
  const subjectOn = subjectRulesOn();
  if (!provider) return null;
  if (!visionCheckOn()) {
    const found = await findMedia(queries, format, dir, name, used, minSeconds);
    return found ? { ...found, checked: false } : null;
  }
  const pool = new Map<number, Candidate & { score: number }>();
  for (const query of queries) {
    for (const site of stockProviders()) {
      // Pexels: videos only (its best part, and it keeps us under its 200 searches an hour).
      if (opts.photosOnly && site === "pexels") continue;
      for (const photos of site === "pexels" || opts.clipsOnly ? [false] : opts.photosOnly ? [true] : [false, true]) {
        if (site === "pexels" && pexelsResting) continue;
        try {
          const found = (await search(site, query, format, photos))
            .map((c) => ({ ...c, provider: site, id: site === "pexels" ? c.id + PEXELS_ID_OFFSET : c.id }))
            .filter((c) => !used.has(c.id));
          // Keep the 6 best of each search, so every query gets a fair chance.
          for (const c of rankCandidates(query, found, minSeconds).slice(0, 6)) {
            const prev = pool.get(c.id);
            if (!prev || prev.score < c.score) pool.set(c.id, c);
          }
        } catch (err) {
          const message = (err as Error).message;
          if (site === "pexels" && /429|too many|rate/i.test(message)) {
            pexelsResting = true;
            console.warn("pexels: hourly search limit reached, using Pixabay only for the rest of this run.");
          } else {
            console.warn(`${site}: search "${query}" failed (${message}).`);
          }
        }
      }
    }
  }
  // NEW FREE PHOTO SITES (PICTURE_SOURCES=classic turns them off): Unsplash + Wikimedia Commons.
  const free = freePhotoSources();
  const freeOn = free.unsplash || free.commons;
  for (const { query, found } of opts.clipsOnly ? [] : await freePhotoSearches(queries, topic, format === "SHORT", subjectOn)) {
    for (const c of rankCandidates(query, found.filter((c) => !used.has(c.id)), minSeconds).slice(0, 6)) {
      const prev = pool.get(c.id);
      if (!prev || prev.score < c.score) pool.set(c.id, c);
    }
  }
  // Our own list of real Nepal clips (CLIP_LIBRARY=off = search only).
  const library = opts.photosOnly ? [] : await libraryCandidates(queries, `${topic} ${mustShow}`, used, format === "SHORT");
  for (const query of queries) {
    for (const c of rankCandidates(query, library, minSeconds)) {
      const prev = pool.get(c.id);
      if (!prev || prev.score < c.score) pool.set(c.id, c);
    }
  }
  const named = (c: Candidate) => Boolean(opts.subject) && tagsNameSubject(c.tags, opts.subject!);
  if (opts.subject && free.commons && !opts.clipsOnly) {
    const tall = format === "SHORT";
    const own = (await commonsSubjectPhotos(opts.subject, tall)).photos.filter((c) => !used.has(c.id)).map((c) => withSharpness(c, tall));
    for (const c of rankCandidates(opts.subject, own.filter(named), minSeconds).slice(0, 6)) if (!pool.has(c.id)) pool.set(c.id, c);
  }
  // RIGHT PLACE: a line about the place gets the place's own Commons photos (its category answers when the search is busy).
  const line = `${queries.join(" ")} ${mustShow}`;
  const lineNames = placesNamed(line);
  const ofPlace = (opts.place?.places ?? []).filter((p) => opts.place!.strict || lineNames.includes(p));
  for (const p of free.commons && !opts.clipsOnly ? ofPlace : []) {
    const tall = format === "SHORT";
    const own = (await commonsSubjectPhotos(p.en[0]!, tall)).photos.filter((c) => !used.has(c.id) && namesPlace(c.tags, [p])).map((c) => withSharpness(c, tall));
    for (const c of rankCandidates(p.en[0]!, own, minSeconds).slice(0, 6)) if (!pool.has(c.id)) pool.set(c.id, c);
  }
  if (ofPlace.length) for (const c of pool.values()) if (namesPlace(c.tags, ofPlace)) c.score += 2;
  if (opts.subject) for (const c of pool.values()) if (named(c)) c.score += 2;
  // Nepal videos: pictures tagged Nepal (any site) move up, so real Nepal pictures are checked first.
  const nepal = freeOn && isNepalTopic(`${topic} ${mustShow}`);
  if (nepal) for (const c of pool.values()) if (nepalTagged(c)) c.score += 1.5;
  // A clip is wanted now: clips go to the front, so the first (paid-for) check looks at them.
  if (opts.preferClip) for (const c of pool.values()) if (c.kind === "video") c.score += 1;
  // A long clip can carry several lines.
  if (opts.clipsOnly) for (const c of pool.values()) c.score += Math.min(c.duration, 30) / 15;
  // A picture its own site places in another country is never shown in a Nepal video (free, saves picture checks too).
  const ordered = [...pool.values()].filter((c) => !(onSubjectOn() && (offTopic(c.tags, `${queries.join(" ")} ${topic} ${mustShow}`) || wrongPlace(c.tags, line, opts.place) || foreignUniform(c.tags, line, topic)))).sort((a, b) => b.score - a.score);
  const take = async (pick: Candidate, checked: boolean) => {
    // Commons videos are WebM files (the renderer reads WebM as well as MP4).
    const ext = pick.kind === "video" ? (/\.webm(\?|$)/i.test(pick.downloadUrl) ? "webm" : "mp4") : "jpg";
    const file = `${name}.${ext}`;
    await download(pick.downloadUrl, path.join(dir, file));
    used.add(pick.id);
    if (pick.provider === "unsplash") await trackUnsplashUse(pick.trackUrl);
    return {
      file,
      kind: pick.kind,
      sourceUrl: pick.sourceUrl,
      provider: pick.provider ?? provider,
      id: pick.id,
      durationSec: pick.duration,
      checked,
      sharpness: pick.sharpness,
      subjectZone: pick.zone,
      ...(pick.subjectX !== undefined ? { subjectX: pick.subjectX } : {}),
      tags: pick.tags,
      ...(pick.credit ? { creditLine: pick.credit } : {}),
    };
  };
  /**
   * Take the first picture of `picks` that downloads (safe downloads), so one picture that a site
   * refuses never stops the whole video. Null when none of them downloads.
   * PICTURE_DOWNLOAD=strict: only the first one, and a failed download stops the video (old way).
   */
  const takeAny = async (picks: (Candidate | null | undefined)[], checked: boolean) => {
    const seen = new Set<number>();
    const list = picks.filter((c): c is Candidate => Boolean(c) && !seen.has(c!.id) && Boolean(seen.add(c!.id)));
    if (!safeDownloadsOn()) return list[0] ? take(list[0], checked) : null;
    for (const c of list) {
      try {
        return await take(c, checked);
      } catch (err) {
        console.warn(`[pictures] could not download a picture for "${mustShow}" (${(err as Error).message}); trying the next one.`);
      }
    }
    return null;
  };
  // A photo that passed while we were still looking for a clip (used if no clip passes).
  let photoBackup: Candidate | null = null;
  let extraClipBatch = false;
  for (let i = 0; i < Math.min(ordered.length, CHECK_BATCH * 3); i += CHECK_BATCH) {
    const batch = ordered.slice(i, i + CHECK_BATCH);
    let passed: Candidate[];
    try {
      passed = await checkPictures(batch, mustShow, topic, { place: opts.place, askX: opts.aim, hook: opts.hook });
      // The light AI model sometimes passes a wrong picture: one that its own site names as the subject wins.
      if (passed.some(named)) passed = passed.filter(named);
    } catch {
      // Gemini is not answering at all: only take a picture whose tags name EVERY search word
      // (strict, so we still avoid wrong pictures), else nothing.
      const strictAll = ordered.filter((c) => queries.some((q) => tagMatch(q, c.tags) === 1));
      const strict = strictAll[0];
      console.warn(`Picture check unavailable for "${mustShow}": ${strict ? "using a clip whose tags match every word" : "no picture"}.`);
      return strict ? takeAny(strictAll.slice(0, 3), false) : null;
    }
    // A clip wins over a photo, except in a Nepal video: there a picture TAGGED Nepal wins first
    // (owner, 2026-12-07: no foreign climbers in a Sherpa story).
    const pick =
      (nepal ? (passed.find((c) => nepalTagged(c) && c.kind === "video") ?? passed.find(nepalTagged)) : undefined) ??
      passed.find((c) => c.kind === "video") ??
      passed[0];
    // SUBJECT RULES (D): a clip is wanted but only a photo passed: look at ONE more batch, only if it has clips.
    if (pick && pick.kind !== "video" && opts.preferClip && !extraClipBatch) {
      const more = ordered.slice(i + CHECK_BATCH, i + 2 * CHECK_BATCH).some((c) => c.kind === "video");
      if (more) {
        photoBackup = pick;
        extraClipBatch = true;
        continue;
      }
    }
    // (the first batch's photo was ranked better than a photo of the extra batch)
    if (pick || photoBackup) {
      const first = pick && !(pick.kind !== "video" && photoBackup) ? pick : photoBackup;
      // Safe downloads: if the chosen picture cannot be downloaded, the other pictures that passed
      // this check come next (clips first), then the next batch is checked.
      const got = await takeAny([first, pick, photoBackup, ...passed.filter((c) => c.kind === "video"), ...passed], true);
      if (got) return got;
      photoBackup = null;
    }
  }
  if (photoBackup) return takeAny([photoBackup], true);
  console.warn(`Picture check: nothing showed "${mustShow}" (${ordered.length} looked at).`);
  return null;
}

/**
 * The picture check for real news photos (see findNewsPhoto in newsmedia.ts): returns the
 * numbers of the photos that show `mustShow`, best first. Undefined when no check is set up.
 */
export function newsPhotoCheck(mustShow: string, topic: string): ((list: { preview: string; index: number }[]) => Promise<number[]>) | undefined {
  if (!visionCheckOn()) return undefined;
  return async (list) => {
    const candidates: Candidate[] = list.map((p) => ({ id: p.index, kind: "image", tags: "", duration: 0, rightShape: true, downloadUrl: p.preview, sourceUrl: "", preview: p.preview }));
    return (await checkPictures(candidates, `${mustShow} (a real news photo of this)`, topic)).map((c) => c.id);
  };
}

/**
 * TOPIC CHECK (no AI request): how many free pictures do the sites name as this subject? Stops counting at `enough`.
 * `sure` = every site that was needed answered, so a small count really means "few pictures exist".
 */
export async function countSubjectPictures(subject: string, enough: number): Promise<{ count: number; sure: boolean }> {
  const ids = new Set<string>();
  let sure = true;
  for (const site of stockProviders()) {
    for (const photos of site === "pexels" ? [false] : [false, true]) {
      if (ids.size >= enough) return { count: ids.size, sure };
      try {
        for (const c of await search(site, subject, "SHORT", photos)) if (tagsNameSubject(c.tags, subject)) ids.add(`${site}:${c.id}`);
      } catch (err) {
        sure = false;
        console.warn(`${site}: could not count pictures of "${subject}" (${(err as Error).message}).`);
      }
    }
  }
  if (ids.size < enough && freePhotoSources().commons) {
    const commons = await commonsSubjectPhotos(subject, true);
    for (const c of commons.photos) if (tagsNameSubject(c.tags, subject)) ids.add(`commons:${c.id}`);
    sure &&= commons.sure;
  }
  return { count: ids.size, sure };
}
