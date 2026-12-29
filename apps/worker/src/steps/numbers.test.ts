import { test } from "node:test";
import assert from "node:assert/strict";
import type { Research } from "@dualflow/ai";
import { storyNumberFor } from "./story-number";
import { agreeNumbers, applyNumberFixes, checkShortFacts, fixScriptNumbers, linesWithWrongNumbers, swappedNumbers, trueCards, trueOnScreen } from "./numbers";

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

/* SHORT FACTS (2026-12-22) */
const pack = { pages: [{ ref: "W1", url: "https://en.wikipedia.org/wiki/G", title: "Glaciers of Nepal - Wikipedia", text: "Nepal has 3,808 glaciers. They cover 3,902 km2. The ice shrank 24% since 1977." }] };
const planFor = (claims: string[]) => ({
  summary: "Nepal has 27,000 glaciers. The ice shrank 24%.",
  facts: claims.map((claim) => ({ claim, sourceUrl: "" })),
  visualPlan: [{ idea: "27,000 glaciers feed rivers" }] as unknown as Research["visualPlan"],
});

test("short facts: a fact with a number in no page is removed, and the script must avoid that number", () => {
  const r = checkShortFacts(planFor(["Nepal has 27,000 glaciers", "Nepal has 3,808 glaciers", "They cover 3,902 km2", "The ice shrank 24%"]), pack, "Nepal's 27,000 Glaciers");
  assert.equal(r.checked, true);
  assert.equal(r.research.facts.length, 3);
  assert.deepEqual(r.avoid, ["27000"]);
  assert.equal(r.research.summary, "The ice shrank 24%.");
});

test("short facts: too few facts in the pages = true sentences are added, a wrong number never stays (2026-12-24)", () => {
  const r = checkShortFacts(planFor(["Nepal has 27,000 glaciers", "Nepal has 3,808 glaciers"]), pack, "Nepal's 27,000 glaciers");
  assert.equal(r.checked, true);
  assert.deepEqual(r.avoid, ["27000"]);
  assert.ok(r.research.facts.every((f) => !/27,000/.test(f.claim)));
  assert.ok(r.research.facts.length >= 2);
});

test("short facts: title, headline and hook are fixed in the same single request; a text still wrong stays", async () => {
  const realFetch = globalThis.fetch;
  const env = { ...process.env };
  Object.assign(process.env, { AI_PROVIDER: "gemini", GEMINI_API_KEY: "test-key" });
  delete process.env.AI_MODE;
  delete process.env.ANTHROPIC_API_KEY;
  let calls = 0;
  const lines = [
    { order: 1, parts: ["Nepal has 3,808 glaciers."] },
    { order: 1001, parts: ["Nepal's 3,808 Glaciers"] },
    { order: 1002, parts: ["28,000 GLACIERS"] },
    { order: 1003, parts: ["3,808", "rivers of ice"] },
  ];
  globalThis.fetch = (async () => {
    calls++;
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({ lines }) }] } }] }));
  }) as typeof fetch;
  try {
    const script = {
      scenes: [{ order: 1, text: "Nepal has 27,000 glaciers.", parts: [] }],
      cards: [],
      title: "Nepal's 27,000 Glaciers",
      thumbnailHeadline: "27,000 GLACIERS",
      hookLines: ["27,000", "rivers of ice"],
      description: "Ice in Nepal.",
    };
    await fixScriptNumbers(script, "en", ["Nepal has 3,808 glaciers"], script, storyNumberFor(["Nepal has 3,808 glaciers"], "Nepal's 3,808 glaciers"));
    assert.equal(calls, 1);
    assert.equal(script.scenes[0]!.text, "Nepal has 3,808 glaciers.");
    assert.equal(script.title, "Nepal's 3,808 Glaciers");
    assert.equal(script.thumbnailHeadline, "27,000 GLACIERS");
    assert.deepEqual(script.hookLines, ["3,808", "rivers of ice"]);
    assert.equal(script.description, "Ice in Nepal.");
  } finally {
    globalThis.fetch = realFetch;
    process.env = env;
  }
});

