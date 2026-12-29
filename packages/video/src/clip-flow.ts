/**
 * CLIP FLOW (owner's idea, 2026-12-28; CLIP_FLOW=off = before): the timing of a short whose base is a moving clip.
 *
 * Before: every shot had its own picture, so a 1-minute clip was used once for 2 seconds and most shots were photos. Now:
 *   - the clip runs while the script stays on the subject, a few seconds at a time, then another clip of the same subject;
 *   - the voice names a person: their photo is shown for a moment. It names another animal, place or thing: the picture
 *     changes to that one until the line ends;
 *   - then the SAME clip goes on from the frame where it stopped (`atSec`), so a long clip carries several lines;
 *   - the pace follows the line: a hook cuts fast, a reveal stays calm (PACE).
 *
 * This file only plans times. It never picks pictures: the clips and photos it gets have already passed the checks for the
 * right subject and place. A line without a fitting clip is left out, and the caller fills it the way from before.
 */
import type { Media, VideoWord } from "./types";
import { plain, type CameraMove, type TransitionKind, type V2Shot } from "./v2types";

export type FlowLine = { order: number; purpose: string | null; startMs: number; endMs: number; /** A big number stands on this line. */ card?: boolean };
/** A checked moving clip, the lines (scene orders) it may stand under, and the lines it was searched for. */
export type FlowClip = { media: Media & { durationSec: number }; orders: number[]; best?: number[]; /** The subject is far enough away for a closer view. */ canCloser?: boolean; /** The subject is small in the picture: its closer view may go much closer. */ small?: boolean; /** Free space above the subject for a big number. Left out = the same as canCloser. */ room?: boolean };
/**
 * A checked picture for one spoken word: "full" fills the screen, "card" is a framed photo over the running clip.
 * `hold` "line" = the script moved on to this thing, so it stays until the line ends (a "word" picture leaves sooner).
 */
export type CutIn = { order: number; word: string; media: Media; style: "full" | "card"; hold?: "word" | "line" };
/** A planned shot and the line it belongs to. */
export type FlowShot = V2Shot & { order: number };

type Pace = {
  /** One view of the clip stays at most this long; then the same clip goes on in a closer (or wider) view. */
  viewMs: number;
  /** How fast the clip plays. */
  speed: number;
  /** How a NEW clip comes in on this line. */
  transition: TransitionKind;
};
const NORMAL: Pace = { viewMs: 3200, speed: 1, transition: "blur" };
const PACE: Record<string, Pace> = {
  hook: { viewMs: 1900, speed: 1.25, transition: "cut" },
  open_loop: { viewMs: 2400, speed: 1, transition: "whip" },
  payoff: { viewMs: 4500, speed: 0.8, transition: "flash" },
  loop_back: { viewMs: 3200, speed: 1, transition: "whip" },
  call_to_action: { viewMs: 3200, speed: 1, transition: "whip" },
};
export const paceOf = (purpose: string | null): Pace => PACE[purpose ?? ""] ?? NORMAL;

/** How long a cut-in stays: long enough to see it, short enough that the clip is still the story. */
const CUT_IN_MS = { min: 1300, max: 2400, line: 4500, photo: 2800 };
/** It lands just before its word, as number cards do. */
const LEAD_MS = 120;
/** A shorter piece of clip than this between two cuts is a flicker. */
const MIN_PIECE_MS = 500;
const CLOSER = 1.28;
/** Of a small subject a cut to 1.28 is hardly seen (sample of 28 Dec: one waterhole for 7 seconds). */
const MUCH_CLOSER = 1.5;
/** Most viewers leave in these seconds, so every line that starts here gets another clip than the line before. */
const EARLY_MS = 8000;
/** One clip carries this much in a row; then another clip of the subject has its turn, when there is one. */
const MAX_RUN_MS = 8000;
/** And this much in the whole video, so one clip never becomes the video. */
const MAX_TOTAL_MS = 11000;

type Window = { startMs: number; endMs: number; cutIn: CutIn };

/** Nepali adds endings to a word ("राजा" -> "राजालाई"), so the start of the spoken word is enough. */
const isWord = (spoken: string, want: string) => spoken === want || (want.length >= 3 && spoken.startsWith(want));

/** When the picture of a spoken word is on screen, or null when the voice does not say the word in its line. */
export function cutInWindow(cutIn: CutIn, line: FlowLine, words: VideoWord[]): Window | null {
  const want = plain(cutIn.word);
  const said = words.find((w) => w.startMs >= line.startMs - 150 && w.startMs < line.endMs && isWord(plain(w.text), want));
  if (!said || !want) return null;
  let startMs = Math.max(line.startMs, said.startMs - LEAD_MS);
  const wanted = cutIn.hold === "line" ? startMs + (cutIn.media.kind === "video" ? CUT_IN_MS.line : CUT_IN_MS.photo) : Math.max(startMs + CUT_IN_MS.min, Math.min(said.endMs + 500, startMs + CUT_IN_MS.max));
  let endMs = Math.min(line.endMs, wanted);
  if (startMs - line.startMs < MIN_PIECE_MS) startMs = line.startMs;
  if (line.endMs - endMs < MIN_PIECE_MS) endMs = line.endMs;
  // The word stands at the very end of the line: the picture comes a little early rather than not at all.
  if (endMs - startMs < CUT_IN_MS.min) startMs = Math.max(line.startMs, endMs - CUT_IN_MS.min);
  if (startMs - line.startMs < MIN_PIECE_MS) startMs = line.startMs;
  return endMs - startMs >= CUT_IN_MS.min - 1 ? { startMs, endMs, cutIn } : null;
}

