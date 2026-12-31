/**
 * FULL VIDEO (4-5 minutes, wide 16:9 for YouTube) helpers for the render step:
 *
 *  - sharedPictures: the Nepali and the English video use the SAME checked pictures. Each picture
 *    search (and its picture check) runs once per story, not once per language.
 *  - fullVideoExtras: what a full video adds to the normal new-style video: wide picture, chapter
 *    titles, more number cards, and a "Subscribe" pill instead of "Follow for Part 2".
 *  - withChapterTimes: the YouTube chapter list for the description.
 * Until 2026-12-31 it also cut 2-3 shorts out of the full video. The owner took that away: a full video is only a full video.
 */
import { copyFile, link } from "node:fs/promises";
import path from "node:path";
import { findPersonPhotos, makeJobFolder, splitLongShots, type CommonsPhoto, type FoundMedia, type V2Text } from "@dualflow/video";
import { CHAPTERS_HEAD, personShareAlikeOn, type Language } from "@dualflow/shared";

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

/** The first half minute decides if a viewer stays, so the picture changes faster there. */
const FULL_OPENING_MS = 30_000;
export function splitFullVideo<T extends { startMs: number; endMs: number }>(shots: T[]): (T & { extra: boolean })[] {
  return shots.flatMap((s) => (s.startMs < FULL_OPENING_MS ? splitLongShots([s], 4000, 2800) : splitLongShots([s], 6000, 3500)));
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

/** "4:05", "12:30": how YouTube reads a chapter time. */
const clock = (ms: number) => `${Math.floor(ms / 60_000)}:${String(Math.floor((ms % 60_000) / 1000)).padStart(2, "0")}`;
const FIRST_CHAPTER: Record<Language, string> = { ne: "सुरुवात", en: "Start" };
/** YouTube shows chapters only from 0:00, with 3 or more of them, each 10 seconds or longer. */
const MIN_CHAPTERS = 3;
const MIN_CHAPTER_MS = 10_000;

/**
 * The chapter times under the description of a full video. The times come from the finished voice, so they are right.
 * An older list is taken out first (Remake). Too few chapters = no list.
 */
export function withChapterTimes(description: string | null, research: unknown, text: Partial<V2Text> | null, scenes: SceneRow[], language: Language, durationMs: number): string {
  const kept = (description ?? "").split("\n\n").filter((part) => !Object.values(CHAPTERS_HEAD).some((head) => part.startsWith(head)));
  const marks = [{ ms: 0, title: FIRST_CHAPTER[language] }];
  for (const c of chaptersFor(research, text, language)) {
    const ms = scenes.find((s) => s.order === c.firstOrder)?.startMs;
    if (!c.title || ms == null || durationMs - ms < MIN_CHAPTER_MS) continue;
    // A first chapter in the first seconds takes the place of "Start", so its title is not lost.
    if (marks.length === 1 && ms < MIN_CHAPTER_MS && marks[0]!.title === FIRST_CHAPTER[language]) marks[0]!.title = c.title;
    else if (ms - marks.at(-1)!.ms >= MIN_CHAPTER_MS) marks.push({ ms, title: c.title });
  }
  if (marks.length < MIN_CHAPTERS) return kept.join("\n\n");
  const list = [CHAPTERS_HEAD[language], ...marks.map((m) => `${clock(m.ms)} ${m.title}`)].join("\n");
  // After the first part, so our own handles stay last.
  return [...kept.slice(0, 1), list, ...kept.slice(1)].join("\n\n");
}
