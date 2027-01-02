/** VIDEO CHECK (2026-12-27): look at the finished short, take a fault out once, hold the video when it is still there. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { checkAndFix, CHECK_FRAMES, checkTimes, faultPictures, faultText, lookAtVideo, lookInstructions, readFaults, videoCheckMode, withoutFaults, type VideoFault } from "./video-check";
import type { V2Props } from "./v2types";
import { HELD_MARK, readHeldReason } from "@dualflow/shared";

const shot = (n: number, startMs: number, endMs: number) => ({ startMs, endMs, media: { src: `http://x/shot-${n}.jpg`, kind: "image" as const } });
const props = (over: Partial<V2Props> = {}): V2Props => ({
  language: "en", audioFile: "", durationMs: 24_000,
  shots: Array.from({ length: 12 }, (_, i) => shot(i, i * 2000, (i + 1) * 2000)),
  words: [], emphasis: [], hook: { lines: ["1", "2"], highlight: 0 }, topic: "",
  cards: [{ startMs: 9000, endMs: 11_000, big: "355", small: "tigers" }],
  sfx: [{ atMs: 9000, src: "http://x/ding.wav", volume: 0.2 }, { atMs: 9000, src: "http://x/impact.wav", volume: 0.2 }, { atMs: 4100, src: "http://x/pop.wav", volume: 0.2 }],
  musicFile: null, musicVolume: 0, brand: "", brandTag: "", follow: null,
  beat: { atMs: 4000, text: "ONLY HERE", textAtMs: 4100 },
  payoffPop: { atMs: 18_000, text: "SAVED" },
  ...over,
});
const fault = (kind: VideoFault["kind"], atMs: number): VideoFault => ({ kind, atMs, why: "x" });

test("VIDEO_CHECK: fix by default, warn and off", () => {
  assert.equal(videoCheckMode({}), "fix");
  assert.equal(videoCheckMode({ VIDEO_CHECK: "" }), "fix"); // an unset GitHub variable
  assert.equal(videoCheckMode({ VIDEO_CHECK: "warn" }), "warn");
  assert.equal(videoCheckMode({ VIDEO_CHECK: " OFF " }), "off");
});

test("frame 1, every big text, and EVERY picture is looked at", () => {
  const times = checkTimes(props());
  assert.ok(times.length <= CHECK_FRAMES);
  for (const s of props().shots) assert.ok(times.some((t) => t >= s.startMs && t < s.endMs), s.media?.src);
  // The same picture in two views is looked at once, so another one gets the frame.
  const twice = props({ shots: Array.from({ length: 24 }, (_, i) => shot(i % 12, i * 1000, (i + 1) * 1000)), cards: [], beat: null, payoffPop: null });
  assert.equal(checkTimes(twice).length, 12);
  assert.deepEqual(times, [...times].sort((a, b) => a - b));
  assert.ok(times[0]! < 1000);
  for (const [from, to] of [[4100, 5800], [9000, 11_000], [18_000, 20_000]] as const) assert.ok(times.some((t) => t >= from && t < to), `${from}`);
  assert.ok(times.filter((t) => t < 8000).length >= 3);
  // A very short video never asks for a moment after its end.
  assert.ok(checkTimes(props({ durationMs: 3000, shots: [shot(0, 0, 3000)], cards: [], beat: null, payoffPop: null })).every((t) => t < 3000));
});

test("wrong picture: it goes, the one before stays longer, no gap in the video", () => {
  const out = withoutFaults(props(), [fault("wrong_picture", 6500)])!;
  assert.equal(out.shots.length, 11);
  assert.deepEqual([out.shots[2]!.startMs, out.shots[2]!.endMs], [4000, 8000]);
  const first = withoutFaults(props(), [fault("wrong_picture", 400)])!;
  assert.deepEqual([first.shots[0]!.startMs, first.shots[0]!.media?.src], [0, "http://x/shot-1.jpg"]);
  for (const v of [out, first]) v.shots.forEach((s, i) => assert.equal(s.startMs, i ? v.shots[i - 1]!.endMs : 0));
  // Too few pictures left: that is no fix.
  assert.equal(withoutFaults(props({ shots: [0, 1, 2, 3].map((i) => shot(i, i * 6000, (i + 1) * 6000)) }), [fault("wrong_picture", 7000)]), null);
});

test("overlap or wrong number: the extra text goes with its own sound; captions and hook can not be taken out", () => {
  const card = withoutFaults(props(), [fault("wrong_number", 10_000)])!;
  assert.equal(card.cards.length, 0);
  assert.deepEqual(card.sfx.map((s) => s.src), ["http://x/impact.wav", "http://x/pop.wav"]);
  const beat = withoutFaults(props(), [fault("overlap", 4500)])!;
  assert.equal(beat.beat?.text, "");
  assert.equal(beat.beat?.atMs, 4000); // the zoom stays
  assert.equal(withoutFaults(props(), [fault("overlap", 18_500)])!.payoffPop, null);
  assert.equal(withoutFaults(props(), [fault("overlap", 400)]), null);
});

test("look, fix once, look again", async () => {
  const run = async (answers: (VideoFault[] | null)[], more: { mode?: "fix" | "warn"; trusted?: (src: string) => boolean } = {}) => {
    let looks = 0;
    let renders = 0;
    const r = await checkAndFix({ props: props(), mode: more.mode ?? "fix", trusted: more.trusted, look: async () => answers[looks++]!, render: async () => void renders++ });
    return [r.state, looks, renders];
  };
  const bad = [fault("wrong_picture", 6500)];
  const hook = [fault("overlap", 400)];
  assert.deepEqual(await run([[]]), ["ok", 1, 0]);
  assert.deepEqual(await run([bad, []]), ["fixed", 2, 1]);
  assert.deepEqual(await run([bad, [fault("wrong_picture", 9000)]]), ["held", 2, 1]);
  assert.deepEqual(await run([bad, null]), ["fixed", 2, 1]);
  assert.deepEqual(await run([null]), ["unchecked", 1, 0]); // a busy AI never costs the video
  // Nothing to take out: only a fault that both looks saw holds the video.
  assert.deepEqual(await run([hook, hook]), ["held", 2, 0]);
  assert.deepEqual(await run([hook, []]), ["ok", 2, 0]);
  assert.deepEqual(await run([hook, null]), ["unchecked", 2, 0]);
  assert.deepEqual(await run([bad], { mode: "warn" }), ["warn", 1, 0]);
  // Your own picture is never called wrong.
  assert.deepEqual(await run([bad], { trusted: (src) => src.endsWith("shot-3.jpg") }), ["ok", 1, 0]);
});

test("the answer is read strictly; the reason is short and has its time", () => {
  const times = [400, 63_000];
  assert.deepEqual(readFaults({ faults: [{ frame: 2, kind: "wrong_picture", why: "a statue,\nnot a lake" }, { frame: 9, kind: "overlap" }, { frame: 1, kind: "ugly" }] }, times), [
    { atMs: 63_000, kind: "wrong_picture", why: "a statue, not a lake" },
  ]);
  assert.throws(() => readFaults({ pass: [] }, times));
  assert.equal(faultText([{ atMs: 63_000, kind: "wrong_picture", why: "a statue" }]), "wrong picture at 1:03 (a statue)");
  assert.match(lookInstructions({ subject: "Tilicho Lake", facts: ["4,919 m high"], lines: [{ startMs: 0, endMs: 2000, text: "The lake." }] }, times), /Frame 1 \(0\.4 s\): "The lake\."/);
});

test("a real video file: real frames, one request; busy or a broken answer = null", async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "look-"));
  const file = path.join(dir, "v.mp4");
  execFileSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "testsrc=size=1080x1920:rate=30:duration=24", "-pix_fmt", "yuv420p", "-preset", "ultrafast", file]);
  const realFetch = globalThis.fetch;
  const key = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = "test-key";
  const bodies: string[] = [];
  const answer = (text: string | null) => {
    globalThis.fetch = (async (url: string, init: RequestInit) => {
      assert.match(String(url), /flash-lite/);
      bodies.push(String(init.body));
      return text === null ? new Response("busy", { status: 503 }) : new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }));
    }) as typeof fetch;
    bodies.length = 0;
    return lookAtVideo(file, props(), { subject: "tigers", facts: [], lines: [] }, path.join(dir, "look"), async () => {});
  };
  try {
    const found = await answer(JSON.stringify({ faults: [{ frame: 1, kind: "overlap", why: "two texts" }] }));
    assert.deepEqual(found, [{ atMs: 400, kind: "overlap", why: "two texts" }]);
    assert.equal(bodies.length, 1);
    const parts = JSON.parse(bodies[0]!).contents[0].parts as { inline_data?: { data: string } }[];
    const frames = parts.filter((p) => p.inline_data).map((p) => p.inline_data!.data);
    assert.equal(new Set(frames).size, checkTimes(props()).length); // all different pictures
    assert.equal(await answer(null), null);
    assert.equal(bodies.length, 3);
    assert.equal(await answer("sorry"), null);
  } finally {
    globalThis.fetch = realFetch;
    if (key === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = key;
    rmSync(dir, { recursive: true, force: true });
  }
});

test("clip flow: a cut-in is judged by what it has to show, only in its own moment", () => {
  const text = lookInstructions({ subject: "Bengal tiger", facts: [], lines: [{ startMs: 0, endMs: 9000, text: "Deer." }], cutIns: [{ startMs: 1000, endMs: 3000, name: "spotted deer" }] }, [400, 2000]);
  assert.match(text, /Frame 2 .*has to show: spotted deer, not Bengal tiger/);
  assert.doesNotMatch(text, /Frame 1 .*has to show/);
});

test("locked script: the judge reads the approved plan, and says what it sees first", () => {
  const show = "Domestic yaks grazing. Not Highland cattle, not ordinary cows";
  const text = lookInstructions({ subject: "domestic yaks", facts: [], lines: [], planned: [{ startMs: 0, endMs: 1000, show }] }, [400, 2000]);
  assert.match(text, /Frame 1 .*planned picture: Domestic yaks grazing\. Not Highland cattle, not ordinary cows; another clear view of domestic yaks/);
  assert.doesNotMatch(text, /Frame 2 .*planned picture/);
  assert.match(text, /"seen"/);
  assert.match(text, /skull/);
});

test("a part without an answer never ends as ok", async () => {
  const look = (faults: VideoFault[], partial: boolean) => Object.assign([...faults], { partial });
  const run = (answers: ReturnType<typeof look>[], trusted = false) => checkAndFix({ props: props(), mode: "fix", look: async () => answers.shift() ?? null, render: async () => {}, trusted: () => trusted });
  assert.equal((await run([look([fault("wrong_picture", 5000)], true)], true)).state, "unchecked"); // the only fault was on a trusted picture
  assert.equal((await run([look([], false)])).state, "ok");
  const fixed = await run([look([fault("wrong_picture", 5000)], false), look([], true)]);
  assert.equal(fixed.state, "fixed");
  assert.match(fixed.note, /not checked/);
});

test("a full video is looked at all over its 5 minutes, in groups of 16 frames", () => {
  const shots = Array.from({ length: 75 }, (_, i) => shot(i, i * 4000, (i + 1) * 4000));
  const cards = Array.from({ length: 8 }, (_, i) => ({ startMs: 20_000 + i * 30_000, endMs: 23_000 + i * 30_000, big: "1", small: "x" }));
  const times = checkTimes(props({ wide: true, durationMs: 300_000, shots, cards, beat: null, payoffPop: null }));
  assert.equal(times.length, 48);
  for (const c of cards) assert.ok(times.some((t) => t >= c.startMs && t < c.endMs), `card at ${c.startMs}`);
  for (let from = 0; from < 300_000; from += 30_000) assert.ok(times.some((t) => t >= from && t < from + 30_000), `${from}`);
});

test("a held video names its faults, its wrong pictures, and a reason the Scripts page can read back", async () => {
  const two = props({ shots: [0, 1].map((i) => shot(i, i * 12_000, (i + 1) * 12_000)) }); // too few pictures: nothing can be taken out
  const held = await checkAndFix({ props: two, mode: "fix", look: async () => [fault("wrong_picture", 15_900)], render: async () => {} });
  assert.equal(held.state, "held");
  assert.deepEqual(held.faults, [fault("wrong_picture", 15_900)]);
  assert.deepEqual(faultPictures(two, held.faults!), ["http://x/shot-1.jpg"]);
  const framed = props({ shots: [{ ...shot(0, 0, 24_000), inset: { src: "http://x/in.jpg", kind: "image" } }] });
  assert.deepEqual(faultPictures(framed, [fault("wrong_picture", 500), fault("overlap", 500)]), ["http://x/in.jpg"]);
  assert.deepEqual(readHeldReason(`${HELD_MARK} the AI saw ${held.note}.`), [{ kind: "wrong_picture", atMs: 15_500, why: "x" }]);
});
