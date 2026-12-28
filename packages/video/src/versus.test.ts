import assert from "node:assert/strict";
import { test } from "node:test";
import { bigTextTimes, type V2Props } from "./v2types";
import { versusTimes, withoutVersus } from "./versus";
import { checkTimes, withoutFaults } from "./video-check";

const said = (text: string, from: number, each = 400) => text.split(" ").map((w, i) => ({ text: w, startMs: from + i * each, endMs: from + i * each + each - 50 }));
const tiger = { word: "बाघ", label: "बाघ" };
const deer = { word: "चित्तल", label: "चित्तल" };

test("each side comes in just before its own name", () => {
  const words = said("बाघ कि चित्तल, तपाईं पहिले कुन हेर्न चाहनुहुन्छ?", 20_000);
  assert.deepEqual(versusTimes([tiger, deer], { startMs: 20_000, endMs: 23_200 }, words, 23_200), [20_000, 20_680]);
});

test("names at the very end of the video come early enough to be seen together", () => {
  const words = said("Which would you pick, tiger or deer?", 20_000, 300);
  const times = versusTimes([{ word: "tiger", label: "Tiger" }, { word: "deer", label: "Deer" }], { startMs: 20_000, endMs: 22_100 }, words, 22_100)!;
  assert.equal(times[1], 20_600);
  assert.equal(times[0], 20_250);
});

test("a choice the voice does not say in the last line, or a line that is too short, has no split screen", () => {
  const line = { startMs: 20_000, endMs: 23_000 };
  assert.equal(versusTimes([tiger, deer], line, said("तपाईंले बाघ देख्नुभएको छ?", 20_000), 23_000), null);
  assert.equal(versusTimes([tiger, deer], line, said("बाघ कि चित्तल?", 10_000), 23_000), null); // said earlier only
  assert.equal(versusTimes([tiger, deer], { startMs: 20_000, endMs: 21_000 }, said("बाघ कि चित्तल?", 20_000, 300), 21_000), null);
  assert.equal(versusTimes([tiger], line, said("बाघ कि चित्तल?", 20_000), 23_000), null);
});

const media = (src: string) => ({ src, kind: "image" as const });
const props = {
  durationMs: 24_000,
  cards: [],
  shots: [0, 4, 8, 12, 16, 20].map((s, i) => ({ startMs: s * 1000, endMs: (s + 4) * 1000, media: media(`p${i}`) })),
  sfx: [{ atMs: 3000, src: "x/whoosh.wav", volume: 1 }, { atMs: 20_100, src: "x/whoosh.wav", volume: 1 }, { atMs: 21_000, src: "x/impact.wav", volume: 1 }, { atMs: 21_500, src: "x/pop.wav", volume: 1 }],
  versus: { startMs: 20_100, sides: [{ media: media("tiger"), label: "Tiger", atMs: 20_100 }, { media: media("deer"), label: "Deer", atMs: 20_900 }] },
} as unknown as V2Props;

test("the finished-video check looks at the split screen with both sides in, and a fault there takes only the split screen out", () => {
  assert.ok(checkTimes(props).some((t) => t > 21_200 && t < 24_000));
  const fixed = withoutFaults(props, [{ atMs: 22_600, kind: "wrong_picture", why: "not a deer" }])!;
  assert.equal(fixed.versus, null);
  assert.deepEqual(fixed.shots, props.shots);
  assert.equal(withoutFaults(props, [{ atMs: 22_600, kind: "overlap", why: "" }])!.versus, null);
  // Its sounds go with it, the others stay.
  assert.deepEqual(withoutVersus(props).sfx.map((s) => s.atMs), [3000, 21_500]);
  assert.deepEqual(bigTextTimes(props), []);
});
