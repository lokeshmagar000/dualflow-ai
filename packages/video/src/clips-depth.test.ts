import { afterEach, test } from "node:test";
import assert from "node:assert/strict";
import { libraryClips, clipLibraryOn } from "./clip-library";
import list from "./nepal-clips.json" with { type: "json" };
import type { LibraryClip } from "./clip-library";
import { addPhotoDepth, addThumbnailDepth, behindNumber, behindSize, photoDepthOn, thumbDepthOn } from "./photo-depth";
import type { ThumbnailProps } from "./types";
import type { V2Props } from "./v2types";

const clips: LibraryClip[] = list;
const LIST = [
  { id: 1, words: "nepal kathmandu boudhanath stupa pigeons" },
  { id: 2, words: "nepal everest mountain clouds" },
  { id: 3, words: "snow leopard walking" },
];

test("clip library: a search gets the clips that show it, not every Nepal clip", () => {
  assert.deepEqual(libraryClips(["Boudhanath stupa Nepal"], "Stupas of Nepal", new Set(), 4, LIST).map((c) => c.id), [1]);
  assert.deepEqual(libraryClips(["Nepal himalayan view"], "Nepal", new Set(), 4, LIST), []);
  assert.deepEqual(libraryClips(["snow leopards"], "Animals of Nepal", new Set(), 4, LIST).map((c) => c.id), [3]);
});

test("clip library: used clips and stories from other countries get nothing", () => {
  assert.deepEqual(libraryClips(["boudhanath stupa"], "Nepal", new Set([1]), 4, LIST), []);
  assert.deepEqual(libraryClips(["snow leopard"], "Animals of Peru", new Set(), 4, LIST), []);
  assert.equal(clipLibraryOn({ CLIP_LIBRARY: "off" }), false);
  assert.equal(clipLibraryOn({}), true);
});

test("clip library: every clip is in the list once and has words", () => {
  assert.equal(new Set(clips.map((c) => c.id)).size, clips.length);
  for (const c of clips) assert.ok(Number.isInteger(c.id) && c.words.split(" ").length >= 2, JSON.stringify(c));
});

test("clip library: no clip claims to be Everest (the free ones show Ama Dablam and other peaks)", () => {
  assert.deepEqual(libraryClips(["Everest mountain", "Mount Everest snow peak clouds"], "Everest", new Set(), 99), []);
  assert.deepEqual(libraryClips(["one horned rhino"], "Chitwan", new Set()), []); // the free rhino clips are African
});

test("depth: off without the model file and with the switches", () => {
  assert.equal(photoDepthOn({}), false);
  assert.equal(photoDepthOn({ DEPTH_MODEL: "/no/such/file" }), false);
  const model = process.execPath; // any file that exists
  assert.equal(photoDepthOn({ DEPTH_MODEL: model }), true);
  assert.equal(photoDepthOn({ DEPTH_MODEL: model, PHOTO_DEPTH: "off" }), false);
  assert.equal(thumbDepthOn({ DEPTH_MODEL: model, THUMB_DEPTH: "off" }), false);
});

test("depth: the number of a headline, and it always fits the picture", () => {
  assert.equal(behindNumber("8,849 METRES AND GROWING"), "8,849");
  assert.equal(behindNumber("१९५७ पछि कोही गएन"), "१९५७");
  assert.equal(behindNumber("Only 95%"), "95%");
  assert.equal(behindNumber("६ सय मिटरबाट मनास्लु"), "६ सय");
  assert.equal(behindNumber("EVEREST'S NEW 8,848.86 M"), "8,848.86 M"); // the M stood alone at the bottom (test video, 2026-12-25)
  assert.equal(behindNumber("नयाँ उचाइ: ८,८४८.८६ मिटर"), "८,८४८.८६ मिटर");
  assert.equal(behindNumber("Only 95% survive"), null); // "Only survive" would be left
  assert.equal(behindNumber("No number here"), null);
  assert.equal(behindNumber("The K2 climb"), null);
  for (const n of ["7", "1,000,000", "8,849"]) for (const lang of ["ne", "en"] as const) {
    const box = behindSize(n, lang);
    assert.ok(box.width <= 901 && box.height <= 321, `${n} ${JSON.stringify(box)}`);
  }
});

const saved = { model: process.env.DEPTH_MODEL, python: process.env.DEPTH_PYTHON };
afterEach(() => {
  for (const [key, value] of [["DEPTH_MODEL", saved.model], ["DEPTH_PYTHON", saved.python]] as const) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

test("depth: a broken Python never stops the video or the thumbnail", async () => {
  process.env.DEPTH_MODEL = process.execPath;
  const job = { dir: "/tmp", url: (n: string) => `http://x/${n}` };
  const props = { cinema: true, language: "en", shots: [{ media: { src: "http://x/a.jpg", kind: "image" }, startMs: 0, endMs: 2000 }] } as unknown as V2Props;
  const thumb = { format: "SHORT", language: "en", headline: "500 LEFT", fullPhoto: true, media: { src: "http://x/a.jpg", kind: "image" } } as unknown as ThumbnailProps;
  for (const python of ["/no/such/python", "false"]) {
    process.env.DEPTH_PYTHON = python;
    assert.equal(await addPhotoDepth(props, job), props);
    assert.equal(await addThumbnailDepth(thumb, job), thumb);
  }
});
