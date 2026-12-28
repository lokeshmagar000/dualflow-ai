/** CLIP FLOW in a real short: which searches are made, and how its shots join the others. No network. */
import { test } from "node:test";
import assert from "node:assert/strict";
import type { FoundMedia } from "@dualflow/video";
import { findClipFlow, joinFlow, type FlowSearch, type Mention } from "./clip-flow";

const found = (file: string, durationSec?: number): FoundMedia => ({ file, kind: durationSec ? "video" : "image", sourceUrl: `x/${file}`, provider: "pixabay", id: file.length, durationSec });
const lines = [
  { order: 1, purpose: "hook", startMs: 0, endMs: 3000 },
  { order: 2, purpose: "point", startMs: 3000, endMs: 8000 },
  { order: 3, purpose: "payoff", startMs: 8000, endMs: 12000 },
];
const words = [{ text: "deer", startMs: 5000, endMs: 5400 }];
const deer: Mention = { order: 2, word: "deer", name: "spotted deer", kind: "animal" };
const base = (over: Partial<FlowSearch> = {}): FlowSearch => ({
  lines, words, keep: new Set(), mentions: [deer], anyClipFirst: true,
  clip: async (_l, k) => (k === 0 ? found("tiger.mp4", 30) : null),
  picture: async () => found("deer.mp4", 8),
  ...over,
});

test("the subject's clip carries the lines and the other animal cuts in", async () => {
  const flow = (await findClipFlow(base()))!;
  assert.deepEqual([...flow.orders], [1, 2, 3]);
  assert.ok(flow.media.some((m) => m.file === "deer.mp4"));
  assert.deepEqual(flow.shown.map((m) => m.file).sort(), ["deer.mp4", "tiger.mp4"]);
});
test("no sure picture of a mention: the clip goes on", async () => {
  const flow = (await findClipFlow(base({ picture: async () => null })))!;
  assert.deepEqual([...new Set(flow.media.map((m) => m.file))], ["tiger.mp4"]);
});
test("no clip of the subject: stops after three searches and asks for no cut-in", async () => {
  let clips = 0;
  let pictures = 0;
  const flow = await findClipFlow(base({ clip: async () => (clips++, null), picture: async () => (pictures++, null) }));
  assert.equal(flow, null);
  assert.equal(clips, 3);
  assert.equal(pictures, 0);
});
test("a person is a framed photo over the running clip", async () => {
  const flow = (await findClipFlow(base({ mentions: [{ ...deer, kind: "person", name: "Somebody" }], picture: async () => found("face.jpg") })))!;
  const framed = flow.shots.filter((s) => s.flow.inset);
  assert.equal(framed.length, 1);
  assert.equal(framed[0]!.flow.inset!.file, "face.jpg");
});
test("a stricter frame 1 only takes the clip searched for it", async () => {
  const flow = (await findClipFlow(base({ anyClipFirst: false, clip: async (l) => (l.order === 2 ? found("tiger.mp4", 30) : null) })))!;
  assert.deepEqual([...flow.orders], [2, 3]);
});
test("lines kept for their own picture stay, and no moment is empty", async () => {
  const flow = (await findClipFlow(base({ keep: new Set([1]) })))!;
  const old = lines.map((l) => ({ order: l.order, startMs: l.startMs, endMs: l.endMs, extra: false }));
  const own = found("mine.jpg");
  const out = joinFlow(old, [own, null, null], flow, (f) => ({ order: f.order, startMs: f.startMs, endMs: f.endMs, extra: false }));
  assert.equal(out.media[0], own);
  assert.equal(out.shots[0]!.flow, undefined);
  assert.equal(out.shots.at(-1)!.endMs, 12000);
  out.shots.slice(1).forEach((s, i) => assert.equal(s.startMs, out.shots[i]!.endMs));
});
