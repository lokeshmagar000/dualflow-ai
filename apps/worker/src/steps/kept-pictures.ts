/**
 * FIX A HELD VIDEO (docs/fix-held-video.md): when the video check holds a short, its good pictures are saved with their times.
 * "Fix and retry" then searches a new picture only for the wrong lines. The voice is the same, so every time still fits.
 * Another voice (a plain "Try again"), a broken file or a full video: nothing is kept and all pictures are searched, as before.
 */
import { readFile as readLocal, writeFile } from "node:fs/promises";
import path from "node:path";
import { deleteFile, listFiles, readFile, saveFile } from "@dualflow/storage";
import { keptFolder as folderOf } from "@dualflow/shared";
import { mergeEmptyShots, type FoundMedia } from "@dualflow/video";
import type { FlowLook } from "./clip-flow";

export type KeptShot = { order: number; startMs: number; endMs: number; flow?: FlowLook };
export type Kept<S extends KeptShot = KeptShot> = {
  /** The voice these times belong to. */
  voiceKey: string;
  savedAt: string;
  shots: S[];
  /** One for each shot. Null = it was taken out, so the picture before stays longer. */
  media: (FoundMedia | null)[];
  /** The lines that need another picture: the check called it wrong, or took it out. */
  wrong: number[];
  /** What a picture shows when it is not the subject (its file -> "a snake charmer"), for the video check. */
  planned: [string, string][];
  cutIns: [string, string][];
  /** Files of the clips that carry lines: the check trusts them. */
  clips: string[];
  heroUsed: boolean;
};

/** Takes the pictures out that must not come back: `gone` = files taken out of the video or called wrong. */
export function withoutGone<S extends KeptShot>(shots: S[], media: (FoundMedia | null)[], gone: ReadonlySet<string>): Pick<Kept<S>, "shots" | "media"> {
  return {
    shots: shots.map((s) => (s.flow?.inset && gone.has(s.flow.inset.file) ? { ...s, flow: { ...s.flow, inset: undefined } } : s)),
    media: shots.map((_, i) => (media[i] && !gone.has(media[i]!.file) ? media[i]! : null)),
  };
}

const filesOf = (k: Pick<Kept, "shots" | "media">) => [...new Set([...k.media, ...k.shots.map((s) => s.flow?.inset)].flatMap((m) => (m ? [m.file] : [])))];

/** Never stops anything: without it the next try only searches more. */
export async function saveKept(storyId: string, language: string, dir: string, kept: Kept): Promise<void> {
  try {
    await dropKept(storyId, language);
    if (!kept.media.some(Boolean)) return;
    for (const file of filesOf(kept)) await saveFile(`${folderOf(storyId, language)}${file}`, await readLocal(path.join(dir, file)));
    await saveFile(`${folderOf(storyId, language)}kept.json`, JSON.stringify(kept));
    console.log(`[fix] ${language}: ${filesOf(kept).length} good picture(s) kept for "Fix and retry"`);
  } catch (err) {
    console.warn(`[fix] ${language}: the good pictures could not be kept (${(err as Error).message}).`);
  }
}

/** Gives every file another name, so a new "shot-3.mp4" never lands on a kept one, also not when the video is held a second time. */
export function renamed<S extends KeptShot>(kept: Kept<S>, stamp: string): Kept<S> {
  const name = (file: string) => `kept-${stamp}-${file}`;
  const m = <T extends FoundMedia | null | undefined>(x: T): T => (x ? { ...x, file: name(x.file) } : x);
  const names = (list: [string, string][]) => list.map(([file, show]): [string, string] => [name(file), show]);
  return {
    ...kept,
    shots: kept.shots.map((s) => (s.flow?.inset ? { ...s, flow: { ...s.flow, inset: m(s.flow.inset) } } : s)),
    media: kept.media.map(m),
    planned: names(kept.planned),
    cutIns: names(kept.cutIns),
    clips: kept.clips.map(name),
  };
}

export async function loadKept<S extends KeptShot>(storyId: string, language: string, voiceKey: string, dir: string): Promise<Kept<S> | null> {
  const folder = folderOf(storyId, language);
  try {
    if (!(await listFiles(folder)).some((f) => f.key === `${folder}kept.json`)) return null;
    const kept = JSON.parse((await readFile(`${folder}kept.json`)).toString("utf8")) as Kept<S>;
    if (kept.voiceKey !== voiceKey || !kept.media.some(Boolean)) return null;
    const stamp = Date.now().toString(36);
    const out = renamed(kept, stamp);
    const from = filesOf(kept);
    const to = filesOf(out);
    for (const [i, file] of from.entries()) await writeFile(path.join(dir, to[i]!), await readFile(`${folder}${file}`));
    return out;
  } catch (err) {
    console.warn(`[fix] ${language}: the kept pictures could not be read, all are searched again (${(err as Error).message}).`);
    return null;
  }
}

export async function dropKept(storyId: string, language: string): Promise<void> {
  try {
    for (const f of await listFiles(folderOf(storyId, language))) await deleteFile(f.key);
  } catch (err) {
    console.warn(`[fix] old kept pictures could not be deleted (${(err as Error).message}).`);
  }
}

/** The lines that need a new picture: the wrong ones, and the ones the owner changed after the pictures were kept. */
export const linesToSearch = (kept: Pick<Kept, "wrong" | "savedAt">, plan: { fixedAt?: string }[]): Set<number> =>
  new Set([...kept.wrong, ...plan.flatMap((p, i) => (p?.fixedAt && p.fixedAt > kept.savedAt ? [i + 1] : []))]);

/** The kept shots and the new ones for the searched lines, in the order of the voice, without a gap. */
export function joinKept<S extends KeptShot>(shots: S[], media: (FoundMedia | null)[], kept: Kept<S>, search: ReadonlySet<number>): { shots: S[]; media: (FoundMedia | null)[] } {
  const all = [
    ...shots.flatMap((shot, i) => (search.has(shot.order) ? [{ shot: { ...shot }, media: media[i] ?? null }] : [])),
    ...kept.shots.flatMap((shot, i) => (search.has(shot.order) ? [] : [{ shot: { ...shot }, media: kept.media[i] ?? null }])),
  ].sort((a, b) => a.shot.startMs - b.shot.startMs);
  const start = Math.min(...shots.map((s) => s.startMs));
  const end = Math.max(...shots.map((s) => s.endMs));
  all.forEach((x, i) => {
    if (i === 0) x.shot.startMs = start;
    x.shot.endMs = all[i + 1]?.shot.startMs ?? end;
  });
  return mergeEmptyShots(all.map((x) => x.shot), all.map((x) => x.media));
}
