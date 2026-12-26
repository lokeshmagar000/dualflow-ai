/**
 * REAL WORD TIMES for a voice that does not give any (Gemini).
 *
 * How it works, in short:
 *   1. The free Edge voice reads the same text. Edge tells us exactly when it says each word.
 *   2. We turn both recordings into "sound pictures": 100 small lists of numbers per second that say which
 *      sound is heard (MFCC, the classic feature of speech recognition), not who says it.
 *   3. "Dynamic time warping" stretches one recording over the other until the same sounds lie on each other.
 *   4. Now every word time of Edge can be moved to our recording.
 * It works the same for Nepali and English, needs no AI request and no download, and costs $0.
 * If something looks wrong, the caller keeps the old, estimated times: a subtitle is never lost.
 */
import type { Language } from "@dualflow/shared";
import { buildCues, toSrt, toVtt } from "./subtitles";
import type { VoiceProvider, WordTiming } from "./types";
import type { SceneTiming, Voiceover } from "./voiceover";
import { BYTES_PER_SAMPLE, pcmDurationMs, SAMPLE_RATE, wavToPcm } from "./wav";

export const HOP_MS = 10;
const HOP = (SAMPLE_RATE * HOP_MS) / 1000;
const WINDOW = 600; // 25 ms
const FFT = 1024;
const MELS = 28;
const COEFFS = 13;

/** In-place FFT (radix 2). */
function fft(re: Float64Array, im: Float64Array): void {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j]!, re[i]!];
      [im[i], im[j]] = [im[j]!, im[i]!];
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const angle = (-2 * Math.PI) / len;
    for (let k = 0; k < len / 2; k++) {
      const wr = Math.cos(angle * k);
      const wi = Math.sin(angle * k);
      for (let i = k; i < n; i += len) {
        const j = i + len / 2;
        const xr = re[j]! * wr - im[j]! * wi;
        const xi = re[j]! * wi + im[j]! * wr;
        re[j] = re[i]! - xr;
        im[j] = im[i]! - xi;
        re[i]! += xr;
        im[i]! += xi;
      }
    }
  }
}

const mel = (f: number) => 2595 * Math.log10(1 + f / 700);
const unmel = (m: number) => 700 * (10 ** (m / 2595) - 1);
const EDGES = Array.from({ length: MELS + 2 }, (_, i) => (unmel(mel(80) + ((mel(7600) - mel(80)) * i) / (MELS + 1)) * FFT) / SAMPLE_RATE);
const HANN = Float64Array.from({ length: WINDOW }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (WINDOW - 1)));

/** 100 feature lists per second: loudness, 12 sound-colour numbers, and how all of them change. */
export function soundPicture(pcm: Buffer): Float32Array[] {
  const samples = Math.floor(pcm.length / BYTES_PER_SAMPLE);
  const count = Math.max(1, Math.floor(samples / HOP));
  const base: Float32Array[] = [];
  const re = new Float64Array(FFT);
  const im = new Float64Array(FFT);
  for (let f = 0; f < count; f++) {
    re.fill(0);
    im.fill(0);
    const from = f * HOP - WINDOW / 2;
    for (let i = 0; i < WINDOW; i++) {
      const at = from + i;
      if (at < 1 || at >= samples) continue;
      const x = pcm.readInt16LE(at * 2) - 0.97 * pcm.readInt16LE((at - 1) * 2);
      re[i] = (x / 32768) * HANN[i]!;
    }
    fft(re, im);
    const bands = new Float64Array(MELS);
    for (let m = 0; m < MELS; m++) {
      const [a, b, c] = [EDGES[m]!, EDGES[m + 1]!, EDGES[m + 2]!];
      let sum = 0;
      for (let k = Math.ceil(a); k <= Math.floor(c); k++) sum += (re[k]! ** 2 + im[k]! ** 2) * (k <= b ? (k - a) / (b - a) : (c - k) / (c - b));
      bands[m] = Math.log(sum + 1e-6);
    }
    const row = new Float32Array(COEFFS);
    for (let c = 0; c < COEFFS; c++) for (let m = 0; m < MELS; m++) row[c]! += bands[m]! * Math.cos((Math.PI * c * (m + 0.5)) / MELS);
    base.push(row);
  }
  // Same average and spread for both voices, so a woman and a man can be compared.
  for (let c = 0; c < COEFFS; c++) {
    let mean = 0;
    for (const r of base) mean += r[c]! / count;
    let spread = 0;
    for (const r of base) spread += (r[c]! - mean) ** 2 / count;
    const k = 1 / Math.max(1e-6, Math.sqrt(spread));
    for (const r of base) r[c] = (r[c]! - mean) * k;
  }
  return base.map((r, f) => {
    const before = base[Math.max(0, f - 2)]!;
    const after = base[Math.min(count - 1, f + 2)]!;
    const out = new Float32Array(COEFFS * 2);
    for (let c = 0; c < COEFFS; c++) {
      out[c] = r[c]! * (c === 0 ? 1.5 : 1); // loudness counts a little more: it finds the pauses
      out[COEFFS + c] = (after[c]! - before[c]!) * 0.7;
    }
    return out;
  });
}

