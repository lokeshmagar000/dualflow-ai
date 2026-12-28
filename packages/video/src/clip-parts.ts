/**
 * CLIP FLOW: which seconds of a clip really show the subject.
 *
 * The picture check sees ONE small picture of a clip. That was enough for 2 seconds, not for 8: in the first test
 * (28 Dec 2026) a clip of a tiger's face went on to blurred fur. So stills of the clip are looked at once more (one request of
 * the light model for each clip), and only its longest good part is used.
 */
import { execFile } from "node:child_process";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import type { RightPlace } from "./right-place";
import { checkPictures, type Candidate, type FoundMedia } from "./stock";

/** One still every 2 seconds, at most 8 of a clip: more is never shown of it. */
const STEP_SEC = 2;
const MAX_STILLS = 8;
/** Without an answer only the start is trusted, close to the picture that was checked. */
const UNCHECKED_SEC = 6;

/** The longest run of good stills as [first, last], or null. */
export function longestGood(good: boolean[]): [number, number] | null {
  let best: [number, number] | null = null;
  let from = -1;
  for (let i = 0; i <= good.length; i++) {
    if (good[i]) {
      if (from < 0) from = i;
    } else if (from >= 0) {
      if (!best || i - 1 - from > best[1] - best[0]) best = [from, i - 1];
      from = -1;
    }
  }
  return best;
}

