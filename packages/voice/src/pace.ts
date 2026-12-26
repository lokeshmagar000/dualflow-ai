/**
 * VOICE PACE (2026-12-24; VOICE_PACE=off = not used). The same number of words took 21 s with one Gemini voice and
 * 37 s with the other, so counting words alone cannot give a 25-30 s short. After the voice is made we know its real
 * length: a voice a little outside the range is made a little faster or slower (the pitch stays the same), and every
 * word and scene time moves with it, so the subtitles still match. FFmpeg only: free, no AI request.
 */
import { decodeToPcm } from "./edge";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { buildCues, toSrt, toVtt } from "./subtitles";
import type { Voiceover } from "./voiceover";
import { pcmDurationMs, pcmToWav } from "./wav";

/** More than this sounds unnatural: at most 15% faster, 6% slower (slow speech loses viewers). */
export const PACE_LIMITS = { fastest: 1.15, slowest: 0.94 } as const;

export function voicePaceOn(env: Record<string, string | undefined> = process.env): boolean {
  return (env.VOICE_PACE ?? "").trim().toLowerCase() !== "off";
}

/** 1.1 = play 10% faster. 1 = the length is fine. It aims just inside the range, never further than the limits. */
export function paceFor(durationMs: number, range: { min: number; max: number }): number {
  if (durationMs <= 0) return 1;
  const seconds = durationMs / 1000;
  if (seconds > range.max) return Math.min(PACE_LIMITS.fastest, seconds / (range.max - 0.3));
  if (seconds < range.min) return Math.max(PACE_LIMITS.slowest, seconds / (range.min + 0.3));
  return 1;
}

/** Makes a WAV faster or slower and gives back its raw PCM. */
export type Stretch = (wav: Buffer, pace: number) => Promise<Buffer>;

/** Run a WAV through an FFmpeg audio filter and give back its raw PCM. */
async function filterWav(wav: Buffer, filter: string): Promise<Buffer> {
  const dir = await mkdtemp(path.join(tmpdir(), "dualflow-pace-"));
  try {
    const file = path.join(dir, "voice.wav");
    await writeFile(file, wav);
    return await decodeToPcm(file, ["-af", filter]);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

/** FFmpeg's atempo: the speed changes, the pitch does not. */
const ffmpegStretch: Stretch = (wav, pace) => filterWav(wav, `atempo=${pace.toFixed(4)}`);

/** STORY MOOD: less rumble and mud, clearer consonants, even loudness (makeup = as loud as before, so the music keeps its place). The length stays the same, so all word times stay right. */
const CLEAR_VOICE = "highpass=f=75,equalizer=f=280:t=q:w=1:g=-1.5,equalizer=f=3600:t=q:w=1:g=2,acompressor=threshold=-20dB:ratio=2:attack=12:release=140:makeup=1.6,alimiter=limit=0.84:level=disabled";

/** A cleaner voice. If FFmpeg fails, the voice is used as it is. */
export async function clearVoice(vo: Voiceover): Promise<Voiceover> {
  try {
    const pcm = await filterWav(vo.wav, CLEAR_VOICE);
    if (Math.abs(pcmDurationMs(pcm) - vo.durationMs) > 30) throw new Error("the length changed");
    return { ...vo, wav: pcmToWav(pcm) };
  } catch (err) {
    console.warn(`[voice] sound not cleaned (${(err as Error).message.slice(0, 160)}).`);
    return vo;
  }
}

/** The voiceover at the right pace. If FFmpeg fails, the voice is used as it is: pace is a bonus, never a stopped video. */
export async function fitPace(vo: Voiceover, range: { min: number; max: number }, stretch: Stretch = ffmpegStretch): Promise<Voiceover> {
  const pace = paceFor(vo.durationMs, range);
  if (Math.abs(pace - 1) < 0.01) return vo;
  try {
    const pcm = await stretch(vo.wav, pace);
    const durationMs = pcmDurationMs(pcm);
    const ratio = durationMs / vo.durationMs; // the real change, so the times never drift
    if (Math.abs(ratio * pace - 1) > 0.03) throw new Error(`unexpected length ${durationMs} ms`);
    const at = (ms: number) => Math.min(durationMs, Math.round(ms * ratio));
    const words = vo.words.map((w) => ({ ...w, startMs: at(w.startMs), endMs: at(w.endMs) }));
    const cues = buildCues(words);
    console.log(`[voice] pace x${pace.toFixed(2)}: ${(vo.durationMs / 1000).toFixed(1)} s -> ${(durationMs / 1000).toFixed(1)} s`);
    return {
      ...vo,
      wav: pcmToWav(pcm),
      durationMs,
      words,
      scenes: vo.scenes.map((s) => ({ ...s, startMs: at(s.startMs), endMs: at(s.endMs) })),
      cues,
      srt: toSrt(cues),
      vtt: toVtt(cues),
    };
  } catch (err) {
    console.warn(`[voice] pace not changed (${(err as Error).message.slice(0, 160)}).`);
    return vo;
  }
}
