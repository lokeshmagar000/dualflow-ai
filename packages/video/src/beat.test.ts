/** FIX LIST (2026-12-10): the 4-second beat (zoom + text pop). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { visionModels } from "./stock";
import { BEAT_MS, planBeat } from "./v2build";

const words = [
  { text: "Nine", startMs: 0, endMs: 300 },
  { text: "Why?", startMs: 2900, endMs: 3200 },
  { text: "jungle,", startMs: 4100, endMs: 4500 },
  { text: "peaks", startMs: 5200, endMs: 5600 },
];

test("the beat is at 4 s and uses the script's popText", () => {
  assert.deepEqual(planBeat({ durationMs: 27000, popText: "Jungle to peaks in hours", words, emphasis: [], cards: [] }), { atMs: BEAT_MS, text: "Jungle to peaks" });
});

test("no popText: a key word spoken around 4 s, else zoom only", () => {
  assert.deepEqual(planBeat({ durationMs: 27000, words, emphasis: ["jungle"], cards: [] }), { atMs: 4000, text: "jungle" });
  assert.deepEqual(planBeat({ durationMs: 27000, words, emphasis: ["nine"], cards: [] }), { atMs: 4000, text: "" });
});

test("a number card popping near 4 s is the text pop; very short videos get no beat", () => {
  assert.deepEqual(planBeat({ durationMs: 27000, popText: "x", words, emphasis: [], cards: [{ startMs: 4300 }] }), { atMs: 4000, text: "" });
  assert.equal(planBeat({ durationMs: 6000, popText: "x", words, emphasis: [], cards: [] }), null);
});

import { cutAtBeat, planPayoffPop, wholeValue } from "./v2build";

test("the picture changes exactly at 4 s: a near cut moves, else the covering shot is cut", () => {
  const near = cutAtBeat([
    { startMs: 0, endMs: 2200, extra: false },
    { startMs: 2200, endMs: 4300, extra: true },
    { startMs: 4300, endMs: 6500, extra: true },
  ]);
  assert.deepEqual(near.map((s) => [s.startMs, s.endMs]), [[0, 2200], [2200, 4000], [4000, 6500]]);
  const split = cutAtBeat([
    { startMs: 0, endMs: 2000, extra: false },
    { startMs: 2000, endMs: 6000, extra: false },
  ]);
  assert.deepEqual(split.map((s) => [s.startMs, s.endMs, s.extra]), [[0, 2000, false], [2000, 4000, false], [4000, 6000, true]]);
  // Too close to an edge: unchanged (no flash frames).
  const edge = [{ startMs: 0, endMs: 4500, extra: false }, { startMs: 4500, endMs: 9000, extra: false }];
  assert.deepEqual(cutAtBeat(edge).map((s) => [s.startMs, s.endMs]), [[0, 4500], [4500, 9000]]);
});

test("the payoff text waits until the voice says it", () => {
  const payoff = { startMs: 20300, endMs: 26700 };
  const say = (list: [string, number][]) => list.map(([text, startMs]) => ({ text, startMs, endMs: startMs + 300 }));
  // The electric car short of 1 January 2027: the answer stood there from 20.4 s and was spoken at 24.5 s.
  const words = say([["तर", 20300], ["मोटरसाइकलसमेत", 20700], ["हरेक", 23300], ["सय", 23600], ["सवारीमध्ये", 24000], ["करिब", 24500], ["एउटा", 25200]]);
  assert.equal(planPayoffPop({ payoffText: "100 मध्ये करिब 1", payoff, words, cards: [] })!.atMs, 24500);
  // One of its words comes earlier on its own: the place where they stand together counts.
  const salt = say([["Tibet's", 20400], ["salt", 21000], ["took", 21400], ["the", 21600], ["salt", 23000], ["crossed", 23400]]);
  assert.equal(planPayoffPop({ payoffText: "salt crossed", payoff, words: salt, cards: [] })!.atMs, 23000);
  // Said at the very end: early enough to be read. Never said: the start of the line.
  assert.equal(planPayoffPop({ payoffText: "crossed", payoff, words: say([["crossed", 26300]]), cards: [] })!.atMs, 25000);
  assert.equal(planPayoffPop({ payoffText: "Stay back", payoff, words, cards: [] })!.atMs, 20400);
});

test("the payoff text pops when the payoff line starts, never early or on top of a card", () => {
  const payoff = { startMs: 21000, endMs: 24500 };
  assert.deepEqual(planPayoffPop({ payoffText: "Carried by Sherpas", payoff, cards: [] }), { atMs: 21100, text: "Carried by Sherpas" });
  assert.equal(planPayoffPop({ payoffText: "", payoff, cards: [] }), null);
  assert.equal(planPayoffPop({ payoffText: "x", payoff: { startMs: 5000, endMs: 7000 }, cards: [] }), null);
  assert.equal(planPayoffPop({ payoffText: "x", payoff, cards: [{ startMs: 21500, endMs: 23500 }] }), null);
});

import { planSpokenBeat, prepareV2 } from "./v2build";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

/** The bamboo short of 19 Dec: "GIANT GRASS" was drawn on top of the "91 cm" card. */
const bamboo = [
  { text: "91", startMs: 0, endMs: 400 },
  { text: "Bamboo", startMs: 3900, endMs: 4300 },
  { text: "is", startMs: 4300, endMs: 4400 },
  { text: "a", startMs: 4400, endMs: 4500 },
  { text: "giant", startMs: 4900, endMs: 5200 },
  { text: "grass,", startMs: 5200, endMs: 5600 },
];

