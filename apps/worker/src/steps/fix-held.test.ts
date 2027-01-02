/** Fix a held video: the reason is read back, the right line is found, and only its picture changes. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { faultLines, fixPlan, heldFaults, keepFixedPictures, readHeldReason } from "@dualflow/shared";
import type { FoundMedia } from "@dualflow/video";
import { dropKept, joinKept, linesToSearch, loadKept, saveKept, withoutGone, type Kept, type KeptShot } from "./kept-pictures";
import { pictureSpots } from "./mypictures";

const SALT = "Held back: the AI looked at the finished Nepali video and saw wrong picture at 0:05 (Shows olives on a wooden table instead of pink Himalayan salt.); wrong picture at 0:12 (Shows a toy frog head instead of the salt mine.).";

test("the saved reason of a real held video is read back", () => {
  assert.deepEqual(readHeldReason(SALT), [
    { kind: "wrong_picture", atMs: 5500, why: "Shows olives on a wooden table instead of pink Himalayan salt." },
    { kind: "wrong_picture", atMs: 12_500, why: "Shows a toy frog head instead of the salt mine." },
  ]);
  assert.deepEqual(readHeldReason("Held back: x saw wrong number at 1:02; text over text at 0:03 (a (small) card)."), [
    { kind: "wrong_number", atMs: 62_500, why: "" },
    { kind: "overlap", atMs: 3500, why: "a (small) card" },
  ]);
  // Cut off at 500 letters: what is there is still shown.
  assert.equal(readHeldReason(SALT.slice(0, 100))[0]?.why, "Shows olives on");
  assert.deepEqual(readHeldReason("render: Download failed (429)"), []);
  assert.deepEqual(readHeldReason(null), []);
});

const scenes = [
  { order: 2, text: "two", startMs: 5000, endMs: 10_000 },
  { order: 1, text: "one", startMs: 0, endMs: 5000 },
];
const plan = [
  { visualQuery: "a", altQuery: "b", backupQuery: "a", mustShow: "A", named: "" },
  { visualQuery: "c", altQuery: "", backupQuery: "d", mustShow: "C", named: "Khewra Salt Mine", newsPhoto: "n" },
];
const at = (atMs: number) => [{ atMs, kind: "wrong_picture" as const, why: "" }];

test("the line on screen, what was wanted and what was searched", () => {
  const pick = (ms: number, hero?: { query: string; mustShow: string }) => {
    const { order, line, wanted, searched } = faultLines(at(ms), scenes, plan, hero)[0]!;
    return { order, line, wanted, searched };
  };
  assert.deepEqual(pick(7000), { order: 2, line: "two", wanted: "C", searched: ["Khewra Salt Mine", "c", "d"] });
  assert.deepEqual(pick(4999), { order: 1, line: "one", wanted: "A", searched: ["a", "b"] });
  const hero = { query: "open", mustShow: "Opening" };
  assert.deepEqual(pick(400, hero), { order: 1, line: "one", wanted: "Opening", searched: ["open"] });
  assert.deepEqual(pick(3000, hero).searched, ["a", "b"]);
  assert.equal(pick(99_000).order, 2);
  assert.equal(faultLines(at(1), [], [])[0]!.order, 0);
});

test("only the fixed line changes, and its old exact name is gone", () => {
  const hero = { query: "open", mustShow: "Opening" };
  const two = fixPlan(plan, hero, [{ order: 2, show: "New", search: ["x", "y"] }], "T");
  assert.equal(two.plan[0], plan[0]);
  assert.deepEqual(two.plan[1], { visualQuery: "x", altQuery: "y", backupQuery: "", mustShow: "New", named: "", newsPhoto: "", fixedAt: "T" });
  assert.equal(two.hero, hero);
  const one = fixPlan(plan, hero, [{ order: 1, show: "New", search: ["x"] }], "T");
  assert.deepEqual(one.hero, { query: "x", mustShow: "New" });
  // Only an own photo: the words stay, the line is marked.
  assert.deepEqual(fixPlan(plan, hero, [{ order: 2 }], "T").plan[1], { ...plan[1], fixedAt: "T" });
});

test("Try again keeps the owner's pictures and nothing else", () => {
  const old = fixPlan(plan, null, [{ order: 2, show: "New", search: ["x"] }], "T").plan;
  const kept = keepFixedPictures(plan.map((p) => ({ ...p, purpose: "point" })), old);
  assert.deepEqual(kept[0], { ...plan[0], purpose: "point" });
  assert.equal(kept[1]!.mustShow, "New");
  assert.equal(kept[1]!.purpose, "point");
  assert.deepEqual(keepFixedPictures(plan, []), plan);
});

/* ---------- The worker: good pictures are kept, only the wrong line is new ---------- */
const pic = (file: string, id = 1): FoundMedia => ({ file, kind: "image", sourceUrl: `x/${file}`, provider: "pixabay", id });
const shotAt = (order: number, startMs: number, endMs: number): KeptShot => ({ order, startMs, endMs });
const base: Kept = {
  voiceKey: "v", savedAt: "2027-01-02T10:00:00.000Z",
  shots: [shotAt(1, 0, 3000), shotAt(2, 3000, 5000), shotAt(2, 5000, 8000), shotAt(3, 8000, 12_000)],
  media: [pic("a.jpg"), pic("b.jpg", 2), pic("c.jpg", 3), pic("d.jpg", 4)],
  wrong: [2], planned: [["a.jpg", "a flute"]], cutIns: [], clips: ["d.jpg"], heroUsed: true,
};