/** Which frames of `b` are tried for every frame of `a`: `half` frames on both sides of `centre`. */
type Path = { centre: ArrayLike<number>; half: number };

/**
 * Dynamic time warping. Gives for every frame of `a` the matching frame of `b`, and the average distance.
 * Only pairs near the diagonal are tried (`band`, a part of the length), which is faster and safer. With `path`
 * only pairs near that path are tried and stored, so a recording of many minutes needs little time and memory.
 */
export function warp(a: Float32Array[], b: Float32Array[], band = 0.35, path?: Path): { match: Float32Array; cost: number } {
  const n = a.length;
  const m = b.length;
  const half = path?.half ?? Math.max(30, Math.round(m * band));
  const from = new Int32Array(n); // the first frame of `b` that is tried, per row
  for (let i = 0; i < n; i++) from[i] = Math.max(0, (path ? Math.round(path.centre[i]!) : Math.round((i / Math.max(1, n - 1)) * (m - 1))) - half);
  const width = Math.min(m, 2 * half + 1);
  const steps = new Uint8Array(n * width); // 0 = both, 1 = only a, 2 = only b
  let prev = new Float64Array(m).fill(Infinity);
  let cur = new Float64Array(m).fill(Infinity);
  for (let i = 0; i < n; i++) {
    cur.fill(Infinity);
    for (let j = from[i]!; j < Math.min(m, from[i]! + width); j++) {
      const x = a[i]!;
      const y = b[j]!;
      let d = 0;
      for (let k = 0; k < x.length; k++) d += (x[k]! - y[k]!) ** 2;
      d = Math.sqrt(d);
      if (i === 0 && j === 0) {
        cur[0] = d;
        continue;
      }
      // A diagonal step covers both recordings, so it may cost a little more than one side step, not double.
      const both = i > 0 && j > 0 ? prev[j - 1]! + d * 1.4 : Infinity;
      const onlyA = i > 0 ? prev[j]! + d : Infinity;
      const onlyB = j > 0 ? cur[j - 1]! + d : Infinity;
      const best = Math.min(both, onlyA, onlyB);
      cur[j] = best;
      steps[i * width + j - from[i]!] = best === both ? 0 : best === onlyA ? 1 : 2;
    }
    [prev, cur] = [cur, prev];
  }
  const sum = new Float32Array(n);
  const hits = new Float32Array(n);
  let i = n - 1;
  let j = m - 1;
  for (;;) {
    sum[i]! += j;
    hits[i]! += 1;
    if (i === 0 && j === 0) break;
    const s = steps[i * width + j - from[i]!]!;
    if (s !== 2 && i > 0) i--;
    if (s !== 1 && j > 0) j--;
  }
  return { match: sum.map((s, k) => s / Math.max(1, hits[k]!)), cost: prev[m - 1]! / (n + m) };
}

/** One frame for every `ROUGH` frames: their average. */
const ROUGH = 10;
const roughly = (rows: Float32Array[]) =>
  Array.from({ length: Math.ceil(rows.length / ROUGH) }, (_, k) => {
    const part = rows.slice(k * ROUGH, (k + 1) * ROUGH);
    return part[0]!.map((_, c) => part.reduce((sum, r) => sum + r[c]!, 0) / part.length);
  });

/**
 * `warp` for a recording of many minutes (a full video). All pairs of 4 minutes would need about 500 MB, so it is done
 * twice: first roughly, with 10 frames a second, then exactly, but only within 3 seconds of the rough answer.
 */
export function warpLong(a: Float32Array[], b: Float32Array[]): { match: Float32Array; cost: number } {
  const rough = warp(roughly(a), roughly(b), 0.25).match;
  const centre = a.map((_, i) => {
    const k = Math.max(0, Math.min(rough.length - 1, (i - (ROUGH - 1) / 2) / ROUGH));
    const lo = Math.floor(k);
    const hi = Math.min(rough.length - 1, lo + 1);
    return (rough[lo]! + (rough[hi]! - rough[lo]!) * (k - lo)) * ROUGH + (ROUGH - 1) / 2;
  });
  return warp(a, b, 0, { centre, half: 3000 / HOP_MS });
}

