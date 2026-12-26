import { test } from "node:test";
import assert from "node:assert/strict";
import { captionTop, cinematicQueries, gradeFor, hasYear, mergeEmptyShots, numbersIn, planCamera, qualityCheck, shotTypeOf, spokenNumbers, unsupportedNumbers } from "./cinema";
import { bigTextTimes } from "./v2types";
import { pickFile, sharpnessOf } from "./stock";

test("shot types: the AI's answer, else a guess from the words", () => {
  assert.equal(shotTypeOf("macro"), "macro");
  assert.equal(shotTypeOf("", "himalaya aerial view"), "aerial");
  assert.equal(shotTypeOf("nonsense", "coral reef fish"), "underwater");
  assert.equal(shotTypeOf("", "kathmandu city"), "wide");
});

test("search asks for the planned kind of shot first", () => {
  assert.deepEqual(cinematicQueries(["snow leopard", "leopard"], "macro"), ["snow leopard macro close up", "snow leopard", "leopard"]);
  assert.deepEqual(cinematicQueries(["himalaya aerial"], "aerial"), ["himalaya aerial"]);
  assert.deepEqual(cinematicQueries(["kathmandu"], "wide"), ["kathmandu"]);
});

test("grade from the topic", () => {
  assert.equal(gradeFor("ocean", "anything"), "ocean");
  assert.equal(gradeFor("", "Why snow leopards cannot roar"), "wildlife");
  assert.equal(gradeFor("", "The Rana dynasty of Nepal"), "history");
  assert.equal(gradeFor("", "How batteries work"), "science");
});

test("camera plan follows the story", () => {
  const base = { startMs: 0, endMs: 1000, photo: false };
  const plan = planCamera([
    { ...base, order: 1, purpose: "hook", shot: "close", extra: false },
    { ...base, order: 2, purpose: "point", shot: "aerial", extra: false },
    { ...base, order: 2, purpose: "point", shot: "aerial", extra: true },
    { ...base, order: 3, purpose: "point", shot: "wide", extra: false, year: true },
    { ...base, order: 4, purpose: "open_loop", shot: "wide", extra: false },
    { ...base, order: 5, purpose: "payoff", shot: "macro", extra: false },
  ]);
  assert.deepEqual(plan.map((p) => p.transition), ["cut", "cut", "zoom", "light", "whip", "flash"]);
  assert.equal(plan[0]!.move, "push");
  assert.equal(plan[1]!.move, "panRight");
  assert.equal(plan[2]!.move, "panLeft");
  assert.equal(plan[3]!.move, "pull");
  assert.equal(plan[5]!.move, "push");
});

test("years, captions away from the subject", () => {
  assert.ok(hasYear("It became official in 1962."));
  assert.ok(hasYear("सन् १९६२ मा"));
  assert.ok(!hasYear("about 300 to 400 animals"));
  assert.equal(captionTop("bottom", false), "30%");
  assert.equal(captionTop("middle", false), "66%");
  assert.equal(captionTop(undefined, false), "60%");
});

test("numbers: digits, Nepali digits and English words", () => {
  assert.deepEqual(numbersIn("8,849 m and १९६२"), ["8849", "1962"]);
  assert.deepEqual(spokenNumbers("nineteen sixty-two"), ["1962"]);
  assert.deepEqual(spokenNumbers("one hundred ninety-three countries"), ["193"]);
  assert.deepEqual(spokenNumbers("five thousand five hundred metres"), ["5500"]);
});

test("fact check flags numbers that no fact contains", () => {
  const facts = ["Snow leopards live at 3,000 to 5,500 metres.", "Nepal has an estimated 301-400 snow leopards."];
  assert.deepEqual(unsupportedNumbers(["They live up to five thousand five hundred metres high."], facts), []);
  assert.deepEqual(unsupportedNumbers(["They can jump fifteen metres."], facts), ["15"]);
  assert.deepEqual(unsupportedNumbers(["Two cubs"], facts), []);
});