/** The shots of every line that has a clip with enough unused seconds. A clip is never looped, frozen or shown twice. */
export function planClipFlow(input: { lines: FlowLine[]; words: VideoWord[]; clips: FlowClip[]; cutIns: CutIn[] }): FlowShot[] {
  const position = new Map<string, number>();
  const at = (m: Media) => position.get(m.src) ?? m.atSec ?? 0;
  const left = (m: Media & { durationSec?: number }) => (m.durationSec ?? 0) - 0.1 - at(m);
  const shots: FlowShot[] = [];
  let current: FlowClip | null = null;
  let runMs = 0;
  const usedMs = new Map<FlowClip, number>();
  let closer = false;

  for (const line of input.lines) {
    const pace = paceOf(line.purpose);
    const windows = input.cutIns
      .filter((c) => c.order === line.order)
      .flatMap((c) => cutInWindow(c, line, input.words) ?? [])
      .sort((a, b) => a.startMs - b.startMs)
      .reduce<Window[]>((kept, w) => {
        const before = kept.at(-1);
        if (!before) return [w];
        // "Deer, and crocodiles": the first picture makes room when both can still be seen.
        if (w.startMs < before.endMs) {
          if (w.startMs - before.startMs < CUT_IN_MS.min) return kept;
          before.endMs = w.startMs;
        } else if (w.startMs - before.endMs < MIN_PIECE_MS) before.endMs = w.startMs;
        return [...kept, w];
      }, [])
      // A moving cut-in that is too short for its time would freeze.
      .filter((w) => w.cutIn.media.kind !== "video" || left(w.cutIn.media) >= (w.endMs - w.startMs) / 1000);
    // A full-screen picture stops the clip; under a card the clip runs on.
    const hidden = windows.filter((w) => w.cutIn.style === "full").reduce((sum, w) => sum + w.endMs - w.startMs, 0);
    const baseMs = line.endMs - line.startMs - hidden;
    const needSec = (baseMs / 1000) * pace.speed;
    const fitting: FlowClip[] = input.clips.filter((c) => c.orders.includes(line.order) && left(c.media) >= needSec && (usedMs.get(c) ?? 0) + baseMs <= MAX_TOTAL_MS);
    // A big number over a face hides both (owner's sample, 28 Dec): there a clip with the subject farther away goes first.
    const roomy = line.card ? fitting.filter((c) => c.room ?? c.canCloser !== false) : [];
    const fits = roomy.length ? roomy : fitting;
    // The clip searched for this line, else the one that runs, else (after MAX_RUN_MS) the one with the most left.
    const own: FlowClip | undefined = fits.find((c) => c.best?.includes(line.order));
    const other: FlowClip | undefined = [...fits].filter((c) => c !== current).sort((a, b) => left(b.media) - left(a.media))[0];
    const running: FlowClip | undefined = current && fits.includes(current) ? current : undefined;
    const early = line.startMs > 0 && line.startMs < EARLY_MS;
    const clip: FlowClip | undefined = (early && own === current ? other : own) ?? (early ? other : undefined) ?? (running && runMs + baseMs <= MAX_RUN_MS ? running : (other ?? running));
    if (!clip) {
      current = null;
      continue;
    }
    const newClip = clip !== current;
    // A clip that comes back begins with the view it did not begin with before.
    const again = newClip && usedMs.has(clip);
    if (newClip) runMs = 0;
    runMs += baseMs;
    usedMs.set(clip, (usedMs.get(clip) ?? 0) + baseMs);
    current = clip;

    let first = true;
    const run = (startMs: number, endMs: number, inset?: Media) => {
      if (endMs <= startMs) return;
      // Without a closer view a cut would only be a jump: the clip runs through.
      const n = inset || clip.canCloser === false ? 1 : Math.max(1, Math.ceil((endMs - startMs - 300) / pace.viewMs));
      for (let i = 0; i < n; i++) {
        const from = Math.round(startMs + ((endMs - startMs) * i) / n);
        const to = Math.round(startMs + ((endMs - startMs) * (i + 1)) / n);
        const atSec = at(clip.media);
        // A new view: wide on a new clip, then closer and wide in turns.
        closer = first && newClip ? again && !line.card : !closer;
        const move: CameraMove = line.purpose === "payoff" || line.purpose === "hook" ? "push" : "still";
        shots.push({
          order: line.order,
          startMs: from,
          endMs: to,
          media: { ...clip.media, atSec: Math.round(atSec * 1000) / 1000 },
          move,
          transition: shots.length && first && (newClip || line.purpose === "payoff") ? pace.transition : "cut",
          speed: pace.speed,
          ...(closer && !inset && clip.canCloser !== false ? { crop: clip.small && (!line.card || early) ? MUCH_CLOSER : CLOSER } : {}),
          ...(inset ? { inset } : {}),
        });
        position.set(clip.media.src, atSec + ((to - from) / 1000) * pace.speed);
        first = false;
      }
    };
    let time = line.startMs;
    for (const w of windows) {
      run(time, w.startMs);
      const { media, style, hold } = w.cutIn;
      if (style === "card") run(w.startMs, w.endMs, media);
      else {
        const video = media.kind === "video";
        shots.push({
          order: line.order,
          startMs: w.startMs,
          endMs: w.endMs,
          media: video ? { ...media, atSec: at(media) } : media,
          move: video ? "still" : "push",
          // Another subject swings in; a picture for one word only zooms in.
          transition: !shots.length ? "cut" : hold === "line" ? "whip" : "zoom",
          ...(video ? { speed: 1 } : {}),
        });
        if (video) position.set(media.src, at(media) + (w.endMs - w.startMs) / 1000);
      }
      time = w.endMs;
    }
    run(time, line.endMs);
  }
  return shots;
}
