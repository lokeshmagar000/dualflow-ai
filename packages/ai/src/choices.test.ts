import assert from "node:assert/strict";
import { test } from "node:test";
import { trueChoices } from "./script";

const scenes = (last: string) => [{ order: 1, text: "बाघ यहाँ बस्छ।" }, { order: 2, text: last }];
const tiger = { word: "बाघ", label: "बाघ", name: "Bengal tiger", kind: "animal" as const };
const deer = { word: "चित्तल,", label: "चित्तल", name: "Spotted deer", kind: "animal" as const };

test("both choices of the last question are kept, in spoken order", () => {
  const kept = trueChoices([{ ...deer, word: "चित्तल" }, tiger], scenes("बाघ कि चित्तल, कुन रोज्नुहुन्छ?"));
  assert.deepEqual(kept.map((c) => c.word), ["बाघ", "चित्तल"]);
});

test("all or nothing: no question, one choice, the same thing twice or a word that is not said = none", () => {
  assert.deepEqual(trueChoices([tiger, { ...deer, word: "चित्तल" }], scenes("बाघ र चित्तल सँगै बस्छन्।")), []);
  assert.deepEqual(trueChoices([tiger], scenes("बाघ कि चित्तल?")), []);
  assert.deepEqual(trueChoices([tiger, { ...tiger, label: "x" }], scenes("बाघ कि चित्तल?")), []);
  assert.deepEqual(trueChoices([tiger, { ...deer, word: "गैंडा" }], scenes("बाघ कि चित्तल?")), []);
  assert.deepEqual(trueChoices([], scenes("तपाईंले बाघ देख्नुभएको छ?")), []);
});
