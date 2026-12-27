/** HOOK RULES (2026-12-27): a hook is a sentence with a surprise, not a label like "1979 UNESCO Stupa". */
import { test } from "node:test";
import assert from "node:assert/strict";
import { frameTextFromHook, hookLabelProblem, hookRulesOn, LABEL_HOOK, pickBestHook, retentionProblems, YEAR_HOOK } from "@dualflow/shared";
import { retryNote } from "./script";

test("a year next to a name is no hook", () => {
  for (const hook of ["1979 UNESCO Swayambhunath Stupa", "1979 UNESCO World Heritage Site.", "In 1953, Mount Everest.", "१९७९ युनेस्को स्वयम्भूनाथ स्तूप", "सन् १९७९ मा युनेस्को"]) {
    assert.equal(hookLabelProblem(hook), YEAR_HOOK, hook);
  }
  // A verb does not help when a year is all the hook has.
  assert.equal(hookLabelProblem("Swayambhunath joined UNESCO in 1979."), YEAR_HOOK);
});

test("a number next to a name is a label", () => {
  for (const hook of ["108 Muktinath water spouts", "5,416 metres Thorong La Pass", "355 Nepal tigers", "१०८ मुक्तिनाथ धारा", "५,४१६ मिटर थोरङ पास"]) {
    assert.equal(hookLabelProblem(hook), LABEL_HOOK, hook);
  }
});

test("hooks that are a full thought still pass", () => {
  for (const hook of [
    "9% of Earth's birds live here.",
    "Nine percent of all birds live here.",
    "3x deeper than the Grand Canyon.",
    "The deepest gorge on Earth is in Nepal.",
    "100 rhinos left. Now 752.",
    "100 rhinos then, 752 today.",
    "Nepal fits inside Chile five times.",
    "In 1970 only 100 rhinos were left.",
    "2000 temples stand in one valley.",
    "3,808 glaciers hide in Nepal.",
    "Swayambhunath's eyes watch all four directions.",
    "He has stood on top of the world more times than most people have flown in a plane.",
    "विश्वका नौ प्रतिशत चरा नेपालमा छन्।",
    "नेपालमा ३५५ बाघ बाँकी छन्।",
    "१०० गैँडा मात्र बाँकी थिए।",
    "यहाँ ३,८०८ हिमनदी लुकेका छन्।",
    "एउटै जङ्गलमा ६५० चरा बस्छन्।",
  ]) {
    assert.equal(hookLabelProblem(hook), "", hook);
  }
});

test("the sentence wins against the label, and one retry note explains it", () => {
  const options = ["1979 UNESCO Swayambhunath Stupa", "Swayambhunath's eyes watch all four directions."];
  assert.equal(pickBestHook(options, { subject: ["swayambhunath"] })?.text, options[1]);
  const problems = retentionProblems({ lines: [options[0]!, "Would you go?"], language: "en" });
  assert.ok(problems.includes(YEAR_HOOK));
  assert.match(retryNote([YEAR_HOOK]), /FULL SENTENCE with a verb/);
  assert.match(retryNote([LABEL_HOOK]), /FULL SENTENCE with a verb/);
});

test("frame 1: a year label becomes the spoken sentence; a good text stays", () => {
  assert.deepEqual(frameTextFromHook(["1979", "UNESCO site"], "Its eyes watch all four directions."), ["Its eyes watch", "all four directions"]);
  assert.equal(frameTextFromHook(["355 tigers", "in Nepal"], "355 tigers live in Nepal."), null);
  assert.equal(frameTextFromHook(["1979", "UNESCO site"], "1979 UNESCO Stupa"), null); // nothing better to show
  assert.equal(frameTextFromHook(["1979"], "Its painted eyes have been watching all four directions of this valley for ages."), null); // too long
});

test("HOOK_RULES=off = as before", () => {
  assert.equal(hookRulesOn({}), true);
  assert.equal(hookRulesOn({ HOOK_RULES: "off" }), false);
  assert.equal(hookRulesOn({ RETENTION_RULES: "off" }), false);
  process.env.HOOK_RULES = "off";
  try {
    const label = "1979 UNESCO Swayambhunath Stupa";
    assert.equal(pickBestHook([label, "Its eyes watch all four directions."], { subject: ["swayambhunath"] })?.text, label);
    assert.ok(!retentionProblems({ lines: [label], language: "en" }).includes(YEAR_HOOK));
  } finally {
    delete process.env.HOOK_RULES;
  }
});
