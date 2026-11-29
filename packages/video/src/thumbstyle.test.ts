import assert from "node:assert/strict";
import { test } from "node:test";
import { pickThumbnailStyle, splitHeadline } from "./thumbstyle";

test("the headline decides the style first", () => {
  assert.equal(pickThumbnailStyle({ headline: "3 hidden secrets", seed: "a" }), "number");
  assert.equal(pickThumbnailStyle({ headline: "सगरमाथाका ३ रहस्य", seed: "a" }), "number");
  assert.equal(pickThumbnailStyle({ headline: "Who built this?", seed: "a" }), "question");
  assert.equal(pickThumbnailStyle({ headline: "कसले बनायो", seed: "a" }), "question");
});

test("other headlines rotate by story, and Nepal without a picture gets the map", () => {
  const seen = new Set(["s1", "s2", "s3", "s4", "s5", "s6", "s7"].map((seed) => pickThumbnailStyle({ headline: "Only in Nepal!", seed })));
  assert.ok(seen.size >= 2);
  for (const s of seen) assert.ok(["cinematic", "closeup", "map"].includes(s));
  assert.equal(pickThumbnailStyle({ headline: "Only in Nepal!", seed: "x", hasPicture: false }), "map");
  assert.equal(pickThumbnailStyle({ headline: "3 secrets", seed: "x", forced: "closeup" }), "closeup");
});

test("number style takes the number out of the words; the last word is the key word", () => {
  assert.deepEqual(splitHeadline("3 hidden secrets", "number"), { number: "3", words: ["hidden", "secrets"], key: 1 });
  assert.deepEqual(splitHeadline("सगरमाथाका ३ रहस्य", "number"), { number: "३", words: ["सगरमाथाका", "रहस्य"], key: 1 });
  assert.deepEqual(splitHeadline("Who built this?", "question"), { number: null, words: ["Who", "built", "this?"], key: 2 });
});
