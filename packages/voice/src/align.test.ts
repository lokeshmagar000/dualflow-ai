import assert from "node:assert/strict";
import { test } from "node:test";
import { alignWords, realWordTimesOn, soundPicture, tidyWords, useRealWordTimes, warp, warpLong, wordsByLetters } from "./align";
import type { WordTiming } from "./types";
import type { Voiceover } from "./voiceover";
import { pcmDurationMs, pcmToWav, SAMPLE_RATE } from "./wav";

/** A "word": its own mix of three tones, so the aligner can tell the words apart. */
const SOUNDS = [[300, 900, 2300], [500, 1500, 2500], [250, 2200, 3000], [700, 1100, 2600], [400, 800, 3300]];
function speech(lengths: number[], gapMs = 80): { pcm: Buffer; words: WordTiming[] } {
  const words: WordTiming[] = [];
  const samples: number[] = [];
  const quiet = (ms: number) => { for (let i = 0; i < (ms / 1000) * SAMPLE_RATE; i++) samples.push(0); };
  quiet(gapMs);
  lengths.forEach((ms, k) => {
    const startMs = Math.round((samples.length / SAMPLE_RATE) * 1000);
    const n = Math.round((ms / 1000) * SAMPLE_RATE);
    for (let i = 0; i < n; i++) {
      const edge = Math.min(1, i / 300, (n - i) / 300);
      samples.push(edge * SOUNDS[k % SOUNDS.length]!.reduce((s, f) => s + Math.sin((2 * Math.PI * f * i) / SAMPLE_RATE) * 5000, 0));
    }
    words.push({ text: `w${k}`, startMs, endMs: startMs + ms });
    quiet(gapMs);
  });
  const pcm = Buffer.alloc(samples.length * 2);
  samples.forEach((s, i) => pcm.writeInt16LE(Math.round(s), i * 2));
  return { pcm, words };
}
const TEXT = "w0 w1 w2 w3 w4";
const near = (a: WordTiming[], b: WordTiming[], ms: number) => a.forEach((w, i) => assert.ok(Math.abs(w.startMs - b[i]!.startMs) <= ms, `${w.text}: ${w.startMs}, real ${b[i]!.startMs}`));

test("word times move to a recording that says the words at another speed", () => {
  const ref = speech([300, 300, 300, 300, 300]);
  const ours = speech([500, 200, 450, 250, 600], 150);
  near(alignWords(TEXT, ours.pcm, ref.pcm, ref.words).words, ours.words, 50);
});

test("a word is found by its letters when Edge splits the words in another way", () => {
  const ref = [{ text: "Nepal", startMs: 0, endMs: 500 }, { text: "s", startMs: 500, endMs: 600 }, { text: "flag", startMs: 700, endMs: 1100 }];
  assert.deepEqual(wordsByLetters(["Nepal's", "flag."], ref), [{ text: "Nepal's", startMs: 0, endMs: 600 }, { text: "flag.", startMs: 700, endMs: 1100 }]);
});

test("words stay in order, inside the scene and long enough to see", () => {
  const out = tidyWords([{ text: "a", startMs: 900, endMs: 950 }, { text: "b", startMs: 100, endMs: 90 }, { text: "c", startMs: 5000, endMs: 6000 }], 0, 1000);
  out.forEach((w, i) => {
    assert.ok(w.endMs - w.startMs >= 60 && w.endMs <= 1000, JSON.stringify(w));
    if (i) assert.ok(w.startMs >= out[i - 1]!.endMs);
  });
});

const voiceover = (pcm: Buffer, words: WordTiming[]): Voiceover => ({ wav: pcmToWav(pcm), durationMs: pcmDurationMs(pcm), words, scenes: [{ order: 1, startMs: 0, endMs: pcmDurationMs(pcm) }], cues: [], srt: "", vtt: "", characters: 0, requests: 1 });
const reader = (speak: () => Promise<{ pcm: Buffer; words: WordTiming[]; durationMs: number }>) => ({ name: "edge", voiceFor: () => "x", costUsd: () => 0, speak });
const wrong = [0, 100, 200, 300, 400].map((ms, i) => ({ text: `w${i}`, startMs: ms, endMs: ms + 90 }));

test("the voiceover gets the real times, and the subtitles are made again from them", async () => {
  const ref = speech([300, 300, 300, 300, 300]);
  const ours = speech([500, 200, 450, 250, 600], 150);
  const vo = await useRealWordTimes(voiceover(ours.pcm, wrong), "en", [{ order: 1, text: TEXT }], reader(async () => ({ ...ref, durationMs: 0 })));
  near(vo.words, ours.words, 60);
  assert.match(vo.srt, /w0/);
});

