/**
 * FULL VIDEO (4-5 minutes, wide 16:9 for YouTube) helpers for the render step:
 *
 *  - sharedPictures: the Nepali and the English video use the SAME checked pictures. Each picture
 *    search (and its picture check) runs once per story, not once per language.
 *  - fullVideoExtras: what a full video adds to the normal new-style video: wide picture, chapter
 *    titles, more number cards, and a "Subscribe" pill instead of "Follow for Part 2".
 *  - makeShorts: cuts 2-3 tall shorts out of the full video. Each short is one whole chapter
 *    (25-75 seconds) with the same voice, pictures and cards, re-drawn tall (9:16). No AI is asked,
 *    so the shorts cost no AI money and no free voice requests.
 */
import { execFile } from "node:child_process";
import { copyFile, link, readFile, rm } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import { saveFile } from "@dualflow/storage";
import { clipProps, findPersonPhotos, makeJobFolder, pickHookWindows, spliceProps, type ClipSegment, type CommonsPhoto, normaliseLoudness, pickClipWindows, renderVideoV2, type FoundMedia, type V2Props, type V2Text } from "@dualflow/video";
import { hookShortsOn, personShareAlikeOn, type Language } from "@dualflow/shared";

type Found = FoundMedia & { checked?: boolean };
type Store = { dir: Promise<string>; used: Set<number>; items: Map<string, Promise<Found | null>> };
const stores = new Map<string, Store>();

/**
 * One picture store per story (in this worker run). `find(key, search, jobDir, name)` runs
 * `search` only the first time a key is asked for; later calls (the other language) get the same
 * file, copied into their own job folder.
 */
export function sharedPictures(storyId: string, recent?: Set<number>) {
  let store = stores.get(storyId);
  if (!store) {
    // `recent` = pictures used by other videos lately (no repeats, see recent-pictures.ts).
    store = { dir: makeJobFolder().then((j) => j.dir), used: new Set(recent), items: new Map() };
    stores.set(storyId, store);
  }
  const s = store;
  return {
    async find(key: string, search: (dir: string, used: Set<number>) => Promise<Found | null>, jobDir: string, name: string): Promise<Found | null> {
      let item = s.items.get(key);
      if (!item) {
        item = s.dir.then((dir) => search(dir, s.used)).catch((err: Error) => {
          console.warn(`[pictures] ${key}: search failed (${err.message}).`);
          return null;
        });
        s.items.set(key, item);
      }
      const found = await item;
      if (!found) return null;
      const file = `${name}${path.extname(found.file)}`;
      const from = path.join(await s.dir, found.file);
      const to = path.join(jobDir, file);
      // A "hard link" shares the file without copying it (saves disk); copy when that is not possible.
      await link(from, to).catch(() => copyFile(from, to));
      return { ...found, file };
    },
  };
}

type Chapter = { title: string; firstScene: number; lastScene: number };
type SceneRow = { order: number; startMs: number | null; endMs: number | null };

const SUBSCRIBE: Record<Language, string> = { ne: "थप जान्न सब्स्क्राइब गर्नुहोस्", en: "Subscribe for more" };
/**
 * FULL VIDEO V2: the person's real photos, downloaded once per story (both languages use them).
 * Returns the photos linked into `jobDir` (same file names), or [] when none was found.
 */
const personStores = new Map<string, Promise<{ dir: string; photos: CommonsPhoto[] }>>();
export async function personPhotosFor(storyId: string, person: string, jobDir: string): Promise<CommonsPhoto[]> {
  let store = personStores.get(storyId);
  if (!store) {
    store = makeJobFolder().then(async ({ dir }) => ({ dir, photos: await findPersonPhotos(person, dir, { max: 4, shareAlike: personShareAlikeOn() }) }));
    personStores.set(storyId, store);
  }
  const { dir, photos } = await store;
  for (const p of photos) await link(path.join(dir, p.file), path.join(jobDir, p.file)).catch(() => copyFile(path.join(dir, p.file), path.join(jobDir, p.file)));
  return photos;
}

/** The pill in each short that sends viewers to the full video. */
const FULL_ON_CHANNEL: Record<Language, string> = { ne: "पूरा भिडियो हाम्रो च्यानलमा", en: "Full video on our channel" };

