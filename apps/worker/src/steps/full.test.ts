import { test } from "node:test";
import assert from "node:assert/strict";
import { shortPlans } from "./full";

const lines = Array.from({ length: 30 }, (_, i) => ({ order: i + 1, startMs: i * 5000, endMs: i * 5000 + 4800 }));
const research = {
  chapters: [{ title: "The record", firstScene: 3, lastScene: 10 }],
  hookMoments: [{ hookScene: 6, firstScene: 3, lastScene: 9, hookText: "32 times on Everest" }],
};

test("shorts from a full video start with the hook (Nepali hook text from the script)", () => {
  const plans = shortPlans({ research, text: { shortHooks: ["एभरेस्ट ३२ पटक"] }, language: "ne" }, lines, 3);
  assert.equal(plans.length, 1);
  assert.equal(plans[0]!.hook, true);
  assert.equal(plans[0]!.title, "एभरेस्ट ३२ पटक");
  assert.equal(plans[0]!.segments[0]!.fromMs, 25000 - 120); // hook line (scene 6) first
});

test("HOOK_SHORTS=off or no hook moments: whole chapters, as before", () => {
  const old = process.env.HOOK_SHORTS;
  process.env.HOOK_SHORTS = "off";
  try {
    const plans = shortPlans({ research, text: { chapterTitles: ["रेकर्ड"] }, language: "ne" }, lines, 3);
    assert.equal(plans[0]!.hook, false);
    assert.equal(plans[0]!.segments.length, 1);
    assert.equal(plans[0]!.title, "रेकर्ड");
  } finally {
    if (old === undefined) delete process.env.HOOK_SHORTS;
    else process.env.HOOK_SHORTS = old;
  }
  const plans = shortPlans({ research: { chapters: research.chapters }, text: null, language: "en" }, lines, 3);
  assert.equal(plans[0]!.title, "The record");
});
