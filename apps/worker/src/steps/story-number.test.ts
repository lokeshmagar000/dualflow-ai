import { test } from "node:test";
import assert from "node:assert/strict";
import { agreeNumbers, checkShortFacts, fixScriptNumbers } from "./numbers";
import { keepStoryNumber, numberPhrase, saysStoryNumber, storyNumberFor, storyNumberRule } from "./story-number";
import { numbersOf } from "../topic-numbers";

/* The two stories of the night 2026-12-24/25, with the facts that were saved for them. */
const TAHR = "Why Nepal's Himalayan tahr can leap across vertical cliffs";
const tahrFacts = [
  "Their hooves feature a hard keratin outer rim and a soft, rubbery inner pad that creates high friction against smooth rock faces.",
  "It inhabits alpine and subalpine zones at elevations of 3,000–4,500 m (9,800–14,800 ft) featuring cliffs and ridges, but also lives at lower elevations in the northern part of its range.",
  "In the beginning of the 1990s, the Indian snow leopard population was estimated at 200–600 individuals living across about 25 protected areas.",
];
const FOSSILS = "Why sea fossils lie 4,000 meters high in Nepal";
const fossilFacts = [
  "The ancient Tethys Ocean separated the Indian and Eurasian landmasses before they collided.",
  "The initial collision between India and Eurasia occurred around 50 million years ago.",
  "They had examined 20 locations around Nepal, where Gupta had claimed new species (rocks ranging from around 420 to 299 million years old).",
];

type Any = Parameters<typeof keepStoryNumber>[0];
const make = (o: Partial<Any>): Any => ({ scenes: [], cards: [], title: "", titleOptions: [], hookOptions: [], thumbnailHeadline: "", hookLines: [], description: "", topicChip: "", popText: "", payoffText: "", ...o }) as Any;
/** Every number above 12 a viewer hears or reads. */
const said = (s: Any) => [...new Set(numbersOf([s.title, s.thumbnailHeadline, s.description, ...s.hookLines, ...s.scenes.map((x) => x.text), ...s.cards.map((c) => c.big)].join("\n")))];

test("one number per story: the high end of a range, the first real number, the topic's own number, before and after", () => {
  const tahr = storyNumberFor(tahrFacts, TAHR)!;
  assert.equal(tahr.lead, "4500");
  assert.deepEqual(tahr.allowed, ["4500"]);
  assert.equal(storyNumberFor(fossilFacts, FOSSILS)!.lead, "50000000");
  assert.deepEqual(storyNumberFor(["Bulls weigh 4,000 kg", "Nepal has 230 wild elephants"], "Nepal's 230 wild elephants")!.lead, "230");
  const tigers = storyNumberFor(["Tigers rose from 121 in 2009 to 355 in 2022"], "Tigers of Nepal")!;
  assert.ok(tigers.allowed.includes("121") && tigers.allowed.includes("355"));
  assert.equal(storyNumberFor(["Yaks have thick fur"], "Yaks of Nepal"), null);
  assert.match(storyNumberRule(tahr), /4,500[\s\S]*Say no other number above 12/);
});

test("the same number in digits and in words, in both languages", () => {
  const story = storyNumberFor(fossilFacts, FOSSILS)!;
  for (const t of ["50 million years ago", "Fifty million years ago", "पाँच करोड वर्ष पहिले", "५ करोड वर्षअघि"]) assert.ok(saysStoryNumber(t, story), t);
  assert.ok(!saysStoryNumber("पच्चीस लाख वर्ष", story));
  assert.equal(numberPhrase("50 million year old sea"), "50 million");
  assert.equal(numberPhrase("नेपालमा ४ हजार मिटर माथि"), "४ हजार");
});

