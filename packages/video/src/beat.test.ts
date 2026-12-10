/** FIX LIST (2026-12-10): the 4-second beat (zoom + text pop). */
import { test } from "node:test";
import assert from "node:assert/strict";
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