/** Only letters and digits count when two word lists are compared ("Nepal." = "nepal"). */
const letters = (text: string) => text.normalize("NFC").toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu, "").length;

/**
 * Edge may split words in another way than our text. Both lists hold the same letters in the same order,
 * so a word is found by its place in the letters.
 */
export function wordsByLetters(ours: string[], reference: WordTiming[]): WordTiming[] {
  const refTotal = reference.reduce((s, w) => s + letters(w.text), 0);
  const total = ours.reduce((s, w) => s + letters(w), 0);
  if (!refTotal || !total) return [];
  const at = (place: number, end: boolean): number => {
    let done = 0;
    for (const w of reference) {
      const size = letters(w.text);
      if (size && (end ? place <= done + size + 1e-6 : place < done + size - 1e-6)) return w.startMs + ((w.endMs - w.startMs) * Math.max(0, place - done)) / size;
      done += size;
    }
    return reference.at(-1)!.endMs;
  };
  let done = 0;
  return ours.map((text) => {
    const from = (done / total) * refTotal;
    done += letters(text);
    return { text, startMs: at(from, false), endMs: at((done / total) * refTotal, true) };
  });
}

/** Move the word times of `reference` (another voice, same text) to our recording. */
export function alignWords(ourText: string, ourPcm: Buffer, referencePcm: Buffer, reference: WordTiming[]): { words: WordTiming[]; cost: number } {
  const a = soundPicture(referencePcm);
  const b = soundPicture(ourPcm);
  const { match, cost } = warp(a, b);
  const move = (ms: number) => {
    const f = Math.min(match.length - 1, Math.max(0, ms / HOP_MS));
    const lo = Math.floor(f);
    const hi = Math.min(match.length - 1, lo + 1);
    return (match[lo]! + (match[hi]! - match[lo]!) * (f - lo)) * HOP_MS;
  };
  const words = wordsByLetters(ourText.trim().split(/\s+/).filter(Boolean), reference).map((w) => ({
    text: w.text,
    startMs: Math.round(move(w.startMs)),
    endMs: Math.round(move(w.endMs)),
  }));
  return { words, cost };
}

/** REAL_WORD_TIMES=off = the estimated word times, as before. */
export function realWordTimesOn(env: Record<string, string | undefined> = process.env): boolean {
  return (env.REAL_WORD_TIMES ?? "").trim().toLowerCase() !== "off";
}

/** Above this average distance the voices do not say the same words. Measured on 30 scenes: same text 3.0-3.9, other text mostly 4.0-4.3. */
export const MAX_COST = 3.95;
const MIN_WORD_MS = 60;

const cut = (pcm: Buffer, fromMs: number, toMs: number) => {
  const at = (ms: number) => Math.max(0, Math.min(pcm.length, Math.round((ms / 1000) * SAMPLE_RATE) * BYTES_PER_SAMPLE));
  return pcm.subarray(at(fromMs), at(toMs));
};

/** Every word starts after the one before it, stays inside its scene and is on screen long enough to see. */
export function tidyWords(words: WordTiming[], startMs: number, endMs: number): WordTiming[] {
  const out: WordTiming[] = [];
  for (const [i, w] of words.entries()) {
    const latest = Math.max(startMs, endMs - (words.length - i) * MIN_WORD_MS); // leave room for the words after this one
    const from = Math.min(latest, Math.max(w.startMs, i ? out[i - 1]!.startMs + MIN_WORD_MS : startMs));
    out.push({ text: w.text, startMs: from, endMs: Math.max(from + MIN_WORD_MS, Math.min(endMs, w.endMs)) });
  }
  for (let i = 0; i + 1 < out.length; i++) out[i]!.endMs = Math.min(out[i]!.endMs, out[i + 1]!.startMs);
  return out;
}

/** Longer recordings are compared in two steps (warpLong). */
const WHOLE_MAX_MS = 90_000;
/** A scene border this far from where the words change is wrong. */
const BORDER_OFF_MS = 400;

/**
 * Where each scene really ends. The voice is one recording that was cut at its pauses, and a cut can land on the wrong
 * pause: then every subtitle and picture after it is seconds off, and looking at one scene alone cannot repair it.
 * So the WHOLE recording is compared with the whole reference. Returns null when the borders are right.
 */