test("full video: a line that names a source is rewritten in the same request; shorts and news do not ask", async () => {
  const realFetch = globalThis.fetch;
  const env = { ...process.env };
  Object.assign(process.env, { AI_PROVIDER: "gemini", GEMINI_API_KEY: "test-key" });
  delete process.env.AI_MODE;
  delete process.env.ANTHROPIC_API_KEY;
  let calls = 0;
  globalThis.fetch = (async () => {
    calls++;
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({ lines: [{ order: 1, parts: ["Hindus and Buddhists both pray here."] }] }) }] } }] }));
  }) as typeof fetch;
  try {
    const script = () => ({ scenes: [{ order: 1, text: "Wikipedia says the shrine is sacred to both.", parts: [] }], cards: [] });
    const plain = script();
    await fixScriptNumbers(plain, "en", ["The shrine is sacred."]);
    assert.equal(calls, 0);
    const full = script();
    await fixScriptNumbers(full, "en", ["The shrine is sacred."], undefined, null, { noSources: true });
    assert.equal(calls, 1);
    assert.equal(full.scenes[0]!.text, "Hindus and Buddhists both pray here.");
  } finally {
    globalThis.fetch = realFetch;
    process.env = env;
  }
});

test("short facts: the topic's own number is avoided when only a page (not a fact) has it, for something else", () => {
  const tigers = { pages: [{ ref: "W1", url: "u", title: "Bengal tiger - Wikipedia", text: "Nepal had 355 tigers in 2022. Males weigh about 200 kg. Chitwan covers 952 km2." }] };
  const r = checkShortFacts(planFor(["Nepal had 355 tigers", "The count was made in 2022", "Chitwan covers 952 km2"]), tigers, "Why Nepal shelters over two hundred tigers");
  assert.equal(r.checked, true);
  assert.ok(r.avoid.includes("200"), r.avoid.join(", "));
});

const elephants = {
  pages: [
    { ref: "W1", url: "https://en.wikipedia.org/wiki/Indian_elephant", title: "Indian elephant - Wikipedia", text: "The Indian elephant lives in mainland Asia. In Nepal, wild elephants are estimated at 230 individuals. Bulls weigh up to 4,000 kg." },
    { ref: "N1", url: "n", title: "Elephants pose risk in Saptari villages - The Rising Nepal", text: "2026-12-20: Elephants pose risk in Saptari villages" },
  ],
};

test("night of 2026-12-24: the invented 500 elephants do not reach the script, even when 1 fact is left", () => {
  const r = checkShortFacts(planFor(["Over 500 wild elephants live in Nepal", "They are plant eaters"]), elephants, "Why Nepal packs over five hundred wild elephant residents in its southern plains");
  assert.equal(r.checked, true);
  assert.ok(r.avoid.includes("500"));
  const claims = r.research.facts.map((f) => f.claim).join("\n");
  assert.doesNotMatch(claims, /500/);
  assert.match(claims, /230 individuals/);
});

test("a newer count in the news replaces the old one; a news date confirms nothing", () => {
  const tigers = {
    pages: [
      { ref: "W1", url: "w", title: "Bengal tiger - Wikipedia", text: "The population of tigers in Nepal was estimated at 355 in 2022. Tigers have 30 teeth. A tiger of Nepal can weigh 270 kg." },
      { ref: "N1", url: "n", title: "x", text: "2026-07-29: Nepal's Wild Tiger Population Reaches 429, Latest National Survey Reveals" },
    ],
  };
  const r = checkShortFacts(planFor(["Nepal had 355 tigers", "Tigers have 30 teeth", "A park has 29 rangers"]), tigers, "Why Nepal has 355 tigers");
  assert.ok(r.avoid.includes("355"));
  assert.ok(r.avoid.includes("29"));
  assert.ok(!r.avoid.includes("30"));
  const claims = r.research.facts.map((f) => f.claim).join("\n");
  assert.match(claims, /429/);
  assert.doesNotMatch(claims, /355|29 rangers/);
});