test("no reference voice, a slow one or other words: the old times stay and nothing stops", async () => {
  const ours = speech([500, 200, 450, 250, 600]);
  const vo = voiceover(ours.pcm, wrong);
  const scenes = [{ order: 1, text: TEXT }];
  assert.deepEqual((await useRealWordTimes(vo, "en", scenes, reader(async () => { throw new Error("no internet"); }))).words, wrong);
  assert.deepEqual((await useRealWordTimes(vo, "en", scenes, reader(() => new Promise(() => {})), 20)).words, wrong);
  assert.deepEqual((await useRealWordTimes(vo, "en", [{ order: 1, text: "only three words" }], reader(async () => ({ ...ours, durationMs: 0 })))).words, wrong);
});

test("a scene border on the wrong pause is put back, with the words and the subtitles", async () => {
  const ref = speech([300, 300, 300, 300, 300, 300, 300, 300]);
  const ours = speech([500, 400, 450, 600, 600, 400, 550, 500], 150);
  const texts = ["w0 w1", "w2 w3 w4 w5", "w6 w7"];
  const end = pcmDurationMs(ours.pcm);
  const right = [ours.words[1]!.endMs + 75, ours.words[5]!.endMs + 75];
  const vo = { ...voiceover(ours.pcm, ours.words.map((w) => ({ ...w, startMs: 0, endMs: 90 }))), scenes: [
    { order: 1, startMs: 0, endMs: right[0]! },
    { order: 2, startMs: right[0]!, endMs: ours.words[3]!.endMs + 75 }, // two words too early
    { order: 3, startMs: ours.words[3]!.endMs + 75, endMs: end },
  ] };
  const out = await useRealWordTimes(vo, "en", texts.map((text, i) => ({ order: i + 1, text })), reader(async () => ({ ...ref, durationMs: 0 })));
  assert.ok(Math.abs(out.scenes[1]!.endMs - right[1]!) < 150, JSON.stringify(out.scenes));
  assert.equal(out.scenes[2]!.startMs, out.scenes[1]!.endMs);
  assert.equal(out.scenes[2]!.endMs, end);
  near(out.words, ours.words, 100);
});

test("a full video (over 90 s) gets its wrong scene borders put back too", async () => {
  // 150 words of different lengths, so the two voices drift apart and together again.
  const length = (i: number, k: number) => 300 + ((i * k) % 7) * 60;
  const ref = speech(Array.from({ length: 150 }, (_, i) => length(i, 3)));
  const ours = speech(Array.from({ length: 150 }, (_, i) => length(i, 5) + 60), 150);
  const end = pcmDurationMs(ours.pcm);
  assert.ok(end > 90_000, `${end} ms`);
  const right = Array.from({ length: 15 }, (_, i) => (i === 14 ? end : ours.words[i * 10 + 9]!.endMs + 75));
  const cuts = right.map((ms, i) => (i === 6 || i === 11 ? ours.words[i * 10 + 6]!.endMs + 75 : ms)); // three words too early
  const vo = { ...voiceover(ours.pcm, ours.words.map((w) => ({ ...w, startMs: 0, endMs: 90 }))), scenes: cuts.map((ms, i) => ({ order: i + 1, startMs: i ? cuts[i - 1]! : 0, endMs: ms })) };
  const scenes = right.map((_, i) => ({ order: i + 1, text: ours.words.slice(i * 10, i * 10 + 10).map((w) => w.text).join(" ") }));
  const out = await useRealWordTimes(vo, "en", scenes, reader(async () => ({ ...ref, durationMs: 0 })));
  out.scenes.forEach((s, i) => assert.ok(Math.abs(s.endMs - right[i]!) < 200, `scene ${i + 1}: ${s.endMs}, real ${right[i]}`));
});

test("the two-step comparison of long recordings gives the same answer as the whole one", () => {
  const a = soundPicture(speech([300, 420, 360, 480, 300, 540, 360, 420, 300, 480]).pcm);
  const b = soundPicture(speech([500, 400, 650, 450, 600, 480, 560, 400, 620, 500], 150).pcm);
  const whole = warp(a, b).match;
  const off = [...warpLong(a, b).match].map((f, i) => Math.abs(f - whole[i]!)).sort((x, y) => x - y);
  assert.ok(off[Math.floor(off.length * 0.95)]! <= 3, `${off.at(-1)} frames`);
});

test("REAL_WORD_TIMES=off", () => {
  assert.equal(realWordTimesOn({}), true);
  assert.equal(realWordTimesOn({ REAL_WORD_TIMES: "off" }), false);
});
