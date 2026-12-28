/** CLIP FLOW: a clip is the base, a picture cuts in on its word, the same clip goes on. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { cutInWindow, paceOf, planClipFlow, type CutIn, type FlowClip, type FlowLine } from "./clip-flow";
import { cutPlaces, longestGood } from "./clip-parts";
import { aimX } from "./thumbstyle";
import type { Media } from "./types";

const clip = (src: string, durationSec: number, orders: number[], best?: number[]): FlowClip => ({ media: { src, kind: "video", durationSec }, orders, best });
const photo: Media = { src: "king.jpg", kind: "image" };
const deer: Media = { src: "deer.mp4", kind: "video", durationSec: 12 };
const lines: FlowLine[] = [
  { order: 1, purpose: "point", startMs: 0, endMs: 6000 },
  { order: 2, purpose: "point", startMs: 6000, endMs: 9000 },
];
const words = [{ text: "राजालाई", startMs: 2500, endMs: 3000 }];
const cut = (style: CutIn["style"], word = "राजालाई", more: Partial<CutIn> = {}): CutIn => ({ order: 1, word, media: photo, style, ...more });
const srcs = (shots: { media?: Media | null }[]) => shots.map((s) => s.media!.src);

test("goes on with the same clip where it stopped", () => {
  const shots = planClipFlow({ lines, words, clips: [clip("a.mp4", 20, [1, 2])], cutIns: [cut("full")] });
  const i = shots.findIndex((s) => s.media === photo);
  const before = shots[i - 1]!;
  assert.equal(shots[i + 1]!.media!.src, "a.mp4");
  assert.ok(Math.abs(shots[i + 1]!.media!.atSec! - (before.media!.atSec! + (before.endMs - before.startMs) / 1000)) < 0.01);
  assert.equal(shots[i]!.startMs, 2380);
});
test("covers every moment once", () => {
  const shots = planClipFlow({ lines, words, clips: [clip("a.mp4", 20, [1, 2])], cutIns: [cut("full")] });
  assert.equal(shots[0]!.startMs, 0);
  assert.equal(shots.at(-1)!.endMs, 9000);
  shots.slice(1).forEach((s, i) => assert.equal(s.startMs, shots[i]!.endMs));
});
test("keeps the clip running under a card", () => {
  const shots = planClipFlow({ lines, words, clips: [clip("a.mp4", 20, [1, 2])], cutIns: [cut("card")] });
  const i = shots.findIndex((s) => s.inset);
  assert.equal(shots[i]!.media!.src, "a.mp4");
  assert.ok(shots[i + 1]!.media!.atSec! > shots[i]!.media!.atSec!);
});
test("another subject stays until its line ends, then the first clip goes on", () => {
  const shots = planClipFlow({ lines, words, clips: [clip("tiger.mp4", 20, [1, 2])], cutIns: [cut("full", "राजा", { media: deer, hold: "line" })] });
  const i = shots.findIndex((s) => s.media!.src === "deer.mp4");
  assert.equal(shots[i]!.endMs, 6000);
  assert.equal(shots[i]!.transition, "whip");
  assert.equal(shots[i + 1]!.media!.src, "tiger.mp4");
  assert.ok(Math.abs(shots[i + 1]!.media!.atSec! - 2.38) < 0.01);
});
test("two other subjects in one line both get their time", () => {
  const two = [...words, { text: "गोही", startMs: 4200, endMs: 4600 }];
  const shots = planClipFlow({ lines, words: two, clips: [clip("tiger.mp4", 20, [1, 2])], cutIns: [cut("full", "राजा", { media: deer, hold: "line" }), cut("full", "गोही", { hold: "line" })] });
  assert.deepEqual(srcs(shots).filter((s) => s !== "tiger.mp4"), ["deer.mp4", "king.jpg"]);
  shots.slice(1).forEach((s, i) => assert.equal(s.startMs, shots[i]!.endMs));
});
test("leaves out a line without a clip that fits or is long enough", () => {
  assert.deepEqual([...new Set(planClipFlow({ lines, words, clips: [clip("a.mp4", 7, [1, 2])], cutIns: [] }).map((s) => s.order))], [1]);
  assert.deepEqual([...new Set(planClipFlow({ lines, words, clips: [clip("a.mp4", 60, [1])], cutIns: [] }).map((s) => s.order))], [1]);
  assert.deepEqual(planClipFlow({ lines, words, clips: [], cutIns: [] }), []);
});
test("a clip searched for a line comes on that line, and one clip does not run for ever", () => {
  assert.equal(planClipFlow({ lines, words, clips: [clip("a.mp4", 60, [1, 2]), clip("b.mp4", 5, [1, 2], [2])], cutIns: [] }).at(-1)!.media!.src, "b.mp4");
  assert.equal(planClipFlow({ lines, words, clips: [clip("a.mp4", 60, [1, 2]), clip("b.mp4", 5, [1, 2])], cutIns: [] }).at(-1)!.media!.src, "b.mp4");
});
test("a word at the very end of a line is still shown", () => {
  const w = cutInWindow(cut("full", "वन"), lines[0]!, [{ text: "वन", startMs: 5500, endMs: 5900 }])!;
  assert.equal(w.endMs, 6000);
  assert.equal(w.startMs, 4700);
});
test("shows no picture for a word the voice does not say", () => {
  assert.equal(cutInWindow(cut("full", "रानी"), lines[0]!, words), null);
});
test("cuts a hook faster than a reveal", () => {
  assert.ok(paceOf("hook").viewMs < paceOf("payoff").viewMs);
});
test("one clip never carries the whole video", () => {
  const long: FlowLine[] = [0, 1, 2, 3].map((i) => ({ order: i + 1, purpose: "point", startMs: i * 5000, endMs: (i + 1) * 5000 }));
  assert.deepEqual([...new Set(planClipFlow({ lines: long, words: [], clips: [clip("a.mp4", 60, [1, 2, 3, 4])], cutIns: [] }).map((s) => s.order))], [1, 2]);
});
test("a face that fills the picture gets no closer view", () => {
  const shots = planClipFlow({ lines, words: [], clips: [{ ...clip("a.mp4", 60, [1, 2]), canCloser: false }], cutIns: [] });
  assert.ok(shots.every((s) => !s.crop));
  assert.equal(shots.length, 2);
});
test("the longest good part of a clip is used", () => {
  assert.deepEqual(longestGood([true, false, true, true, false]), [2, 3]);
  assert.equal(longestGood([false, false]), null);
});

test("a line with a big number gets a clip with room for it, not a face that fills the picture", () => {
  const face: FlowClip = { ...clip("face.mp4", 20, [1, 2], [1]), canCloser: false };
  const wide: FlowClip = { ...clip("wide.mp4", 20, [1, 2]), canCloser: true };
  const first = (card: boolean, clips: FlowClip[]) => planClipFlow({ lines: [{ ...lines[0]!, card }], words, clips, cutIns: [] })[0]!.media!.src;
  assert.equal(first(true, [face, wide]), "wide.mp4");
  assert.equal(first(false, [face, wide]), "face.mp4");
  assert.equal(first(true, [face]), "face.mp4"); // nothing better: as before
});

test("the cuts of a wide photo go from its left edge to its right edge, and aimX shows exactly that cut", () => {
  const places = cutPlaces(3 / 2, 9 / 16);
  assert.equal(places.length, 5);
  assert.deepEqual(places.map((x) => aimX(x, 3 / 2, 9 / 16)), [0, 25, 50, 75, 100]);
  assert.deepEqual(cutPlaces(9 / 16, 9 / 16), [50]);
});

test("the second line of the first 8 seconds gets another clip, also under a big number", () => {
  const early: FlowLine[] = [{ order: 1, purpose: "hook", startMs: 0, endMs: 3700 }, { order: 2, purpose: "point", startMs: 3700, endMs: 7000, card: true }];
  const far = clip("a.mp4", 16, [1, 2], [1]);
  assert.deepEqual([...new Set(srcs(planClipFlow({ lines: early, words: [], clips: [far, clip("b.mp4", 16, [1, 2])], cutIns: [] })))], ["a.mp4", "b.mp4"]);
  // Only faces are left for the number: the far clip goes on, in a much closer view.
  const alone = planClipFlow({ lines: early, words: [], clips: [{ ...far, small: true }, { ...clip("b.mp4", 16, [1, 2]), canCloser: false }], cutIns: [] });
  assert.deepEqual([...new Set(srcs(alone))], ["a.mp4"]);
  assert.notEqual(alone.at(-1)!.crop, alone.at(-2)!.crop);
});
test("a photo of another thing leaves sooner than a clip of it, then the subject's clip is back", () => {
  const long: FlowLine[] = [{ order: 1, purpose: "point", startMs: 0, endMs: 7000 }];
  const said = [{ text: "सेना", startMs: 1000, endMs: 1400 }];
  const shown = (media: typeof photo) => cutInWindow(cut("full", "सेना", { media, hold: "line" }), long[0]!, said)!;
  assert.equal(shown(photo).endMs - shown(photo).startMs, 2800);
  assert.equal(shown(deer).endMs - shown(deer).startMs, 4500);
});