test("title and thumbnail say a number the voice says", () => {
  const make = (title: string, titleOptions: string[], thumbnailHeadline: string, text: string) =>
    ({ title, titleOptions, thumbnailHeadline, topicChip: "Wild elephants", scenes: [{ order: 1, text, parts: [] }] }) as unknown as Parameters<typeof agreeNumbers>[0];
  const a = make("500 wild elephants roam Nepal", ["227 wild elephants live in Nepal"], "500 WILD ELEPHANTS", "Nepal counted 227 resident elephants.");
  agreeNumbers(a, "en");
  assert.equal(a.title, "227 wild elephants live in Nepal");
  assert.equal(a.thumbnailHeadline, "227 Wild elephants");
  // Nepali: the number is spoken as words, the thumbnail keeps Nepali digits.
  const b = make("नेपालमा 227 जंगली हात्ती छन्", [], "५०० जंगली हात्ती", "दुई सय सत्ताईस वटा स्थायी हात्ती गणना गरिएको थियो।");
  agreeNumbers(b, "ne");
  assert.equal(b.title, "नेपालमा 227 जंगली हात्ती छन्");
  assert.equal(b.thumbnailHeadline, "२२७ Wild elephants");
  // Already right: nothing changes.
  const c = make("227 elephants in Nepal", ["x"], "227 ELEPHANTS", "Nepal has 227 elephants.");
  agreeNumbers(c, "en");
  assert.equal(c.title, "227 elephants in Nepal");
  assert.equal(c.thumbnailHeadline, "227 ELEPHANTS");
});

test("a value on a graphic must be one both languages may say, small ones too", () => {
  assert.equal(trueOnScreen("8,849 m", facts), true);
  assert.equal(trueOnScreen("८,८४९ मिटर", facts), true);
  assert.equal(trueOnScreen("8,611 m", facts), false);
  assert.equal(trueOnScreen("5", facts), false);
  assert.equal(trueOnScreen("5", ["Only 5 are left."]), true);
  assert.equal(trueOnScreen("1994", ["8849"]), false);
});

test("a fix may not put the story's number in the place of another one (Lukla, 26 Dec 2026)", () => {
  const story = storyNumberFor(["The airport has a 527-metre single asphalt runway.", "The airport is situated at an elevation of 2,860 metres above sea level."], "Lukla's 527 metre runway terrifies pilots")!;
  assert.equal(story.lead, "527");
  // The height is a true fact too: since 2026-12-29 its line is not marked as wrong at all.
  assert.deepEqual(linesWithWrongNumbers([{ order: 3, text: "The airport lies at 2,860 metres.", parts: [] }], story.allowed), []);
  const old = "यो विमानस्थल दुई हजार आठ सय साठी मिटर उचाइमा अवस्थित छ। यहाँ गल्तीको ठाउँ हुँदैन।";
  const lines = [{ order: 3, text: old, parts: [] }];
  const swapped = applyNumberFixes(lines, [{ order: 3, parts: ["यो विमानस्थल पाँच सय सत्ताईस मिटर उचाइमा अवस्थित छ। यहाँ गल्तीको ठाउँ हुँदैन।"] }], story.allowed, story);
  assert.deepEqual(swapped.kept, [3]);
  assert.equal(swapped.scenes[0]!.text, old); // the next step takes only the wrong sentence out
  const without = applyNumberFixes(lines, [{ order: 3, parts: ["यो विमानस्थल धेरै उचाइमा छ। यहाँ गल्तीको ठाउँ हुँदैन।"] }], story.allowed, story);
  assert.deepEqual(without.fixed, [3]);
  const hook = applyNumberFixes([{ order: 1, text: "A 2,860 m runway.", parts: [] }], [{ order: 1, parts: ["A 527 metre runway."] }], story.allowed, story);
  assert.deepEqual(hook.fixed, [1]);
});