/** The chapters saved by the research step, with this language's titles. */
export function chaptersFor(research: unknown, text: Partial<V2Text> | null, language: Language): { firstOrder: number; lastOrder: number; title: string }[] {
  const list = ((research as { chapters?: Chapter[] } | null)?.chapters ?? []).filter((c) => c.firstScene > 0 && c.lastScene >= c.firstScene);
  const titles = text?.chapterTitles ?? [];
  return list.map((c, i) => ({
    firstOrder: c.firstScene,
    lastOrder: c.lastScene,
    // An English title is better than none in English; a Nepali video never shows an English title.
    title: titles[i]?.trim() || (language === "en" ? c.title : ""),
  }));
}

/** The extra prepareV2 settings for a full video. */
export function fullVideoExtras(research: unknown, text: Partial<V2Text> | null, scenes: SceneRow[], language: Language, durationMs: number) {
  const chapters = chaptersFor(research, text, language)
    .filter((c) => c.title)
    .map((c) => ({ order: c.firstOrder, title: c.title }));
  // "Subscribe" pill at the first line after 40% of the video (a short says "Follow for Part 2" instead).
  const at = scenes.find((s) => (s.startMs ?? 0) >= durationMs * 0.4)?.startMs ?? null;
  return {
    wide: true,
    chapters,
    maxCards: 8,
    follow: at ? { atMs: at, text: text?.followText?.trim() || SUBSCRIBE[language] } : null,
  };
}

/** A title of 4+ words becomes two hook lines (the short's first frame). */
export function hookFromTitle(title: string): string[] {
  const words = title.trim().split(/\s+/).filter(Boolean);
  if (words.length <= 3) return [words.join(" ")];
  const half = Math.ceil(words.length / 2);
  return [words.slice(0, half).join(" "), words.slice(half).join(" ")];
}

type ShortPlan = { segments: ClipSegment[]; title: string; hook: boolean };

/**
 * Which shorts to cut. FULL VIDEO V2 (HOOK_SHORTS=off = the old way): the research's hook moments,
 * each opening on its strongest line, with the hook text written for it. Without hook moments (older
 * stories) or when none fits: whole chapters of 25-75 s, as before.
 */
export function shortPlans(
  input: { research: unknown; text: Partial<V2Text> | null; language: Language },
  lines: { order: number; startMs: number; endMs: number }[],
  max: number,
): ShortPlan[] {
  const moments = (input.research as { hookMoments?: { hookScene: number; firstScene: number; lastScene: number; hookText: string }[] } | null)?.hookMoments ?? [];
  if (hookShortsOn() && moments.length) {
    // The hook text in this language (the script wrote one per moment); English falls back to the research's.
    const hooks = input.text?.shortHooks ?? [];
    const local = moments.map((m, i) => ({ ...m, hookText: hooks[i]?.trim() || (input.language === "en" ? m.hookText : "") }));
    const windows = pickHookWindows(local, lines, max);
    if (windows.length) return windows.map((w) => ({ segments: w.segments, title: w.hookText, hook: true }));
    console.warn(`[shorts] ${input.language}: no hook moment fits (15-45 s), so the shorts are whole chapters.`);
  }
  const chapters = chaptersFor(input.research, input.text, input.language);
  const windows = pickClipWindows(chapters, lines, max);
  if (windows.length === 0) console.warn(`[shorts] ${input.language}: no chapter of 25-75 seconds, so no shorts.`);
  return windows.map((w) => ({ segments: [{ fromMs: w.fromMs, toMs: w.toMs }], title: w.title, hook: false }));
}

/** Cut `segments` out of a WAV voice and glue them together (one piece = a plain cut). */
async function spliceVoice(voice: string, segments: ClipSegment[], out: string) {
  const sec = (ms: number) => (ms / 1000).toFixed(3);
  if (segments.length === 1) {
    const g = segments[0]!;
    await promisify(execFile)("ffmpeg", ["-v", "error", "-y", "-ss", sec(g.fromMs), "-t", sec(g.toMs - g.fromMs), "-i", voice, "-acodec", "pcm_s16le", out]);
    return;
  }
  const parts = segments.map((g, i) => {
    const len = (g.toMs - g.fromMs) / 1000;
    return `[0:a]atrim=start=${sec(g.fromMs)}:end=${sec(g.toMs)},asetpts=PTS-STARTPTS,afade=t=in:d=0.02,afade=t=out:st=${Math.max(0, len - 0.02).toFixed(3)}:d=0.02[s${i}]`;
  });
  const filter = `${parts.join(";")};${segments.map((_, i) => `[s${i}]`).join("")}concat=n=${segments.length}:v=0:a=1[out]`;
  await promisify(execFile)("ffmpeg", ["-v", "error", "-y", "-i", voice, "-filter_complex", filter, "-map", "[out]", "-acodec", "pcm_s16le", out]);
}

