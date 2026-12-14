import { test } from "node:test";
import assert from "node:assert/strict";
import { applyNumberFixes, linesWithWrongNumbers, trueCards } from "./numbers";

const facts = ["In May 2026 Kami Rita Sherpa reached the summit of Everest for the 32nd time.", "Everest is 8,849 metres high."];
const scenes = [
  { order: 1, text: "He has climbed Everest 32 times.", parts: [] },
  { order: 2, text: "He started in 1994, | and he is 56 years old.", parts: [{ text: "He started in 1994,", visualQuery: "a", mustShow: "" }, { text: "and he is 56 years old.", visualQuery: "b", mustShow: "" }] },
  { order: 3, text: "कामी रिताले तीस पटक सगरमाथा चढे।", parts: [] },
];

test("finds the lines whose numbers are not in the facts (English digits and Nepali words)", () => {
  const wrong = linesWithWrongNumbers(scenes, facts);
  assert.deepEqual(wrong.map((w) => w.order), [2, 3]);
  assert.deepEqual(wrong[0]!.parts, ["He started in 1994,", "and he is 56 years old."]);
  assert.ok(wrong[1]!.numbers.includes("30"));
});

test("a rewritten line is used only when it passes the check; its pieces keep their pictures", () => {
  const fixes = [
    { order: 2, parts: ["He started young,", "and he never stopped."] },
    { order: 3, parts: ["कामी रिताले चालीस पटक सगरमाथा चढे।"] }, // still wrong (40)
  ];
  const r = applyNumberFixes(scenes, fixes, facts);
  assert.deepEqual(r.fixed, [2]);
  assert.deepEqual(r.kept, [3]);
  assert.equal(r.scenes[1]!.text, "He started young, and he never stopped.");
  assert.equal(r.scenes[1]!.parts[1]!.visualQuery, "b");
  assert.equal(r.scenes[2]!.text, scenes[2]!.text);
});

test("number cards must show a number from the facts", () => {
  assert.deepEqual(trueCards([{ big: "32" }, { big: "8,849 m" }, { big: "45" }], facts).map((c) => c.big), ["32", "8,849 m"]);
});