test("empty shots are merged into the one before (no repeated pictures)", () => {
  const shots = [
    { startMs: 0, endMs: 1000 },
    { startMs: 1000, endMs: 2000 },
    { startMs: 2000, endMs: 3000 },
  ];
  const r = mergeEmptyShots(shots, ["a", null, "c"]);
  assert.deepEqual(r.media, ["a", "c"]);
  assert.equal(r.shots[0]!.endMs, 2000);
  const r2 = mergeEmptyShots(shots, [null, "b", "c"]);
  assert.deepEqual(r2.media, ["b", "c"]);
  assert.equal(r2.shots[0]!.startMs, 0);
});

test("sharpness: a wide clip in a tall Short needs a big file", () => {
  assert.equal(sharpnessOf(1080, 1920, true), 1);
  assert.ok(Math.abs(sharpnessOf(1920, 1080, true) - 0.5625) < 0.001);
  const files = [
    { width: 1280, height: 720 },
    { width: 1920, height: 1080 },
    { width: 3840, height: 2160 },
  ];
  assert.equal(pickFile(files, false)!.width, 1920);
  assert.equal(pickFile(files, true)!.width, 3840);
});

test("quality check lists the problems", () => {
  const r = qualityCheck({
    language: "en",
    hookLines: ["This big cat", "cannot roar"],
    shots: [
      { id: "p:1", checked: true, lowRes: false, durationMs: 2000, transition: "cut" },
      { id: "p:1", checked: false, lowRes: true, durationMs: 9000, transition: "whip" },
    ],
    spokenLines: ["This big cat cannot roar.", "It can jump fifteen metres?"],
    captionWords: ["This"],
    facts: ["Snow leopards cannot roar."],
    cards: [],
    lastPurpose: "loop_back",
    musicVolume: 0.22,
    logoScale: 0.7,
  });
  const bad = r.items.filter((i) => !i.ok).map((i) => i.key);
  assert.deepEqual(bad.sort(), ["claims", "relevance", "repeats", "transitions", "weak"]);
});

test("qualityCheck: V3 adds the hook-number and hero-shot checks (and only then)", () => {
  const base = {
    language: "en" as const,
    hookLines: ["100 left", "now 752"],
    shots: [{ id: "p:1", checked: true, lowRes: false, durationMs: 2000, transition: "cut" as const }],
    spokenLines: ["100 rhinos left. Now 752."],
    captionWords: ["100"],
    facts: ["Only 100 rhinos were left; now there are 752."],
    cards: [],
    lastPurpose: "loop_back",
    musicVolume: 0.22,
    logoScale: 0.7,
  };
  assert.equal(qualityCheck(base).total, 12);
  const v3 = qualityCheck({ ...base, v3: { hookStrong: true, hookText: "100 rhinos left. Now 752.", heroFirst: false } });
  assert.equal(v3.total, 14);
  assert.deepEqual(v3.items.filter((i) => !i.ok).map((i) => i.key), ["heroFirst"]);
});

test("qualityCheck: with the title, V3 also checks worn-out lines, the ending, numbers and hard words", () => {
  const base = {
    language: "en" as const,
    hookLines: ["100 left", "now 752"],
    shots: [{ id: "p:1", checked: true, lowRes: false, durationMs: 2000, transition: "cut" as const }],
    captionWords: ["100"],
    facts: ["Only 100 rhinos were left; now there are 752."],
    cards: [],
    lastPurpose: "loop_back",
    musicVolume: 0.22,
    logoScale: 0.7,
  };
  const v3 = { hookStrong: true, hookText: "100 rhinos left. Now 752.", heroFirst: true, title: "Nepal's rhinos came back from 100 to 752" };
  const bad = qualityCheck({
    ...base,
    spokenLines: ["100 rhinos left. Now 752.", "In 1996 there were 372, and 612 in 2005.", "But that's not even the strangest part: tectonic plates.", "That's why Nepal's rhinos came back."],
    v3,
  });
  assert.equal(bad.total, 18);
  // ("claims" also fails here: the made-up years are not in the facts, as it should.)
  assert.deepEqual(bad.items.filter((i) => !i.ok).map((i) => i.key).sort(), ["claims", "endingNotTitle", "freshLines", "numbers", "plainWords"]);
  const good = qualityCheck({
    ...base,
    spokenLines: ["100 rhinos left. Now 752.", "Rangers walk these grasslands every night.", "Look closer: a calf hides behind its mother. Would you spot it?"],
    v3,
  });
  assert.deepEqual(good.items.filter((i) => !i.ok).map((i) => i.key), []);
  // Nepali: no hard-word check (17 checks).
  assert.equal(qualityCheck({ ...base, language: "ne", spokenLines: ["एक सय गैँडा।"], v3 }).total, 17);
});