/** thumbKey: the short's own 9:16 thumbnail (made since 2026-12-02; older shorts have none). */
export type SavedClip = { key: string; title: string; startSec: number; durationSec: number; thumbKey?: string };

/** Cut, re-draw tall and upload 2-3 shorts. Returns what was saved (for the Ready page). */
export async function makeShorts(input: {
  props: V2Props;
  job: { dir: string; url: (name: string) => string };
  folder: string;
  language: Language;
  research: unknown;
  text: Partial<V2Text> | null;
  scenes: SceneRow[];
  /** Draws the short's own 9:16 thumbnail (title = the chapter title) into `file`. */
  thumbnail?: (title: string, n: number, file: string) => Promise<void>;
}): Promise<SavedClip[]> {
  const { props, job, folder, language } = input;
  const max = Number(process.env.FULL_SHORTS ?? 3);
  if (!(max > 0)) return [];
  const lines = input.scenes.map((s) => ({ order: s.order, startMs: s.startMs ?? 0, endMs: s.endMs ?? 0 }));
  const plans = shortPlans(input, lines, max);
  const saved: SavedClip[] = [];
  for (const [i, plan] of plans.entries()) {
    const started = Date.now();
    const name = `short-${i + 1}`;
    const durationMs = plan.segments.reduce((sum, g) => sum + g.toMs - g.fromMs, 0);
    // Cut the same voice (sample-exact: the voice file is plain WAV). A hook short glues its pieces
    // together, hook line first (a 20 ms fade at each join, so there is no click).
    await spliceVoice(path.join(job.dir, "voice.wav"), plan.segments, path.join(job.dir, `${name}.wav`));
    const title = plan.title || props.topic;
    const clip = plan.hook
      ? spliceProps(props, plan.segments, { audioFile: job.url(`${name}.wav`), hookLines: hookFromTitle(title), endText: FULL_ON_CHANNEL[language] })
      : clipProps(props, plan.segments[0]!.fromMs, plan.segments[0]!.toMs, {
          audioFile: job.url(`${name}.wav`),
          hookLines: hookFromTitle(title),
          follow: durationMs > 15_000 ? { atMs: Math.round(durationMs * 0.45), text: FULL_ON_CHANNEL[language] } : null,
        });
    const raw = path.join(job.dir, `${name}-raw.mp4`);
    const file = path.join(job.dir, `${name}.mp4`);
    await renderVideoV2(clip, raw);
    if (!(await normaliseLoudness(raw, file))) await copyFile(raw, file);
    const key = `${folder}/${name}.mp4`;
    await saveFile(key, await readFile(file));
    await Promise.all([raw, file].map((f) => rm(f, { force: true }))); // free the runner's disk
    // Its own thumbnail (9:16). A failed thumbnail never loses the short.
    let thumbKey: string | undefined;
    if (input.thumbnail) {
      try {
        const thumbFile = path.join(job.dir, `${name}-thumbnail.jpg`);
        await input.thumbnail(title, i + 1, thumbFile);
        thumbKey = `${folder}/${name}-thumbnail.jpg`;
        await saveFile(thumbKey, await readFile(thumbFile));
      } catch (err) {
        thumbKey = undefined;
        console.warn(`[shorts] ${language} short ${i + 1}: no thumbnail (${(err as Error).message}).`);
      }
    }
    saved.push({ key, title, startSec: Math.round(plan.segments[0]!.fromMs / 100) / 10, durationSec: Math.round(durationMs / 100) / 10, ...(thumbKey ? { thumbKey } : {}) });
    console.log(`[shorts] ${language} short ${i + 1} (${Math.round(durationMs / 1000)} s, ${plan.hook ? "hook first" : "whole chapter"}, "${title}") made in ${Math.round((Date.now() - started) / 1000)} s`);
  }
  return saved;
}