test("a number that was taken out does not leave its unit behind (Manaslu, 2026-12-27)", async () => {
  const { withoutEmptyMeasure } = await import("./numbers");
  assert.equal(withoutEmptyMeasure("पदयात्रीहरू धेरै मिटरको लार्के ला पास पुग्छन्।"), "पदयात्रीहरू लार्के ला पास पुग्छन्।");
  assert.equal(withoutEmptyMeasure("मनास्लु आठ हजार मिटरको हिमाल हो।"), "मनास्लु आठ हजार मिटरको हिमाल हो।");
  assert.equal(withoutEmptyMeasure("Trekkers walk many kilometres a day."), "Trekkers walk many kilometres a day.");
});

test("the world's 300,000 wolves are not a fact for a Nepal story (2026-12-28)", () => {
  const world = "The global wild grey wolf population is estimated to be 300,000.";
  const wolf = { pages: [{ ref: "W1", url: "u", title: "Wolf - Wikipedia", text: `${world} The wolf lives in packs in cold mountains. A wolf can weigh 65 kg.` }] };
  const r = checkShortFacts(planFor([world, "The wolf lives in packs in cold mountains"]), wolf, "Why Nepal's wolves live so high");
  assert.ok(r.research.facts.every((f) => !/300,000/.test(f.claim)));
  assert.ok(r.avoid.includes("300000"));
  const compare = checkShortFacts(planFor([world]), wolf, "Nepal's wolves vs the world");
  assert.ok(compare.research.facts.some((f) => /300,000/.test(f.claim)));
});

test("the Roman calendar is not a fact about Nepal's calendar (2026-12-28)", () => {
  const pack = { pages: [{ ref: "W1", url: "u", title: "Calendar - Wikipedia", text: "The Roman calendar contained remnants of a 10-month solar year. The calendar of Nepal starts in April." }] };
  const r = checkShortFacts(planFor(["The calendar of Nepal starts in April"]), pack, "Why Nepal's calendar lives in the future");
  assert.ok(r.research.facts.every((f) => !/Roman/.test(f.claim)));
});

test("a rewrite that only says 'many kilograms' is not used (2026-12-28)", () => {
  const scenes = [{ order: 3, text: "तिनको औसत वजन ४५ किलोग्राम हुन्छ।", parts: [] }] as unknown as Parameters<typeof applyNumberFixes>[0];
  const r = applyNumberFixes(scenes, [{ order: 3, parts: ["तिनको औसत वजन धेरै किलोग्राम हुन्छ।"] }], ["The mean body mass is 40 kg"]);
  assert.deepEqual(r.kept, [3]);
  assert.equal(applyNumberFixes(scenes, [{ order: 3, parts: ["तिनीहरू धेरै बलिया हुन्छन्।"] }], []).fixed.length, 1);
});

test("a fix may not put any other number of the facts in the place of a wrong one (Chitwan, 28 Dec 2026)", () => {
  const story = storyNumberFor(
    ["Nepal's 2026 census counted 429 wild tigers. In 2009 there were only 121.", "King Mahendra approved the plan for Chitwan National Park in 1970."],
    "Nepal now has 429 wild tigers",
  )!;
  assert.ok(story.allowed.includes("2009")); // so the check "is it allowed?" could not see the swap
  const en = [{ order: 4, text: "King Mahendra approved a national park in Chitwan in 1970, and hunting ended.", parts: [] }];
  const swapped = "King Mahendra approved a national park in Chitwan in 2009, and hunting ended.";
  const plain = "King Mahendra approved a national park in Chitwan, and hunting ended.";
  assert.deepEqual(applyNumberFixes(en, [{ order: 4, parts: [swapped] }], story.allowed, story).kept, [4]);
  const used = applyNumberFixes(en, [{ order: 4, parts: [swapped], plain: [plain] }], story.allowed, story);
  assert.deepEqual([used.fixed, used.scenes[0]!.text], [[4], plain]);
  // The same in Nepali words, and without a story number (full videos, shorts about a person).
  const ne = [{ order: 4, text: "राजा महेन्द्रले सन् उन्नाइस सय सत्तरीमा चितवन निकुञ्ज स्वीकृत गरे।", parts: [] }];
  assert.deepEqual(applyNumberFixes(ne, [{ order: 4, parts: ["राजा महेन्द्रले सन् दुई हजार नौमा चितवन निकुञ्ज स्वीकृत गरे।"] }], ["In 2009 there were 121 tigers."]).kept, [4]);
});

