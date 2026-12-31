/** LEARNING: careful hints from the numbers of posted videos. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { learnedLines, lessonsFrom, lessonText, pausedChecks, readRows, whatItHad, type VideoResult } from "@dualflow/shared";

const video = (i: number, held: number, had: Record<string, boolean>, more: Partial<VideoResult> = {}): VideoResult => ({ variantId: `v${i}`, platform: "youtube", language: "en", title: "", at: "2027-01-10T00:00:00Z", views: 100, held, typed: held, had, ...more });
/** `n` videos, half with the thing (held `a`), half without (held `b`). */
const half = (n: number, key: string, a: number, b: number) => Array.from({ length: n }, (_, i) => video(i, i % 2 ? a : b, { [key]: Boolean(i % 2) }));

test("nothing is said before 10 videos, or with fewer than 5 on one side", () => {
  assert.deepEqual(lessonsFrom(half(9, "has:question", 80, 40)), []);
  assert.deepEqual(lessonsFrom(Array.from({ length: 20 }, (_, i) => video(i, i < 4 ? 90 : 40, { "has:question": i < 4 }))), []);
});

test("a clear difference is a hint, a small one is not", () => {
  const [l] = lessonsFrom(half(12, "has:question", 72, 60));
  assert.equal(l!.verdict, "better");
  assert.equal(lessonText(l!), "YouTube: a question on frame 1 looks better (+12 points, 6 videos with it, 6 without)");
  assert.equal(lessonsFrom(half(12, "has:question", 62, 60))[0]!.verdict, "same");
});

test("the two channels are not mixed up: a language that holds more is no lesson", () => {
  // Every Nepali video asks a question and holds 80, every English one does not and holds 50.
  const list = Array.from({ length: 20 }, (_, i) => video(i, i % 2 ? 80 : 50, { "has:question": Boolean(i % 2) }, { language: i % 2 ? "ne" : "en" }));
  assert.equal(lessonsFrom(list)[0]!.verdict, "same");
});

test("a check point stops counting only when the videos speak against it, and never a real fault", () => {
  assert.deepEqual([...pausedChecks(lessonsFrom(half(12, "ytTitle", 50, 70)))], ["ytTitle"]);
  assert.deepEqual([...pausedChecks(lessonsFrom(half(12, "ytTitle", 70, 50)))], []);
  assert.deepEqual([...pausedChecks(lessonsFrom(half(12, "ytLanguage", 50, 70)))], []);
  assert.deepEqual([...pausedChecks(lessonsFrom(half(12, "has:number", 50, 70)))], []);
  // A Facebook point is not judged by YouTube numbers.
  assert.deepEqual(lessonsFrom(half(12, "fbHook", 50, 70)), []);
});

test("what a video had: seen in both languages", () => {
  const base = { title: "x", description: "", hashtags: [], durationSec: 25 };
  const ne = whatItHad({ ...base, language: "ne", hookLines: ["याकले त", "दूध दिँदैन"] });
  assert.deepEqual([ne["has:not"], ne["has:question"], ne["has:number"], ne["has:under30"]], [true, false, false, true]);
  assert.equal(whatItHad({ ...base, language: "en", hookLines: ["Tea or carpets?"] })["has:question"], true);
});

test("the topic list gets the lessons and the mistakes; broken rows are left out", () => {
  assert.deepEqual(learnedLines([], []), []);
  const mistakes = readRows<never>([{ value: "{" }, { value: "null" }, { value: JSON.stringify({ at: "2026-12-31T01:00:00Z", topic: "Yak cheese", language: "en", state: "fixed", note: "taken out: wrong picture at 0:14 (Highland\ncattle)", pictures: ["pexels:5"] }) }]);
  const lines = learnedLines(lessonsFrom(half(12, "has:question", 72, 60)), mistakes);
  assert.ok(lines.some((l) => l.includes("a question on frame 1 looks better")));
  assert.equal(lines.at(-1), "- 2026-12-31 Yak cheese (en): taken out: wrong picture at 0:14 (Highland cattle)");
});