async function stills(file: string, atSec: number, seconds: number): Promise<string[]> {
  const dir = await mkdtemp(path.join(tmpdir(), "stills-"));
  try {
    await promisify(execFile)("ffmpeg", ["-v", "error", "-ss", String(atSec), "-t", String(seconds), "-i", file, "-vf", `fps=1/${STEP_SEC},scale=384:-2`, "-frames:v", String(MAX_STILLS), "-q:v", "5", path.join(dir, "%02d.jpg")], { timeout: 60_000 });
    const names = (await readdir(dir)).sort();
    return await Promise.all(names.map(async (n) => `data:image/jpeg;base64,${(await readFile(path.join(dir, n))).toString("base64")}`));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

/** Sets `atSec`, `durationSec`, `subjectX` and `subjectSize` of each clip to its good part. Returns the clips that have one. */
export async function goodClipParts(clips: FoundMedia[], dir: string, mustShow: string, topic: string, place?: RightPlace): Promise<FoundMedia[]> {
  const looked: { clip: FoundMedia; ids: number[] }[] = [];
  const candidates: Candidate[] = [];
  for (const clip of clips) {
    const from = clip.atSec ?? 0;
    const seconds = Math.min(MAX_STILLS * STEP_SEC, (clip.durationSec ?? 0) - from);
    const pictures = await stills(path.join(dir, clip.file), from, seconds).catch(() => []);
    const ids = pictures.map((preview) => {
      candidates.push({ id: candidates.length, kind: "video", tags: clip.tags ?? "", duration: 0, rightShape: true, downloadUrl: "", sourceUrl: "", preview });
      return candidates.length - 1;
    });
    looked.push({ clip, ids });
  }
  if (!candidates.length) return [];
  let passed: Map<number, Candidate>;
  try {
    passed = new Map((await checkPictures(candidates, mustShow, topic, { askX: true, askSize: true, stills: true, place })).map((c) => [c.id, c]));
  } catch {
    for (const { clip } of looked) clip.durationSec = Math.min(clip.durationSec ?? 0, (clip.atSec ?? 0) + UNCHECKED_SEC);
    return clips;
  }
  const middle = (values: (number | undefined)[]) => {
    const list = values.filter((v): v is number => v !== undefined).sort((a, b) => a - b);
    return list[Math.floor(list.length / 2)];
  };
  return looked.flatMap(({ clip, ids }) => {
    const run = longestGood(ids.map((id) => passed.has(id)));
    if (!run) {
      console.log(`[flow] clip ${clip.provider}:${clip.id}: no part shows the subject well, not used.`);
      return [];
    }
    const shown = ids.slice(run[0], run[1] + 1).map((id) => passed.get(id)!);
    const from = clip.atSec ?? 0;
    clip.atSec = from + run[0] * STEP_SEC;
    clip.durationSec = Math.min(clip.durationSec ?? 0, from + (run[1] + 1) * STEP_SEC);
    const x = middle(shown.map((c) => c.subjectX));
    const size = middle(shown.map((c) => c.subjectSize));
    if (x !== undefined) clip.subjectX = x;
    if (size !== undefined) clip.subjectSize = size;
    const top = middle(shown.map((c) => c.subjectTop));
    if (top !== undefined) clip.subjectTop = top;
    console.log(`[flow] clip ${clip.provider}:${clip.id}: ${clip.atSec.toFixed(0)}-${clip.durationSec.toFixed(0)} s shows the subject (${run[1] - run[0] + 1} of ${ids.length} stills, height ${size ?? "?"}%, free above ${top ?? "?"}%)`);
    return [clip];
  });
}

/** Where the tall cuts of a photo stand, as the subject's place from the left (0-100): the opposite of aimX. One cut = nothing to choose. */
export function cutPlaces(photoAspect: number, frameAspect: number): number[] {
  const visible = Math.min(1, frameAspect / photoAspect);
  const n = visible > 0.95 ? 1 : visible > 0.6 ? 3 : 5;
  return Array.from({ length: n }, (_, i) => Math.round(((n === 1 ? 0.5 : i / (n - 1)) * (1 - visible) + visible / 2) * 1000) / 10);
}

/**
 * CLIP FLOW: a wide photo of a deer became a tall picture of a deer without its head (28 Dec 2026), because the check had only seen
 * the whole photo. So the tall cuts themselves are looked at, in one request of the light model, and the best one is used.
 * False = no cut is good: do not show this photo. No answer = the photo stays as it was.
 */
export async function aimPhoto(photo: FoundMedia, dir: string, mustShow: string, topic: string, frame: { width: number; height: number }): Promise<boolean> {
  const file = path.join(dir, photo.file);
  const tmp = await mkdtemp(path.join(tmpdir(), "cuts-"));
  try {
    const { stdout } = await promisify(execFile)("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "csv=p=0:s=x", file], { timeout: 30_000 });
    const [w = 0, h = 0] = stdout.trim().split("x").map(Number);
    if (!w || !h) return true;
    const places = cutPlaces(w / h, frame.width / frame.height);
    const cutWidth = Math.min(w, Math.round((h * frame.width) / frame.height));
    const candidates: Candidate[] = [];
    for (const [i, x] of places.entries()) {
      const jpg = path.join(tmp, `${i}.jpg`);
      const left = Math.min(w - cutWidth, Math.max(0, Math.round((x / 100) * w - cutWidth / 2)));
      await promisify(execFile)("ffmpeg", ["-v", "error", "-y", "-i", file, "-frames:v", "1", "-vf", `crop=${cutWidth}:${h}:${left}:0,scale=360:-2`, "-q:v", "4", jpg], { timeout: 30_000 });
      candidates.push({ id: i, kind: "image", tags: "", duration: 0, rightShape: true, downloadUrl: "", sourceUrl: "", preview: `data:image/jpeg;base64,${(await readFile(jpg)).toString("base64")}` });
    }
    const [best] = await checkPictures(candidates, mustShow, topic, { cuts: true });
    console.log(`[flow] photo ${photo.provider}:${photo.id || photo.file}: ${best ? `cut ${best.id + 1} of ${places.length} is best` : `none of ${places.length} cuts shows it well, not used`}`);
    if (!best) return false;
    photo.subjectX = places[best.id];
    return true;
  } catch (err) {
    console.warn(`[flow] the cuts of ${photo.file} were not checked (${(err as Error).message.split("\n")[0]!.slice(0, 120)})`);
    return true;
  } finally {
    await rm(tmp, { recursive: true, force: true });
  }
}
