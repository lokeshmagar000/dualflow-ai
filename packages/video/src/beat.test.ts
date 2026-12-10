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

import { cutAtBeat, planPayoffPop } from "./v2build";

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

test("the payoff text pops when the payoff line starts, never early or on top of a card", () => {
  const payoff = { startMs: 21000, endMs: 24500 };
  assert.deepEqual(planPayoffPop({ payoffText: "Carried by Sherpas", payoff, cards: [] }), { atMs: 21100, text: "Carried by Sherpas" });
  assert.equal(planPayoffPop({ payoffText: "", payoff, cards: [] }), null);
  assert.equal(planPayoffPop({ payoffText: "x", payoff: { startMs: 5000, endMs: 7000 }, cards: [] }), null);
  assert.equal(planPayoffPop({ payoffText: "x", payoff, cards: [{ startMs: 21500, endMs: 23500 }] }), null);
});
