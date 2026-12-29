import { test } from "node:test";
import assert from "node:assert/strict";
import { agreeNumbers, checkShortFacts, fixDescription, fixScriptNumbers } from "./numbers";
import { factsOnly, keepStoryNumber, numberPhrase, saysStoryNumber, storyNumberFor, storyNumberRule } from "./story-number";
import { numbersOf } from "../topic-numbers";

/* The two stories of the night 2026-12-24/25, with the facts that were saved for them. */
const TAHR = "Why Nepal's Himalayan tahr can leap across vertical cliffs";
const tahrFacts = [
  "Their hooves feature a hard keratin outer rim and a soft, rubbery inner pad that creates high friction against smooth rock faces.",
  "It inhabits alpine and subalpine zones at elevations of 3,000–4,500 m (9,800–14,800 ft) featuring cliffs and ridges, but also lives at lower elevations in the northern part of its range.",
  "In the beginning of the 1990s, the Indian snow leopard population was estimated at 200–600 individuals living across about 25 protected areas.",
];
const FOSSILS = "Why sea fossils lie 4,000 meters high in Nepal";
const FOSSILS_AGE = "Nepal's 50 million year old sea";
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
  // The topic asks how tahr can leap, not how high they live: no number is forced into the opening (2026-12-29).
  assert.equal(tahr.lead, "");
  assert.deepEqual(tahr.headline, ["4500"]);
  assert.ok(!tahr.allowed.includes("3000"));
  assert.equal(storyNumberFor(tahrFacts, "Nepal's tahr leap at 4,500 meters")!.lead, "4500");
  assert.equal(storyNumberFor(fossilFacts, FOSSILS)!.lead, ""); // 4,000 is in no fact, and an age is not a height
  assert.deepEqual(storyNumberFor(["Bulls weigh 4,000 kg", "Nepal has 230 wild elephants"], "Nepal's 230 wild elephants")!.lead, "230");
  const tigers = storyNumberFor(["Tigers rose from 121 in 2009 to 355 in 2022"], "Tigers of Nepal")!;
  assert.ok(tigers.allowed.includes("121") && tigers.allowed.includes("355"));
  assert.equal(storyNumberFor(["Yaks have thick fur"], "Yaks of Nepal"), null);
  assert.match(storyNumberRule(storyNumberFor(tahrFacts, "Nepal's tahr leap at 4,500 meters")!), /4,500[\s\S]*say no other number above 12/);
  assert.match(storyNumberRule(tahr), /NO NUMBER OF ITS OWN[\s\S]*NEVER open with how high[\s\S]*only ones allowed there are: 4,500/);
});

