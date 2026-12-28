/**
 * PHOTO DEPTH (part 4): photos in a short move like a filmed scene, and a thumbnail number can stand behind the subject.
 *
 * The work is done by python/photo_depth.py with a free model on our own CPU: no AI request, no cost.
 * Nothing here may stop a video: no Python, no model, a timeout or a bad photo = the photo is shown as before.
 *   PHOTO_DEPTH=off        photos move flat, as before
 *   THUMB_DEPTH=off        thumbnails as before
 *   DEPTH_MODEL=<file>     the model file; not set = both off (the night workflow downloads it)
 */
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { FPS, type Media, type ThumbnailProps } from "./types";
import { SCALE_WORD } from "./thumbstyle";
import type { V2Props } from "./v2types";

type Env = Record<string, string | undefined>;
type Job = { dir: string; url: (name: string) => string };
type Result = { ok: boolean; error?: string; top?: number | null; covered?: number };

const SCRIPT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../python/photo_depth.py");
const TIMEOUT_MS = 5 * 60_000;
/** A shot is on screen a little longer than its time (transitions), so its clip is longer too. */
const EXTRA_MS = 900;

function modelReady(env: Env): boolean {
  return Boolean(env.DEPTH_MODEL && existsSync(env.DEPTH_MODEL));
}
const on = (value: string | undefined) => (value ?? "").trim().toLowerCase() !== "off";
export const photoDepthOn = (env: Env = process.env) => on(env.PHOTO_DEPTH) && modelReady(env);
export const thumbDepthOn = (env: Env = process.env) => on(env.THUMB_DEPTH) && modelReady(env);

/** Run the Python helper. Any problem = null, never an error. */
async function run(items: Record<string, unknown>[], timeoutMs = TIMEOUT_MS): Promise<Result[] | null> {
  try {
    const text = await new Promise<string>((resolve, reject) => {
      const child = spawn(process.env.DEPTH_PYTHON || "python3", [SCRIPT], { stdio: ["pipe", "pipe", "pipe"] });
      // Our own timer: the one of spawn() keeps the program alive for minutes when Python is missing.
      const timer = setTimeout(() => child.kill("SIGKILL"), timeoutMs);
      let out = "";
      let err = "";
      child.stdout.on("data", (d) => (out += d));
      child.stderr.on("data", (d) => (err += d));
      child.stdin.on("error", () => undefined); // the program ended early; "close" tells why
      child.on("error", (err) => {
        clearTimeout(timer);
        reject(err);
      });
      child.on("close", (code) => {
        clearTimeout(timer);
        if (code === 0) resolve(out);
        else reject(new Error(err.trim().split("\n").at(-1) || `stopped (${code ?? "too slow"})`));
      });
      child.stdin.end(JSON.stringify({ items }));
    });
    const results = JSON.parse(text) as Result[];
    return results.length === items.length ? results : null;
  } catch (err) {
    console.warn(`[depth] not used: ${(err as Error).message.slice(0, 200)}`);
    return null;
  }
}

/** The file behind a job url (http://127.0.0.1:PORT/job-1/a.jpg -> <job>/a.jpg). */
const fileOf = (job: Job, src: string) => path.join(job.dir, decodeURIComponent(src.split("/").at(-1)!));

/** Photos that can get depth: normal full-screen photos, not real news photos shown whole. */
const isPlainPhoto = (m: Media | null | undefined): m is Media => m?.kind === "image" && m.fit !== "contain";

/** Give every photo of a short a clip where the camera moves through it. Changes nothing when it cannot. */
export async function addPhotoDepth(props: V2Props, job: Job, size = { width: 1080, height: 1920 }, prefix = ""): Promise<V2Props> {
  if (!photoDepthOn() || !props.cinema || props.wide) return props;
  const picks = props.shots.flatMap((shot, i) => (isPlainPhoto(shot.media) ? [{ shot, i }] : []));
  if (!picks.length) return props;
  const started = Date.now();
  const name = (i: number) => `${prefix}depth-${i}.mp4`;
  const results = await run(
    picks.map(({ shot, i }) => ({
      kind: "clip",
      photo: fileOf(job, shot.media!.src),
      out: path.join(job.dir, name(i)),
      ...size,
      fps: FPS,
      ms: shot.endMs - shot.startMs + EXTRA_MS,
      move: shot.move ?? "push",
      subjectX: shot.media!.subjectX ?? null,
    })),
  );
  if (!results) return props;
  const shots = [...props.shots];
  picks.forEach(({ shot, i }, k) => {
    if (results[k]!.ok) shots[i] = { ...shot, media: { ...shot.media!, depthSrc: job.url(name(i)) } };
    else console.warn(`[depth] shot ${i + 1} stays flat: ${results[k]!.error}`);
  });
  console.log(`[depth] ${props.language}: ${results.filter((r) => r.ok).length} of ${picks.length} photos move with depth (${Math.round((Date.now() - started) / 1000)} s)`);
  return { ...props, shots };
}

