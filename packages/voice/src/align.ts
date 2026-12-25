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
import type { WordTiming } from "./types";
import { BYTES_PER_SAMPLE, SAMPLE_RATE } from "./wav";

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

/**
 * Dynamic time warping. Gives for every frame of `a` the matching frame of `b`, and the average distance.
 * Only pairs near the diagonal are tried (`band`, a part of the length), which is faster and safer.
 */
export function warp(a: Float32Array[], b: Float32Array[], band = 0.35): { match: Float32Array; cost: number } {
  const n = a.length;
  const m = b.length;
  const half = Math.max(30, Math.round(m * band));
  const steps = new Uint8Array(n * m); // 0 = both, 1 = only a, 2 = only b
  let prev = new Float64Array(m).fill(Infinity);
  let cur = new Float64Array(m).fill(Infinity);
  for (let i = 0; i < n; i++) {
    cur.fill(Infinity);
    const mid = Math.round((i / Math.max(1, n - 1)) * (m - 1));
    for (let j = Math.max(0, mid - half); j <= Math.min(m - 1, mid + half); j++) {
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
      steps[i * m + j] = best === both ? 0 : best === onlyA ? 1 : 2;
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
    const s = steps[i * m + j]!;
    if (s !== 2 && i > 0) i--;
    if (s !== 1 && j > 0) j--;
  }
  return { match: sum.map((s, k) => s / Math.max(1, hits[k]!)), cost: prev[m - 1]! / (n + m) };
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