test("the same number in digits and in words, in both languages", () => {
  const story = storyNumberFor(fossilFacts, FOSSILS_AGE)!;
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
    const story = storyNumberFor(fossilFacts, FOSSILS_AGE)!;
    const script = () => make({ title: "नेपालमा समुद्र", scenes: [{ order: 1, text: "धेरै उचाइ माथि नेपालमा समुद्री जीवाशेष भेटिन्छ।", parts: [] }] });
    const a = script();
    await fixScriptNumbers(a, "ne", fossilFacts, a, story);
    assert.match(body, /MUST say the story's number 50000000/);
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

/* 2026-12-25, the two gaps after PR #97. */
const line = (order: number, text: string) => ({ order, text, parts: [] });

test("a line that is one wrong sentence never stays: right hook, right question, middle line left out", () => {
  const story = storyNumberFor(tahrFacts, TAHR)!;
  const s = make({
    title: "Nepal's tahr leap at 4,500 m",
    hookOptions: ["3,000 m up, tahr leap.", "Tahr walk on walls."],
    commentQuestion: "Could you climb this?",
    cards: [{ order: 3, big: "4,500 m", small: "", kind: "number" }] as unknown as Any["cards"],
    scenes: [line(1, "At 3,000 meters, tahr leap."), line(2, "Hooves grip."), line(3, "They fall 700 meters."), line(4, "Snow never stops them."), line(5, "Would you go up 3,000 meters?")] as Any["scenes"],
  });
  assert.deepEqual(keepStoryNumber(s, "en", story), []);
  // The topic has no number, so the writer's own right hook comes before the title with a height.
  assert.deepEqual(s.scenes.map((x) => [x.order, x.text]), [[1, "Tahr walk on walls."], [2, "Hooves grip."], [4, "Snow never stops them."], [5, "Could you climb this?"]]);
  assert.equal(s.cards.length, 0);
});

test("a short of 4 lines keeps its length: the wrong line is reported, so the step writes it again", () => {
  const story = storyNumberFor(tahrFacts, TAHR)!;
  const s = make({ scenes: [line(1, "At 4,500 meters, tahr leap."), line(2, "They fall 700 meters."), line(3, "Hooves grip."), line(4, "Would you?")] as Any["scenes"] });
  assert.deepEqual(keepStoryNumber(s, "en", story), [2]);
});

test("small measures: true ones may be said in both languages, invented ones are taken out", () => {
  const story = storyNumberFor([...tahrFacts, "Horns grow up to 11 cm"], TAHR)!;
  const s = make({ title: "4,500 m", scenes: [line(1, "४,५०० मिटरमा झारल।"), line(2, "सिङ एघार सेन्टिमिटर हुन्छ। यो नौ मिटर उफ्रिन्छ।")] as Any["scenes"] });
  assert.deepEqual(keepStoryNumber(s, "ne", story), []);
  assert.equal(s.scenes[1]!.text, "सिङ एघार सेन्टिमिटर हुन्छ।");
  // A story with only a small measure: it is the number of both languages.
  const small = storyNumberFor(["The runway drops 12 percent", "Pilots train for 3 months"], "Lukla's 12 percent steep runway")!;
  assert.equal(small.lead, "12 percent");
  assert.ok(saysStoryNumber("बाह्र प्रतिशत भिरालो", small) && !saysStoryNumber("तीन महिना", small));
  assert.match(storyNumberRule(small), /same one\): 12 percent[\s\S]*3 months/);
});

test("facts without any number: an invented one is still taken out", () => {
  const s = make({ title: "Yaks", scenes: [line(1, "Yaks love snow."), line(2, "Thick fur helps. They weigh 900 kilos.")] as Any["scenes"] });
  assert.deepEqual(keepStoryNumber(s, "en", factsOnly(["Yaks have thick fur"])), []);
  assert.deepEqual(s.scenes.map((x) => x.text), ["Yaks love snow.", "Thick fur helps."]);
});

/* 2026-12-29: correct scripts were spoiled, and videos about something else opened with a height. Facts as in the night logs. */
const KANCH = "Why Kangchenjunga belongs to both Nepal and India";
const kanchFacts = ["Kangchenjunga is the third-highest mountain in the world with its summit lying at 8,586 m.", "The border between Nepal and India runs over its peaks.", "It was first climbed on 25 May 1955."];

test("the night stories: a number is forced only when it is the topic's own", () => {
  const lead = (title: string, ...facts: string[]) => storyNumberFor(facts, title)?.lead;
  assert.equal(lead(KANCH, ...kanchFacts), "");
  assert.equal(lead("Why Nepal's Lukla Airport runway terrifies pilots", "The airport has a 527-metre single asphalt runway."), "");
  assert.equal(lead("Why Nepal's dolphins are among Earth's rarest", "The Dolphin was launched in Nepal on 11 September 2023."), "");
  assert.equal(lead("Why Nepal's Manaslu circuit packs five climate zones in days", "The zones coalesce from about 600 metres to the 8,163 metres summit."), "");
  assert.equal(lead("Why Nepal's calendar lives 57 years in the future", "The Vikrami calendar starts in 57 BCE."), "57");
  assert.equal(lead("Who dug the 10,000 Mustang caves in Nepal?", "Mustang has about 10,000 caves."), "10000");
});

test("a good title and a good hook without a number stay as the writer wrote them", () => {
  const story = storyNumberFor(kanchFacts, KANCH)!;
  const s = make({
    title: "नेपाल र भारत जोडिने कञ्चनजङ्घा",
    titleOptions: ["आठ हजार पाँच सय छयासी मिटर अग्लो कञ्चनजङ्घा"],
    hookOptions: ["आठ हजार पाँच सय छयासी मिटर अग्लो हिमाल!"],
    thumbnailHeadline: "दुई देशको हिमाल",
    hookLines: ["दुई देश", "एउटै हिमाल"],
    description: "सीमा यसको चुचुरोमा छ।",
    scenes: [line(1, "दुई देशले एउटै हिमाल बाँड्छन्।"), line(2, "यो आठ हजार पाँच सय छयासी मिटर अग्लो छ।"), line(3, "सन् उन्नाइस सय पचपन्नमा पहिलो पटक चढियो।")] as Any["scenes"],
  });
  const before = structuredClone(s);
  assert.deepEqual(keepStoryNumber(s, "ne", story), []);
  agreeNumbers(s, "ne", story);
  assert.deepEqual(s, before);
});

test("true lines with the number of another fact are not cut (Lukla, 2026-12-26)", () => {
  const story = storyNumberFor(["The airport has a 527-metre single asphalt runway.", "The airport is situated at an elevation of 2,860 metres.", "Lukla airport sees 200 daily flights."], "Why Nepal's Lukla Airport runway terrifies pilots")!;
  const scenes = [line(1, "Pilots fear this runway."), line(2, "Pilots face a rock wall at the end. It lies at 2,860 meters."), line(3, "There is no room for mistakes. The airport sees 200 daily flights."), line(4, "Would you fly?")] as Any["scenes"];
  const s = make({ title: "Pilots fear Lukla", scenes: structuredClone(scenes) });
  assert.deepEqual(keepStoryNumber(s, "en", story), []);
  assert.deepEqual(s.scenes, scenes);
  // The opening may still only have the one number that both languages share.
  const other = make({ title: "200 flights land at Lukla daily", titleOptions: ["Lukla's 527 metre runway"], scenes: structuredClone(scenes) });
  keepStoryNumber(other, "en", story);
  assert.equal(other.title, "Lukla's 527 metre runway");
});

test("two pages with a slightly different value: both languages get the first one", () => {
  const story = storyNumberFor(["The runway is 527 metres long.", "Lukla lies at 2,860 metres.", "The town is at 2,845 metres.", "The airport opened in 1964 and was renamed in 2008."], "Lukla")!;
  assert.ok(story.allowed.includes("2860") && !story.allowed.includes("2845"));
  assert.ok(story.allowed.includes("1964") && story.allowed.includes("2008"));
});

test("a fact that stands in the rest of the article is true; numbers from different sentences do not confirm it", () => {
  const start = "The Himalayan tahr is a wild goat of Nepal.";
  const full = `${start} It is found at elevations of 2,500 to 5,000 m. Males weigh 73 kg. A herd has 15 animals.`;
  const check = (claim: string, page: object) => checkShortFacts({ summary: "Tahr climb.", facts: [{ claim, sourceUrl: "" }], visualPlan: [] }, { pages: [{ ref: "W1", url: "u", title: "Himalayan tahr - Wikipedia", text: start, ...page }] }, TAHR);
  const height = "The Himalayan tahr lives from 2,500 meters to 5,000 meters.";
  assert.ok(check(height, { full }).research.facts.some((f) => f.claim === height));
  assert.deepEqual(check(height, { full }).avoid, []);
  assert.ok(!check(height, {}).research.facts.some((f) => f.claim === height)); // before 2026-12-29
  const mixed = "Herds of 73 tahr live above 2,500 meters.";
  assert.ok(!check(mixed, { full }).research.facts.some((f) => f.claim === mixed));
});

test("the description of a full video or a person short loses only the sentence with a wrong number", () => {
  const s = { title: "Kami Rita", description: "He climbed Everest 32 times. He earned 900 medals.\nWho is your hero?" };
  fixDescription(s, "en", ["Kami Rita climbed Everest 32 times."]);
  assert.equal(s.description, "He climbed Everest 32 times.\nWho is your hero?");
  const fine = { title: "x", description: "Line one.  Two spaces stay.\n\nLine two." };
  fixDescription(fine, "en", []);
  assert.equal(fine.description, "Line one.  Two spaces stay.\n\nLine two.");
});
