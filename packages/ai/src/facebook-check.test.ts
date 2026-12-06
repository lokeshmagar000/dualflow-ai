/** FACEBOOK CHECK (2026-12-06): frame 1 text with the sound off + a clean caption, in plain code. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { devanagariLetterShare, facebookCheck } from "@dualflow/shared";

const good = {
  language: "en" as const,
  hookLines: ["8 of 10", "highest peaks"],
  title: "Nepal hosts 8 of the world's 10 highest peaks",
  description: "Everest, Kanchenjunga, Lhotse... all in one small country.",
  hashtags: ["nepal", "everest", "himalayas", "facts", "namastefacts"],
};
const bad = (r: ReturnType<typeof facebookCheck>) => r.items.filter((i) => !i.ok).map((i) => i.key);

test("a clean English short passes every Facebook check", () => {
  const r = facebookCheck(good);
  assert.equal(r.score, r.total);
  assert.equal(r.total, 5);
});

test("a TITLE: label or a file name in the caption is caught", () => {
  assert.deepEqual(bad(facebookCheck({ ...good, title: "TITLE: Why Nepal has 8 of 10 peaks" })), ["fbClean"]);
  assert.deepEqual(bad(facebookCheck({ ...good, description: "NEPALI-rhino-short.mp4" })), ["fbClean"]);
});

test("frame 1 text needs a number or comparison and must be short", () => {
  assert.ok(bad(facebookCheck({ ...good, hookLines: ["Meet the mountains"] })).includes("fbHook"));
  assert.ok(bad(facebookCheck({ ...good, hookLines: ["Nepal has eight of the ten highest mountains on Earth today"] })).includes("fbHook"));
  // No hook lines saved: the title is what frame 1 showed.
  assert.ok(!bad(facebookCheck({ ...good, hookLines: [], title: "8 of 10 highest peaks are in Nepal" })).includes("fbHook"));
});

test("the caption must be in the page's language", () => {
  assert.ok(bad(facebookCheck({ ...good, language: "ne" })).includes("fbLanguage"));
  const ne = facebookCheck({
    language: "ne",
    hookLines: ["१० मध्ये ८", "अग्ला हिमाल"],
    title: "संसारका १० अग्ला हिमालमध्ये ८ नेपालमा",
    description: "सगरमाथा, कञ्चनजङ्घा, ल्होत्से... सबै एउटै सानो देशमा।",
    hashtags: ["नेपाल", "सगरमाथा", "हिमाल", "facts"],
  });
  assert.deepEqual(bad(ne), []);
});

test("first caption line must be short enough to show before See more", () => {
  assert.ok(bad(facebookCheck({ ...good, title: `Nepal has 8 of 10 peaks ${"and more ".repeat(15)}` })).includes("fbFirstLine"));
});

test("hashtags: 3 to 5", () => {
  assert.ok(bad(facebookCheck({ ...good, hashtags: ["nepal"] })).includes("fbHashtags"));
  assert.ok(bad(facebookCheck({ ...good, hashtags: Array.from({ length: 12 }, (_, i) => `t${i}`) })).includes("fbHashtags"));
});

test("Devanagari share counts letters only", () => {
  assert.equal(devanagariLetterShare("123 !!"), 0);
  assert.ok(devanagariLetterShare("नेपाल Nepal") > 0.4);
});