test("a number told a little wrong is still corrected; years, other sizes and other units are not", () => {
  assert.deepEqual(swappedNumbers("He climbed Everest 30 times.", "He climbed Everest 32 times."), []);
  assert.deepEqual(swappedNumbers("Everest is 8,848 metres high.", "Everest is 8,849 metres high."), []);
  assert.deepEqual(swappedNumbers("It opened in 1970.", "It opened in 1973."), ["1973"]);
  assert.deepEqual(swappedNumbers("It lies at 2,860 metres.", "It lies at 527 metres."), ["527"]);
  assert.deepEqual(swappedNumbers("The lake is 8 kilometers long.", "The lake is 8 meters long."), ["8 meters"]);
  assert.deepEqual(swappedNumbers("In 2009 only 121 were left, now 500.", "In 2009 only 121 were left."), []);
});

test("the cases of the last days: the hook gets the story's number, the other lines never do", () => {
  const fix = (order: number, text: string, rewrite: string, plain: string, facts: string[], title: string) => {
    const story = storyNumberFor(facts, title)!;
    return applyNumberFixes([{ order, text, parts: [] }], [{ order, parts: [rewrite], plain: [plain] }], story.allowed, story).scenes[0]!.text;
  };
  const lukla = ["The runway of Lukla airport is 527 metres long.", "Lukla lies at 2,845 metres."];
  const runway = "Lukla's 527 metre runway";
  assert.equal(fix(1, "लुक्लाको धावनमार्ग चार सय साठी मिटर लामो छ।", "लुक्लाको धावनमार्ग पाँच सय सत्ताइस मिटर लामो छ।", "लुक्लाको धावनमार्ग छोटो छ।", lukla, runway), "लुक्लाको धावनमार्ग पाँच सय सत्ताइस मिटर लामो छ।");
  assert.equal(fix(3, "विमानस्थल दुई हजार आठ सय साठी मिटरमा छ।", "विमानस्थल पाँच सय सत्ताइस मिटरमा छ।", "विमानस्थल पहाडको माथि छ।", lukla, runway), "विमानस्थल पहाडको माथि छ।");
  // 55 -> 57 is a small step, but 57 counts the years the calendar is ahead, not days.
  const calendar = ["Nepal's calendar is 57 years ahead."];
  assert.equal(fix(4, "The fast lasts 55 days.", "The fast lasts 57 days.", "The fast lasts for weeks.", calendar, "Nepal's calendar is 57 years ahead"), "The fast lasts for weeks.");
  // Wolf: the rewrite that only drops the number and leaves "many kilograms" loses to the plain line.
  const wolf = [{ order: 2, text: "तिनको औसत वजन पचपन्न किलोग्राम हुन्छ।", parts: [] }];
  assert.equal(applyNumberFixes(wolf, [{ order: 2, parts: ["तिनको औसत वजन धेरै किलोग्राम हुन्छ।"], plain: ["तिनीहरू बलिया हुन्छन्।"] }], []).scenes[0]!.text, "तिनीहरू बलिया हुन्छन्।");
});
