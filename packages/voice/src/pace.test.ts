import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { fitPace, PACE_LIMITS, paceFor, voicePaceOn, type Stretch } from "./pace";
import { buildCues, toSrt, toVtt } from "./subtitles";
import { pcmDurationMs, pcmToWav, SAMPLE_RATE, wavToPcm } from "./wav";
import type { Voiceover } from "./voiceover";

const range = { min: 25, max: 30 };

/** A quiet tone of `seconds`, with one word per second. */
function voiceOf(seconds: number): Voiceover {
  const pcm = Buffer.alloc(seconds * SAMPLE_RATE * 2);
  for (let i = 0; i < pcm.length / 2; i++) pcm.writeInt16LE(Math.round(4000 * Math.sin((2 * Math.PI * 220 * i) / SAMPLE_RATE)), i * 2);
  const words = Array.from({ length: seconds }, (_, i) => ({ text: `word${i}`, startMs: i * 1000, endMs: i * 1000 + 900 }));
  const cues = buildCues(words);
  const half = (seconds * 1000) / 2;
  return { wav: pcmToWav(pcm), durationMs: seconds * 1000, words, scenes: [{ order: 1, startMs: 0, endMs: half }, { order: 2, startMs: half, endMs: seconds * 1000 }], cues, srt: toSrt(cues), vtt: toVtt(cues), characters: 1, requests: 1 };
}

test("a length inside the range is left alone; outside it the change stays small", () => {
  assert.equal(paceFor(25_000, range), 1);
  assert.equal(paceFor(30_000, range), 1);
  assert.ok(paceFor(32_000, range) > 1.07 && paceFor(32_000, range) < 1.09);
  assert.equal(paceFor(37_600, range), PACE_LIMITS.fastest);
  assert.equal(paceFor(18_000, range), PACE_LIMITS.slowest);
  assert.equal(paceFor(0, range), 1);
  assert.equal(voicePaceOn({ VOICE_PACE: "off" }), false);
  assert.equal(voicePaceOn({}), true);
});

/** Plain code instead of FFmpeg (the CI machine has none): only the length changes, like the real one. */
const cut: Stretch = async (wav, pace) => {
  const pcm = wavToPcm(wav);
  return Buffer.from(pcm.subarray(0, Math.round(pcm.length / 2 / pace) * 2));
};
const hasFfmpeg = (() => {
  try {
    execFileSync("ffmpeg", ["-version"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
})();

/** With FFmpeg on the machine the real sound change is tested too. */
for (const [name, stretch] of [["plain code", cut], ...(hasFfmpeg ? [["FFmpeg", undefined]] : [])] as [string, Stretch | undefined][]) test(`a 33 s voice becomes under 30 s, and words, scenes and subtitles move with the sound (${name})`, async () => {
  const vo = await fitPace(voiceOf(33), range, stretch);
  assert.ok(vo.durationMs > 29_000 && vo.durationMs <= 30_000, String(vo.durationMs));
  assert.equal(pcmDurationMs(wavToPcm(vo.wav)), vo.durationMs);
  const ratio = vo.durationMs / 33_000;
  assert.ok(Math.abs(vo.words[30]!.startMs - 30_000 * ratio) <= 1);
  assert.equal(vo.scenes[1]!.endMs, vo.durationMs);
  assert.ok(vo.words.every((w, i) => i === 0 || w.startMs >= vo.words[i - 1]!.endMs));
  assert.equal(vo.srt, toSrt(vo.cues));
});

test("no FFmpeg: the voice is used as it is", async () => {
  const before = process.env.FFMPEG_PATH;
  process.env.FFMPEG_PATH = "/no/such/ffmpeg";
  try {
    const vo = voiceOf(20);
    assert.equal(await fitPace(vo, range), vo);
  } finally {
    if (before === undefined) delete process.env.FFMPEG_PATH;
    else process.env.FFMPEG_PATH = before;
  }
});