test("night of 2026-12-25, no AI request left: the tahr videos no longer say 3,000 in English and 4,500 in Nepali", () => {
  const story = storyNumberFor(tahrFacts, TAHR)!;
  const en = make({
    title: "3,000 m Nepal Himalayan tahr never fall",
    titleOptions: ["Nepal's Himalayan tahr leap at 4,500 m"],
    thumbnailHeadline: "3,000 M CLIFF MASTERS",
    hookLines: ["3,000 m up", "never fall"],
    description: "Tahr leap at 3,000 m.\nCould you climb this cliff?",
    topicChip: "Himalayan tahr",
    hookOptions: ["At 4,500 meters, tahr leap."],
    cards: [{ order: 1, big: "3,000 m", small: "up", kind: "number" }] as unknown as Any["cards"],
    scenes: [{ order: 1, text: "Three thousand meters up, tahr leap.", parts: [] }, { order: 2, text: "These wild goats race across sheer ridges.", parts: [] }],
  });
  const ne = make({
    title: "४,५०० मिटरको भीरमा नचिप्लिने नेपालको झारल",
    thumbnailHeadline: "४,५०० मिटर भीरमा",
    hookLines: ["४,५०० मिटर"],
    description: "झारल ठाडो भीरमा दौडिन्छ।",
    topicChip: "झारल",
    scenes: [
      { order: 1, text: "चार हजार पाँच सय मिटरमा झारल कहिल्यै लड्दैन।", parts: [] },
      { order: 2, text: "यस्ता जनावर चिप्लिन्छन् जस्तो लाग्छ। तर तीन हजार मिटर माथि पनि यो लड्दैन।", parts: [] },
    ],
  });
  for (const [s, lang] of [[en, "en"], [ne, "ne"]] as const) {
    assert.deepEqual(keepStoryNumber(s, lang, story), []);
    agreeNumbers(s, lang, story);
    assert.deepEqual(said(s), ["4500"], lang);
  }
  assert.equal(en.scenes[0]!.text, "At 4,500 meters, tahr leap.");
  assert.equal(en.title, "Nepal's Himalayan tahr leap at 4,500 m");
  assert.equal(en.description, "Could you climb this cliff?");
  assert.equal(ne.scenes[1]!.text, "यस्ता जनावर चिप्लिन्छन् जस्तो लाग्छ।");
  assert.equal(ne.scenes[0]!.text, "चार हजार पाँच सय मिटरमा झारल कहिल्यै लड्दैन।");
});

test("a line with only a wrong number is reported, never changed into another number", () => {
  const s = make({ title: "Tahr", scenes: [{ order: 2, text: "They live at 3,000 meters.", parts: [] }] });
  assert.deepEqual(keepStoryNumber(s, "en", storyNumberFor(tahrFacts, TAHR)!), [2]);
  assert.equal(s.scenes[0]!.text, "They live at 3,000 meters.");
});

test("the AI fix is told to say the story's number in the hook, and an answer without it is not used", async () => {
  const realFetch = globalThis.fetch;
  const env = { ...process.env };
  Object.assign(process.env, { AI_PROVIDER: "gemini", GEMINI_API_KEY: "test-key" });
  delete process.env.AI_MODE;
  delete process.env.ANTHROPIC_API_KEY;
  let body = "";
  let answer = "पाँच करोड वर्ष पहिले यहाँ समुद्र थियो।";
  globalThis.fetch = (async (_u: unknown, init: { body: string }) => {
    body = init.body;
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({ lines: [{ order: 1, parts: [answer] }] }) }] } }] }));
  }) as unknown as typeof fetch;
  try {
    const story = storyNumberFor(fossilFacts, FOSSILS)!;
    const script = () => make({ title: "नेपालमा समुद्र", scenes: [{ order: 1, text: "धेरै उचाइ माथि नेपालमा समुद्री जीवाशेष भेटिन्छ।", parts: [] }] });
    const a = script();
    await fixScriptNumbers(a, "ne", fossilFacts, a, story);
    assert.match(body, /MUST say the story's number 50000000/);
    assert.doesNotMatch(body, /20 locations/);
    assert.equal(a.scenes[0]!.text, answer);
    answer = "करोडौं वर्ष पहिले यहाँ समुद्र थियो।"; // "tens of millions": not the number
    const b = script();
    await fixScriptNumbers(b, "ne", fossilFacts, b, story);
    assert.match(b.scenes[0]!.text, /धेरै उचाइ/);
  } finally {
    globalThis.fetch = realFetch;
    process.env = env;
  }
});

test("a sentence from a page about another animal is not added as a fact", () => {
  const pages = [
    { ref: "W1", url: "u", title: "Snow leopard - Wikipedia", text: "The snow leopard lives in Nepal. It inhabits alpine zones at elevations of 3,000–4,500 m featuring cliffs and ridges." },
  ];
  const plan = { summary: "Tahr climb cliffs.", facts: [{ claim: "Tahr hooves have a rubbery pad.", sourceUrl: "" }], visualPlan: [] };
  const r = checkShortFacts(plan, { pages }, TAHR);
  assert.deepEqual(r.research.facts.map((f) => f.claim), ["Tahr hooves have a rubbery pad."]);
});
