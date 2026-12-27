import assert from "node:assert/strict";
import { test } from "node:test";
import { aimX, aroundNumber, pickThumbnailStyle, splitHeadline } from "./thumbstyle";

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

test("SMALL TEXT: the headline box stays low and inside the safe part of tall thumbnails", async () => {
  const { compactBox } = await import("./remotion/Thumbnail");
  const wide = compactBox({ style: "cinematic", wide: true, safe: false, u: 1, height: 720, series: true, hasNumber: false });
  assert.ok(wide.top > 720 * 0.4, "wide words start in the lower half");
  assert.ok(wide.top + wide.height <= 720 - 100, "wide words end above the series ribbon");
  for (const hasNumber of [false, true]) {
    const tall = compactBox({ style: "number", wide: false, safe: true, u: 1, height: 1920, series: true, hasNumber });
    assert.ok(tall.top + tall.height <= 1920 - 240, "tall words end above the 240 px that profile grids cut");
    assert.ok(tall.top >= 1920 * 0.6, "tall words sit under the photo");
  }
});

test("full photo: a wide photo in a tall frame is cropped around the subject, never past its edge", () => {
  const wide = 1280 / 853;
  const tall = 1080 / 1920;
  assert.equal(aimX(50, wide, tall), 50);
  assert.equal(aimX(undefined, wide, tall), 50, "no answer from the picture check = the middle, as before");
  assert.equal(aimX(0, wide, tall), 0);
  assert.equal(aimX(100, wide, tall), 100);
  // The subject really lands in the middle of the frame.
  const visible = tall / wide;
  const left = (aimX(63, wide, tall) / 100) * (1 - visible);
  assert.ok(Math.abs(left + visible / 2 - 0.63) < 0.01);
  // A tall photo in a wide frame is only cut at the top and bottom.
  assert.equal(aimX(10, tall, 1280 / 720), 50);
});

test("full photo: the big number stays at its place in the sentence (Lumbini, 2026-12-26)", () => {
  assert.deepEqual(aroundNumber("एउटै जन्मस्थल, १५ देश"), { before: ["एउटै", "जन्मस्थल,"], number: "१५", after: ["देश"] });
  assert.deepEqual(aroundNumber("3 hidden secrets"), { before: [], number: "3", after: ["hidden", "secrets"] });
  assert.deepEqual(aroundNumber("६ सय मिटरबाट मनास्लुमा पाँच जलवायु"), { before: [], number: "६ सय", after: ["मिटरबाट", "मनास्लुमा", "पाँच", "जलवायु"] });
  assert.deepEqual(aroundNumber("Only 95%"), { before: ["Only"], number: "95%", after: [] });
  assert.deepEqual(aroundNumber("Who built here?"), { before: [], number: null, after: ["Who", "built", "here?"] });
});