test("Nepali number words are read too, so the Nepali video's numbers get checked (2026-12-10)", async () => {
  const { nepaliSpokenNumbers } = await import("./cinema");
  assert.deepEqual(nepaliSpokenNumbers("एक सय एक्कासी प्रजातिका स्तनधारी जीवहरू पाइन्छन्।"), ["181"]);
  assert.deepEqual(nepaliSpokenNumbers("एक सयभन्दा बढी स्तनधारी"), ["100"]);
  assert.deepEqual(nepaliSpokenNumbers("सन् दुई हजार पच्चीसमा"), ["2025"]);
  assert.deepEqual(nepaliSpokenNumbers("सन् उन्नाइस सय बयसट्ठी, डिसेम्बर सोह्र तारिखमा"), ["1962", "16"]);
  assert.deepEqual(nepaliSpokenNumbers("आठ हजार आठ सय उनन्चास मिटर अग्लो"), ["8849"]);
  assert.deepEqual(nepaliSpokenNumbers("तीन लाख मानिस"), ["300000"]);
  assert.deepEqual(nepaliSpokenNumbers("हजारौं वर्ष पुरानो"), []); // "thousands of years" is not one number
  assert.deepEqual(nepaliSpokenNumbers("नेपाल सुन्दर छ।"), ["6"]); // "छ" (is) = 6, but numbers up to 12 are ignored by the check
  // The check: the Nepali line says 181, the facts say 208 -> flagged; a matching fact -> fine.
  assert.deepEqual(unsupportedNumbers(["एक सय एक्कासी प्रजातिका स्तनधारी"], ["Nepal has 208 mammal species."]), ["181"]);
  assert.deepEqual(unsupportedNumbers(["एक सय एक्कासी प्रजातिका स्तनधारी"], ["Nepal is home to 181 mammal species."]), []);
});

test("captions stay low while a big number or pop text is at the top (night of 2026-12-23)", () => {
  assert.equal(captionTop("bottom", false, true), "60%");
  assert.equal(captionTop("bottom", true, true), "72%");
  assert.equal(captionTop("middle", false, true), "66%");
  const times = bigTextTimes({
    cards: [{ startMs: 2700, endMs: 5500, big: "1979", small: "UNESCO" }],
    beat: { atMs: 4000, text: "STEPS", textAtMs: 6500 },
    payoffPop: { atMs: 13000, text: "UNITY" },
  });
  assert.deepEqual(times.map((t) => t.startMs), [2700, 6500, 13000]);
});

test("number check: both spellings of 70 are known", () => {
  assert.deepEqual(unsupportedNumbers(["चितवनका दुई बाघ दुई सय सत्तर किलोग्राम नाघे।"], ["Two male tigers exceeded 270 kilograms."]), []);
  assert.deepEqual(unsupportedNumbers(["दुई सय सत्तरी किलोग्राम"], ["It weighed 200 kilograms."]), ["270"]);
});

test("digits with a scale word are one number: 50 million = ५ करोड = पाँच करोड (2026-12-25)", () => {
  const facts = ["The collision was around 50 million years ago.", "It lies at 4,000 m.", "Between 3 to 5 million people visit."];
  assert.deepEqual(unsupportedNumbers(["५ करोड वर्ष", "पाँच करोड वर्ष", "Fifty million years", "50-million-year-old rock", "४ हजार मिटर", "5 million"], facts), []);
  assert.deepEqual(unsupportedNumbers(["२५ लाख वर्ष"], facts), ["2500000"]);
  assert.deepEqual(unsupportedNumbers(["५ करोड ५० लाख"], []), ["55000000"]);
  assert.deepEqual(unsupportedNumbers(["1.1 million"], []), ["1100000"]);
  // "करोडौं" = tens of millions, not one number. 400 is not 4,000.
  assert.deepEqual(unsupportedNumbers(["करोडौं वर्ष", "400 m"], facts), ["400"]);
});
