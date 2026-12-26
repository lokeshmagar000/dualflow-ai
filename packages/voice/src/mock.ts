/**
 * PRACTICE VOICE (VOICE_PROVIDER=mock)
 *
 * Makes a "fake voice": a soft beep at the start of every word, then quiet.
 * It costs nothing and needs no key, but the timings behave like a real voice,
 * so subtitles, scene times and the player can all be tested.
 */
import type { Language } from "@dualflow/shared";
import type { SpeechResult, VoiceProvider, WordTiming } from "./types";
import { SAMPLE_RATE, BYTES_PER_SAMPLE } from "./wav";

/**
 * Count "letters as people see them" (graphemes). In Devanagari, "क्षि" is
 * several Unicode code points but one visible letter group, so .length would lie.
 */
const graphemes = new Intl.Segmenter(undefined, { granularity: "grapheme" });
function visibleLength(word: string): number {
  return [...graphemes.segment(word)].length;
}

const ONES = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];

/** 848 -> ["eight", "hundred", "forty", "eight"] */
function sayNumber(n: number): string[] {
  if (n < 20) return [ONES[n]!];
  if (n < 100) return [TENS[Math.floor(n / 10)]!, ...(n % 10 ? [ONES[n % 10]!] : [])];
  for (const [size, name] of [[1e9, "billion"], [1e6, "million"], [1e3, "thousand"], [100, "hundred"]] as const) {
    if (n >= size) return [...sayNumber(Math.floor(n / size)), name, ...(n % size ? sayNumber(n % size) : [])];
  }
  return [];
}

/**
 * The words a voice really says for a number: "8,848.86" is 9 words and takes 3 seconds, not 8 letters.
 * Without this the cut between two scenes landed 3 seconds too early after such a number (test video, 2026-12-25).
 * The English words are used for Nepali too: only the length counts, and it is about the same.
 */
export function spokenNumber(word: string): string[] | null {
  const plain = word.replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x966));
  const m = /(\d[\d,]*)(?:\.(\d+))?/.exec(plain);
  if (!m || m[1]!.replace(/,/g, "").length > 12) return null;
  const n = Number(m[1]!.replace(/,/g, ""));
  // "1953" and "2020" are said as two short numbers, like a year.
  const year = !m[1]!.includes(",") && !m[2] && n >= 1100 && n < 2100 && n % 1000 >= 10;
  const out = year ? [...sayNumber(Math.floor(n / 100)), ...sayNumber(n % 100)] : sayNumber(n);
  if (m[2]) out.push("point", ...[...m[2]].map((d) => ONES[Number(d)]!));
  if (plain.includes("%")) out.push("percent");
  return out;
}

/** Rough speaking speed: a fixed part plus a bit for every visible letter. */
function wordMs(word: string, language: Language): number {
  const perLetter = language === "ne" ? 85 : 65; // Nepali letters carry more sound each
  const spoken = spokenNumber(word);
  if (spoken) return spoken.reduce((ms, w) => ms + 120 + w.length * 65, 0) + (spoken.length - 1) * GAP_MS;
  return 120 + visibleLength(word) * perLetter;
}

const GAP_MS = 60; // tiny pause between words
const SENTENCE_PAUSE_MS = 250; // longer pause after . ! ? ।

export function estimateWords(text: string, language: Language): WordTiming[] {
  const words: WordTiming[] = [];
  let t = 0;
  for (const word of text.trim().split(/\s+/).filter(Boolean)) {
    const len = wordMs(word, language);
    words.push({ text: word, startMs: t, endMs: t + len });
    t += len + GAP_MS + (/[.!?।]$/.test(word) ? SENTENCE_PAUSE_MS : 0);
  }
  return words;
}

/** Write a short, quiet 440 Hz beep into the PCM buffer at a given time. */
function beep(pcm: Buffer, atMs: number) {
  const start = Math.floor((atMs / 1000) * SAMPLE_RATE);
  const length = Math.floor(0.04 * SAMPLE_RATE); // 40 ms
  for (let i = 0; i < length; i++) {
    const offset = (start + i) * BYTES_PER_SAMPLE;
    if (offset + 2 > pcm.length) break;
    const fade = 1 - i / length; // fade out so it does not click
    const value = Math.sin((2 * Math.PI * 440 * i) / SAMPLE_RATE) * 3000 * fade;
    pcm.writeInt16LE(Math.round(value), offset);
  }
}

export const mockVoice: VoiceProvider = {
  name: "mock",
  voiceFor: (language) => `practice-${language}`,
  costUsd: () => 0,
  async speak(text, language): Promise<SpeechResult> {
    const words = estimateWords(text, language);
    const durationMs = (words.at(-1)?.endMs ?? 0) + 200;
    const samples = Math.ceil((durationMs / 1000) * SAMPLE_RATE);
    const pcm = Buffer.alloc(samples * BYTES_PER_SAMPLE);
    for (const w of words) beep(pcm, w.startMs);
    return { pcm, words, durationMs };
  },
};