test("which lines are searched: the wrong ones, and a line changed after the pictures were kept", () => {
  assert.deepEqual([...linesToSearch(base, [])], [2]);
  assert.deepEqual([...linesToSearch(base, [{ fixedAt: "2027-01-02T09:00:00.000Z" }, {}, { fixedAt: "2027-01-02T11:00:00.000Z" }])], [2, 3]);
});

test("the kept pictures and the new one make one video without a gap", () => {
  const fresh = [shotAt(1, 0, 3000), shotAt(2, 3000, 5500), shotAt(2, 5500, 8000), shotAt(3, 8000, 12_000)];
  const out = joinKept(fresh, [null, pic("new.jpg", 9), null, null], base, new Set([2]));
  assert.deepEqual(out.media.map((m) => m?.file), ["a.jpg", "new.jpg", "d.jpg"]);
  assert.deepEqual(out.shots.map((s) => [s.startMs, s.endMs]), [[0, 3000], [3000, 8000], [8000, 12_000]]);
  // Nothing found for the line: the picture before stays, never the wrong one.
  assert.deepEqual(joinKept(fresh, [null, null, null, null], base, new Set([2])).media.map((m) => m?.file), ["a.jpg", "d.jpg"]);
  // Line 1 was wrong and nothing was found: the next picture starts at 0.
  assert.equal(joinKept(fresh, [null, null, null, null], base, new Set([1])).shots[0]!.startMs, 0);
});

test("a picture called wrong is not kept, also not as a framed photo", () => {
  const framed = [{ ...shotAt(1, 0, 3000), flow: { focusPull: false as const, cutIn: false, inset: pic("in.jpg") } }, shotAt(2, 3000, 5000)];
  const out = withoutGone(framed, [pic("a.jpg"), pic("b.jpg")], new Set(["in.jpg", "b.jpg"]));
  assert.equal(out.shots[0]!.flow!.inset, undefined);
  assert.deepEqual(out.media.map((m) => m?.file), ["a.jpg", undefined]);
});

test("save, load and drop: real files, another voice keeps nothing", async () => {
  const root = mkdtempSync(path.join(tmpdir(), "kept-"));
  const before = { dir: process.env.STORAGE_DIR, driver: process.env.STORAGE };
  process.env.STORAGE_DIR = path.join(root, "storage");
  process.env.STORAGE = "local";
  try {
    const job = path.join(root, "job");
    mkdirSync(job);
    for (const f of ["a.jpg", "b.jpg", "c.jpg", "d.jpg"]) writeFileSync(path.join(job, f), f);
    await saveKept("story1", "ne", job, base);
    assert.equal(await loadKept("story1", "ne", "other voice", job), null);
    assert.equal(await loadKept("story1", "en", "v", job), null);
    const back = (await loadKept("story1", "ne", "v", job))!;
    assert.match(back.media[0]!.file, /^kept-\w+-a\.jpg$/);
    assert.equal(readFileSync(path.join(job, back.media[2]!.file), "utf8"), "c.jpg");
    assert.deepEqual([back.planned[0]![0], back.clips[0]], [back.media[0]!.file, back.media[3]!.file]);
    await dropKept("story1", "ne");
    assert.equal(await loadKept("story1", "ne", "v", job), null);
  } finally {
    process.env.STORAGE_DIR = before.dir;
    process.env.STORAGE = before.driver;
    if (before.dir === undefined) delete process.env.STORAGE_DIR;
    if (before.driver === undefined) delete process.env.STORAGE;
    rmSync(root, { recursive: true, force: true });
  }
});

test("your own photo goes to the line you chose; the others are spread as before", () => {
  const none = [false, false, false, false, false];
  assert.deepEqual([...pictureSpots(none, 1, [4])], [[4, 0]]);
  assert.deepEqual([...pictureSpots(none, 2, [1, 1])], [[1, 1]], "the newest one wins");
  assert.deepEqual([...pictureSpots(none, 2, [undefined, 2])].sort(), [[2, 1], [3, 0]]);
  assert.deepEqual([...pictureSpots(none, 2)], [...pictureSpots(none, 2, [])]);
  assert.deepEqual([...pictureSpots([false, true, false], 1)], [[2, 0]]);
});

test("the exact times win over the text, and a good video shows nothing", () => {
  const style = { held: [{ atMs: 5240, kind: "wrong_picture", why: "olives" }] };
  assert.equal(heldFaults({ lastError: SALT, style })[0]!.atMs, 5240);
  assert.equal(heldFaults({ lastError: SALT, style: { held: [{ atMs: "x" }] } }).length, 2);
  assert.deepEqual(heldFaults({ lastError: null, style }), []);
});