export function betterBorders(ourPcm: Buffer, refPcm: Buffer, refScenes: WordTiming[][], old: SceneTiming[]): SceneTiming[] | null {
  const total = pcmDurationMs(ourPcm);
  if (refScenes.length !== old.length || refScenes.length < 2 || refScenes.some((w) => !w.length)) return null;
  const [ref, ours] = [soundPicture(refPcm), soundPicture(ourPcm)];
  const { match } = total > WHOLE_MAX_MS ? warpLong(ref, ours) : warp(ref, ours, 0.25);
  const move = (ms: number) => match[Math.min(match.length - 1, Math.max(0, Math.round(ms / HOP_MS)))]! * HOP_MS;
  const out = old.map((s) => ({ ...s }));
  let changed = false;
  for (let i = 0; i + 1 < out.length; i++) {
    const end = move(refScenes[i]!.at(-1)!.endMs);
    const next = Math.max(end, move(refScenes[i + 1]![0]!.startMs));
    const border = (end + next) / 2;
    if (Math.abs(border - (old[i]!.endMs + old[i + 1]!.startMs) / 2) < BORDER_OFF_MS) continue;
    changed = true;
    out[i]!.endMs = out[i + 1]!.startMs = Math.round(border);
  }
  const inOrder = out.every((s, i) => s.endMs - s.startMs >= 200 && (i === 0 || s.startMs >= out[i - 1]!.endMs));
  return changed && inOrder ? out : null;
}

/**
 * The voiceover with real word times. `reference` = a voice that gives word times (Edge). It is only listened to by
 * this code, never heard in the video. Each scene is checked alone; a scene that does not fit keeps its old times.
 */
export async function useRealWordTimes(
  vo: Voiceover,
  language: Language,
  scenes: { order: number; text: string }[],
  reference: VoiceProvider,
  waitMs = 90_000,
): Promise<Voiceover> {
  let timer: NodeJS.Timeout | undefined;
  try {
    const tooLate = new Promise<never>((_, reject) => (timer = setTimeout(() => reject(new Error("the reference voice took too long")), waitMs)));
    const ref = await Promise.race([reference.speak(scenes.map((s) => s.text.trim()).join("\n"), language), tooLate]);
    const pcm = wavToPcm(vo.wav);
    const texts = scenes.map((s) => s.text.trim().split(/\s+/).filter(Boolean));
    const refWords = wordsByLetters(texts.flat(), ref.words);
    if (refWords.length !== vo.words.length) throw new Error(`${refWords.length} words instead of ${vo.words.length}`);

    const refScenes: WordTiming[][] = [];
    for (const t of texts) refScenes.push(refWords.slice(refScenes.flat().length, refScenes.flat().length + t.length));

    /** Each scene alone, inside its borders. `cost` = how badly the voices fit (small = good). */
    const inBorders = (borders: SceneTiming[]) => {
      const words: WordTiming[] = [];
      let first = 0;
      let done = 0;
      let sum = 0;
      for (const [i, scene] of scenes.entries()) {
        const count = texts[i]!.length;
        const old = vo.words.slice(first, first + count);
        const mine = refScenes[i]!;
        first += count;
        const timing = borders.find((s) => s.order === scene.order);
        if (!timing || !count) {
          words.push(...old);
          continue;
        }
        const from = Math.max(0, mine[0]!.startMs - 100);
        const { words: moved, cost } = alignWords(
          texts[i]!.join(" "),
          cut(pcm, timing.startMs, timing.endMs),
          cut(ref.pcm, from, mine.at(-1)!.endMs + 100),
          mine.map((w) => ({ ...w, startMs: w.startMs - from, endMs: w.endMs - from })),
        );
        sum += cost;
        if (cost > MAX_COST) {
          console.log(`[words] scene ${scene.order}: the voices do not match (${cost.toFixed(1)}), estimated times kept`);
          words.push(...(borders === vo.scenes ? old : tidyWords(old, timing.startMs, timing.endMs)));
          continue;
        }
        done++;
        words.push(...tidyWords(moved.map((w) => ({ ...w, startMs: w.startMs + timing.startMs, endMs: w.endMs + timing.startMs })), timing.startMs, timing.endMs));
      }
      return { words, done, cost: sum / scenes.length };
    };

    let borders = vo.scenes;
    let best = inBorders(borders);
    const better = betterBorders(pcm, ref.pcm, refScenes, borders);
    if (better) {
      const again = inBorders(better);
      if (again.cost < best.cost) {
        console.log(`[words] scene borders repaired: ${borders.map((s) => (s.endMs / 1000).toFixed(1)).join(" ")} -> ${better.map((s) => (s.endMs / 1000).toFixed(1)).join(" ")} s`);
        borders = better;
        best = again;
      }
    }
    const { words, done } = best;
    console.log(`[words] real word times in ${done} of ${scenes.length} scenes`);
    const cues = buildCues(words);
    return { ...vo, words, scenes: borders, cues, srt: toSrt(cues), vtt: toVtt(cues) };
  } catch (err) {
    console.warn(`[words] estimated word times kept (${(err as Error).message.slice(0, 160)}).`);
    return vo;
  } finally {
    clearTimeout(timer);
  }
}
