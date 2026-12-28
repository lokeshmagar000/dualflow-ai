/**
 * VERSUS ENDING (owner's idea, 2026-12-28; CLIP_FLOW=off = none): when the last line asks "tiger or deer?", the screen splits
 * down the middle. Each side comes in when the voice says its name, then "VS" lands between them, and both stay to the end.
 * Two sure pictures or none: with only one side found, or a question nobody can photograph, the video ends as before.
 */
import { execFile } from "node:child_process";
import path from "node:path";
import { promisify } from "node:util";
import type { FoundMedia } from "./stock";
import type { VideoWord } from "./types";
import { VS_AFTER_MS, plain, type V2Props } from "./v2types";

/** The picture of one side (it is wider than half the screen, because the line between them leans). */
export const HALF = { width: 580, height: 1920 };
/** A side comes in this long before its name. */
const LEAD_MS = 120;
/** Both sides are on screen together for at least this long. */
const BOTH_MS = 1500;
/** The second side never comes in on top of the first one's move. */
const GAP_MS = 350;

export type Choice = { word: string; label: string };
type Line = { startMs: number; endMs: number };

/** When each side comes in, in the order of `choices`. Null = the voice does not say both, or the line is too short. */
export function versusTimes(choices: Choice[], line: Line, words: VideoWord[], durationMs: number): [number, number] | null {
  if (choices.length !== 2) return null;
  const said = words.filter((w) => w.startMs >= line.startMs - 150 && w.startMs < durationMs);
  const find = (choice: Choice, from: number) => {
    const want = plain(choice.word);
    // Nepali adds endings to a word ("चित्तल" -> "चित्तललाई"), so its start is enough.
    return want ? said.findIndex((w, i) => i >= from && (plain(w.text) === want || (want.length >= 3 && plain(w.text).startsWith(want)))) : -1;
  };
  const a = find(choices[0]!, 0);
  const b = a < 0 ? -1 : find(choices[1]!, a + 1);
  if (b < 0) return null;
  // A name at the very end of the video comes a little early: a side seen for half a second is not seen.
  const second = Math.min(said[b]!.startMs - LEAD_MS, durationMs - BOTH_MS);
  const first = Math.max(line.startMs, Math.min(said[a]!.startMs - LEAD_MS, second - GAP_MS));
  return second - first >= GAP_MS ? [Math.round(first), Math.round(second)] : null;
}

/** Cut the photo to the shape of its half, around `subjectX` (aimPhoto chose the place). */
export async function cutHalf(photo: FoundMedia, dir: string, name: string): Promise<FoundMedia> {
  const file = `${name}-half.jpg`;
  const x = (photo.subjectX ?? 50) / 100;
  const { width: w, height: h } = HALF;
  const crop = `crop='min(iw,ih*${w}/${h})':'min(ih,iw*${h}/${w})':'max(0,min(iw-ow,iw*${x}-ow/2))':'(ih-oh)/2'`;
  await promisify(execFile)("ffmpeg", ["-v", "error", "-y", "-i", path.join(dir, photo.file), "-frames:v", "1", "-vf", `${crop},scale=${w}:${h}:flags=lanczos`, "-q:v", "2", path.join(dir, file)], { timeout: 30_000 });
  return { ...photo, file, subjectX: undefined };
}

/** Its own sounds: a whoosh for each side and a hit for the "VS". */
export function versusSounds(v: NonNullable<V2Props["versus"]>, whoosh: string, hit: string): V2Props["sfx"] {
  return [
    ...v.sides.map((s) => ({ atMs: s.atMs - 60, src: whoosh, volume: 0.3 })),
    { atMs: v.sides[1].atMs + VS_AFTER_MS, src: hit, volume: 0.35 },
  ];
}
/** The video without its split screen (the check of the finished video found a fault there). */
export function withoutVersus(p: V2Props): V2Props {
  const from = p.versus?.startMs;
  return from === undefined ? p : { ...p, versus: null, sfx: p.sfx.filter((s) => s.atMs < from - 100 || !/\/(whoosh|impact)\.wav$/.test(s.src)) };
}
