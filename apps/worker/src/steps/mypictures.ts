import { execFile } from "node:child_process";
import { rm } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";

/**
 * "My pictures": photos or clips YOU add to a story on the Ready page (for example real photos
 * from the Nepal PM office or the news agency RSS, used with permission). They always win over
 * pictures the robot finds.
 */
export type MyPicture = { key: string; kind: "image" | "video"; credit?: string; name?: string };

/**
 * Which line (scene order, 1, 2, 3...) gets which of your pictures (0, 1, 2...).
 * Lines about the news event (those that would get a news photo) come first, in order; the rest
 * of your pictures are spread evenly over the other lines (never the first line, the hook).
 */
export function pictureSpots(newsLines: boolean[], count: number): Map<number, number> {
  const spots = new Map<number, number>();
  if (count <= 0 || newsLines.length === 0) return spots;
  const orders = newsLines.map((_, i) => i + 1);
  const first = orders.filter((o) => newsLines[o - 1]);
  const others = orders.filter((o) => !newsLines[o - 1] && o > 1);
  const picked = first.slice(0, count);
  const left = count - picked.length;
  if (left > 0 && others.length) {
    const step = others.length / Math.min(left, others.length);
    for (let j = 0; j < Math.min(left, others.length); j++) picked.push(others[Math.floor(j * step)]!);
  }
  picked.forEach((order, k) => spots.set(order, k));
  return spots;
}

/** The most seconds of one of your clips that are kept: no shot in a video is longer than this. */
const CLIP_SECONDS = 30;

/**
 * Phone clips are heavy (4K, 60 frames a second, HEVC, .mov). Make a light copy the video maker reads
 * easily: H.264, 30 frames a second, longest side 1920, no sound. Returns the new file's name, or the old
 * one when ffmpeg cannot read it (then it is used as it is, like before).
 */
export async function easyClip(dir: string, file: string): Promise<string> {
  const out = `${file.replace(/\.[^.]+$/, "")}-light.mp4`;
  // "min(1920,...)": a small clip is never made bigger. "-2" keeps the shape with an even number of pixels.
  const scale = "scale='if(gte(iw,ih),min(1920,iw),-2)':'if(gte(iw,ih),-2,min(1920,ih))',fps=30,format=yuv420p";
  try {
    await promisify(execFile)("ffmpeg", ["-v", "error", "-y", "-i", path.join(dir, file), "-t", String(CLIP_SECONDS), "-vf", scale, "-an", "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-movflags", "+faststart", path.join(dir, out)]);
    return out;
  } catch (err) {
    console.warn(`My pictures: could not make a light copy of ${file} (${(err as Error).message.slice(0, 200)}). Using it as it is.`);
    await rm(path.join(dir, out), { force: true });
    return file;
  }
}