test("FIRST 8 SECONDS: the pop text waits until the voice says it", () => {
  assert.deepEqual(planSpokenBeat({ durationMs: 27000, popText: "Giant Grass", words: bamboo, emphasis: [], cards: [] }), { atMs: 4000, text: "giant grass", textAtMs: 4900 });
  const ne = [{ text: "हिमाली", startMs: 4000, endMs: 4500 }, { text: "जङ्गल।", startMs: 4500, endMs: 5000 }];
  assert.deepEqual(planSpokenBeat({ durationMs: 27000, popText: "हिमाली जङ्गल", words: ne, emphasis: [], cards: [] }), { atMs: 4000, text: "हिमाली जङ्गल", textAtMs: 4000 });
});

test("FIRST 8 SECONDS: never on top of a card, also one that started before 3.3 s", () => {
  const cards = [{ startMs: 2700, endMs: 5000 }];
  assert.deepEqual(planSpokenBeat({ durationMs: 27000, popText: "giant grass", words: bamboo, emphasis: ["bamboo"], cards }), { atMs: 4000, text: "" });
});

test("FIRST 8 SECONDS: words the voice does not say never pop; a spoken key word can", () => {
  const base = { durationMs: 27000, popText: "Tectonic collision", words: bamboo, cards: [] };
  assert.deepEqual(planSpokenBeat({ ...base, emphasis: [] }), { atMs: 4000, text: "" });
  assert.deepEqual(planSpokenBeat({ ...base, emphasis: ["grass"] }), { atMs: 4000, text: "grass", textAtMs: 5200 });
  assert.equal(planSpokenBeat({ ...base, emphasis: [], durationMs: 6000 }), null);
});

async function short(extra: { purpose?: string; wide?: boolean } = {}) {
  const dir = await mkdtemp(path.join(tmpdir(), "beat-"));
  return prepareV2({
    job: { dir, url: (n: string) => `http://x/${n}` },
    language: "en", audioFile: "http://x/v.wav", durationMs: 25000, words: bamboo,
    lines: [
      { order: 1, purpose: "hook", startMs: 0, endMs: 3500 },
      { order: 2, purpose: "point", startMs: 3900, endMs: 8000 },
      { order: 3, purpose: extra.purpose ?? "point", startMs: 9000, endMs: 14000 },
      { order: 4, purpose: "payoff", startMs: 14500, endMs: 20000 },
      { order: 5, purpose: "loop_back", startMs: 21000, endMs: 25000 },
    ],
    shots: [{ startMs: 0, endMs: 25000, media: null }],
    text: { hookLines: ["91 cm daily"], hookHighlight: 0, topicChip: "Bamboo", emphasis: [], cards: [{ order: 1, kind: "number", big: "91", small: "cm" }], followText: "Follow", popText: "Giant grass" },
    fallbackHook: "x", brand: "b", brandTag: "", beat: true, wide: extra.wide,
  });
}

test("FIRST 8 SECONDS: the follow pill waits for the end; FIRST_SECONDS=off is the old video", async () => {
  const saved = process.env.FIRST_SECONDS;
  try {
    delete process.env.FIRST_SECONDS;
    const now = await short();
    assert.equal(now.follow?.atMs, 25000 - 2600);
    assert.equal(now.beat?.text ? now.cards.some((c) => c.startMs < now.beat!.textAtMs! + 1700 && c.endMs > now.beat!.textAtMs!) : false, false);
    // An open_loop line still carries the pill, and a wide video has no beat: both unchanged.
    assert.equal((await short({ purpose: "open_loop" })).follow?.atMs, 9000);
    assert.equal((await short({ wide: true })).follow?.atMs, 9000);
    process.env.FIRST_SECONDS = "off";
    const old = await short();
    assert.equal(old.follow?.atMs, 9000);
    assert.deepEqual(old.beat, { atMs: 4000, text: "Giant grass" });
  } finally {
    if (saved === undefined) delete process.env.FIRST_SECONDS;
    else process.env.FIRST_SECONDS = saved;
  }
});

test("picture check: Flash-Lite first, Flash only as the backup; GEMINI_VISION_MODEL brings the old order back", () => {
  assert.deepEqual(visionModels({}), ["gemini-flash-lite-latest", "gemini-flash-latest"]);
  assert.deepEqual(visionModels({ GEMINI_VISION_MODEL: "gemini-flash-latest" }), ["gemini-flash-latest", "gemini-flash-lite-latest"]);
});

test("a big text never cuts a value in the middle (2026-12-24: UTC PLUS 5 HOURS)", () => {
  assert.equal(wholeValue("UTC plus 5 hours and 45 minutes", 4), "UTC plus 5 hours and 45 minutes");
  assert.equal(wholeValue("युटिसी प्लस पाँच घण्टा पैंतालीस मिनेट", 4), "युटिसी प्लस पाँच घण्टा पैंतालीस मिनेट");
  assert.equal(wholeValue("Jungle to peaks in hours", 3), "Jungle to peaks");
  assert.equal(wholeValue("The clock is set at UTC plus 5 hours and 45 minutes", 4), "");
});