/** Units that belong to their number: "8,848.86 M" moves together, never an "M" alone at the bottom. */
const UNITS = /^(m|km|cm|ft|kg|metres?|meters?|feet|miles?|years?|days?|million|मि|मिटर|किमी|किलोमिटर|फिट|वर्ष|दिन|लाख|करोड)[.!]?$/i;

/**
 * The number of a headline that may stand behind the subject ("8,849", "१९५७", "95%"), with its unit when that ends the headline.
 * Only when the words left over still read well: the number stands at the start or at the end of the headline.
 */
export function behindNumber(headline: string): string | null {
  const words = headline.trim().split(/\s+/);
  const i = words.findIndex((w) => /^[0-9०-९][0-9०-९,.]*[%+]?$/.test(w));
  if (i < 0 || words.length < 2) return null;
  if (i === words.length - 1) return words[i]!;
  if (i === words.length - 2 && i > 0 && UNITS.test(words[i + 1]!)) return `${words[i]} ${words[i + 1]}`;
  if (i !== 0) return null;
  return SCALE_WORD.test(words[1]!) && words.length > 2 ? `${words[0]} ${words[1]}` : words[0]!;
}

/** Where the words of a tall thumbnail begin and where the logo ends (px of 1920; see ThumbnailFull.tsx). */
const FREE_TOP = 370;
const FREE_BOTTOM = 1230;
const SIDE = 90;

/** How big the number is: as wide as fits, but not taller than a sixth of the picture. `wide`/`tall` = share of the font size. */
export function behindSize(number: string, language: "ne" | "en") {
  const glyph = language === "ne" ? { wide: 0.62, tall: 0.68 } : { wide: 0.5, tall: 0.88 };
  const letters = [...number].reduce((n, ch) => n + (/[,. ]/.test(ch) ? 0.45 : 1), 0);
  const size = Math.min((1080 - 2 * SIDE) / (letters * glyph.wide), 320 / glyph.tall);
  return { size, width: letters * glyph.wide * size, height: glyph.tall * size, letters: Math.max(1, Math.round(letters)) };
}

/**
 * The thumbnail props with the number behind the subject, when the headline has a number and the photo has a good
 * place for it (sky above a peak, space above an animal). Else the same props: the design before.
 */
export async function addThumbnailDepth(props: ThumbnailProps, job: Job, name = "thumb-cutout"): Promise<ThumbnailProps> {
  const { media } = props;
  const number = behindNumber(props.headline);
  if (!thumbDepthOn() || !props.fullPhoto || props.format !== "SHORT" || !number || !isPlainPhoto(media) || media.subjectZone === "bottom") return props;
  const photo = fileOf(job, media.src);
  const { size, width, height, letters } = behindSize(number, props.language);
  const out = path.join(job.dir, `${name}.png`);
  const [result] = (await run([
    // The same crop as ThumbnailFull.tsx.
    { kind: "cutout", photo, out, width: 1080, height: 1920, subjectX: media.subjectX ?? null, y: media.subjectZone === "top" ? 18 : 50, textWidth: width, textHeight: height, letters, minTop: FREE_TOP, maxTop: FREE_BOTTOM },
  ], 60_000)) ?? [];
  if (!result?.ok || result.top == null) {
    if (result) console.log(`[depth] ${props.language} thumbnail: ${result.error ?? "no good place behind the subject, design as before"}`);
    return props;
  }
  console.log(`[depth] ${props.language} thumbnail: ${number} stands behind the subject (${Math.round((result.covered ?? 0) * 100)}% covered)`);
  return { ...props, behind: { number, src: job.url(`${name}.png`), top: result.top, size, height } };
}
