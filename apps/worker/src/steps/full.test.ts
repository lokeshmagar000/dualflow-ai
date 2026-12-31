import { test } from "node:test";
import assert from "node:assert/strict";
import { descriptionText, videoTextFile } from "@dualflow/shared";
import { splitFullVideo, withChapterTimes } from "./full";

const scenes = Array.from({ length: 30 }, (_, i) => ({ order: i + 1, purpose: "point", text: "", startMs: i * 5000, endMs: i * 5000 + 4800 }));
const research = {
  chapters: [
    { title: "One", firstScene: 4, lastScene: 10 },
    { title: "Two", firstScene: 11, lastScene: 20 },
    { title: "Three", firstScene: 21, lastScene: 30 },
  ],
};

test("chapter times stand after the first part of the description, start at 0:00 and are not doubled by a remake", () => {
  const text = { chapterTitles: ["एक", "दुई", "तीन"] };
  const once = withChapterTimes("कथा।\n\n@handle", research, text, scenes as never, "ne", 150_000);
  assert.equal(once, "कथा।\n\nभिडियोका भागहरू:\n0:00 सुरुवात\n0:15 एक\n0:50 दुई\n1:40 तीन\n\n@handle");
  assert.equal(withChapterTimes(once, research, text, scenes as never, "ne", 150_000), once);
});

test("a chapter in the first 10 seconds takes the place of \"Start\"", () => {
  const early = { chapters: [{ title: "Zero", firstScene: 2, lastScene: 3 }, ...research.chapters] };
  assert.match(withChapterTimes("Story.", early, null, scenes as never, "en", 150_000), /Chapters:\n0:00 Zero\n0:15 One\n/);
});

test("what the owner copies keeps the whole chapter list and the question", () => {
  const saved = withChapterTimes("How salt crossed.\n\nIt took weeks.\n\nWould you go?", research, null, scenes as never, "en", 150_000);
  const v = { title: "Salt", description: saved, hashtags: ["salt"] };
  const list = "Chapters:\n0:00 Start\n0:15 One\n0:50 Two\n1:40 Three";
  for (const text of [descriptionText(v, { language: "en", format: "LONG" }), videoTextFile(v, { language: "en", format: "LONG" })]) {
    assert.ok(text.includes(list), text);
    for (const line of ["How salt crossed.", "It took weeks.", "Would you go?"]) assert.ok(text.includes(line), text);
  }
});

test("fewer than 3 chapters: no list (YouTube would not show it)", () => {
  assert.equal(withChapterTimes("Story.", { chapters: research.chapters.slice(0, 1) }, null, scenes as never, "en", 150_000), "Story.");
});

test("the picture changes faster in the first 30 seconds, and never stays longer than 6 s", () => {
  const out = splitFullVideo([{ startMs: 0, endMs: 5000 }, { startMs: 40_000, endMs: 45_000 }, { startMs: 50_000, endMs: 57_000 }]);
  assert.deepEqual(out.map((s) => s.endMs - s.startMs), [2500, 2500, 5000, 3500, 3500]);
});
