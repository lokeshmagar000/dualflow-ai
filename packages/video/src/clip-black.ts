/**
 * STOCK CLIPS WITH BLACK IN THEM (2026-12-26). Many stock clips fade in from black, and some are two takes with black between.
 * The Muktinath video showed such a clip from its first frame: about half a second of black screen, twice.
 * The clip is measured with ffmpeg (10 tiny grey pictures a second, no AI), and the video plays only a part without black.
 */
import { execFile } from "node:child_process";
import path from "node:path";
import type { FoundMedia } from "./stock";

const FPS = 10;
const W = 32;
const H = 18;
/** Average brightness (0-255) that nobody sees as a picture. */
const BLACK = 12;
/** A clip darker than this is a night or space picture: its dark frames are meant to be dark. */
const NIGHT = 30;
/** A shorter good part than this is not worth it: the clip stays as it is. */
const MIN_PART_SEC = 1;

/** Brightness of the clip, 10 values a second. */
function brightness(file: string, seconds: number): Promise<number[]> {
  return new Promise((resolve, reject) => {
    execFile(
      "ffmpeg",
      ["-v", "error", "-t", String(seconds), "-i", file, "-an", "-vf", `fps=${FPS},scale=${W}:${H},format=gray`, "-f", "rawvideo", "-"],
      { encoding: "buffer", maxBuffer: 16 * 1024 * 1024, timeout: 60_000 },
      (err, out) => {
        if (err) return reject(err);
        const size = W * H;
        resolve(Array.from({ length: Math.floor(out.length / size) }, (_, i) => out.subarray(i * size, (i + 1) * size).reduce((a, b) => a + b, 0) / size));
      },
    );
  });
}

/**
 * The part to play: the first one without black that is long enough, else the longest one. Fading frames next to the black
 * count as black. Null = no black in it (or a night picture, or nothing better in it): play the clip as it is.
 */
export function clearPart(light: number[], needSec: number): { fromSec: number; toSec: number } | null {
  if (!light.some((v) => v <= BLACK)) return null;
  const median = [...light].sort((a, b) => a - b)[Math.floor(light.length / 2)]!;
  if (median < NIGHT) return null;
  const parts: { from: number; to: number }[] = [];
  let from = -1;
  for (let i = 0; i <= light.length; i++) {
    if (i < light.length && light[i]! >= median * 0.8) {
      if (from < 0) from = i;
    } else if (from >= 0) {
      // A shadow in the middle of a scene is no fade: the part goes on unless the dip reaches black.
      let end = i;
      while (end < light.length && light[end]! > BLACK && light[end]! < median * 0.8) end++;
      if (end < light.length && light[end]! >= median * 0.8) {
        i = end;
        continue;
      }
      // Dark to the end without black: the picture is simply darker there.
      parts.push({ from, to: end >= light.length ? light.length : i });
      from = -1;
      i = end;
    }
  }
  const long = (p: { from: number; to: number }) => (p.to - p.from) / FPS;
  const best = parts.find((p) => long(p) >= needSec + 0.2) ?? [...parts].sort((a, b) => long(b) - long(a))[0];
  if (!best || long(best) < MIN_PART_SEC) return null;
  return { fromSec: best.from / FPS, toSec: best.to / FPS };
}

/** Set `atSec` and `durationSec` of the clips that have black in them. Returns how many. A clip that cannot be read stays as it is. */
export async function skipBlack(clips: { media: FoundMedia; needSec: number }[], dir: string): Promise<number> {
  let changed = 0;
  const todo = [...new Map(clips.map((c) => [c.media, c])).values()];
  const next = async (): Promise<void> => {
    for (let c = todo.shift(); c; c = todo.shift()) {
      const { media, needSec } = c;
      try {
        const seconds = Math.max(12, needSec + 6);
        const light = await brightness(path.join(dir, media.file), seconds);
        const part = clearPart(light, needSec);
        if (!part) continue;
        media.atSec = part.fromSec;
        // The clip goes on after the measured part: its real end stays.
        if (part.toSec < light.length / FPS || !media.durationSec || light.length / FPS < seconds - 0.5) media.durationSec = part.toSec;
        changed++;
      } catch (err) {
        console.warn(`[clips] ${media.file}: could not look for black (${(err as Error).message.slice(0, 120)})`);
      }
    }
  };
  await Promise.all([next(), next(), next()]);
  return changed;
}
