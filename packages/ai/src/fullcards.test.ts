import { test } from "node:test";
import assert from "node:assert/strict";
import { capNamedRepeats, chapterPlanOn, compareValue, fullCardsOn, headlinesFromSources, newsPublisherOf } from "@dualflow/shared";
import { factNumbers, fullCardsFor, trustedNewsCards, type Script } from "./script";
import { numberFixPrompt } from "./numberfix";

type Card = Script["newsCards"][number];
const card = (c: Partial<Card>): Card => ({ order: 1, kind: "timeline", title: "", by: "", person: "", date: "", from: "", to: "", countries: [], points: [], ...c });
const research = {
  summary: "Kami Rita Sherpa has climbed Everest 32 times.",
  facts: [
    { claim: "In May 2026 Kami Rita Sherpa reached the summit of Everest for the 32nd time.", sourceUrl: "x" },
    { claim: "Pasang Dawa Sherpa has 30 summits; Lhakpa Sherpa holds the women's record with 10.", sourceUrl: "y" },
  ],
};

test("switches: full cards and chapter plan are on unless set to off", () => {
  assert.equal(fullCardsOn({}), true);
  assert.equal(fullCardsOn({ FULL_CARDS: "off" }), false);
  assert.equal(chapterPlanOn({ CHAPTER_PLAN: "OFF" }), false);
  assert.equal(chapterPlanOn({}), true);
});

test("full cards only for full videos that are not politics", () => {
  const prev = process.env.FULL_CARDS;
  delete process.env.FULL_CARDS;
  assert.equal(fullCardsFor({ format: "LONG", politics: false }), true);
  assert.equal(fullCardsFor({ format: "SHORT", politics: false }), false);
  assert.equal(fullCardsFor({ format: "LONG", politics: true }), false);
  process.env.FULL_CARDS = "off";
  assert.equal(fullCardsFor({ format: "LONG", politics: false }), false);
  if (prev === undefined) delete process.env.FULL_CARDS;
  else process.env.FULL_CARDS = prev;
});

test("headlines come only from real news pages the search found", () => {
  const found = headlinesFromSources([
    { url: "https://en.wikipedia.org/wiki/Kami_Rita", title: "Kami Rita - Wikipedia" },
    { url: "https://kathmandupost.com/national/2026/05/27/kami-rita", title: "Kami Rita Sherpa scales Everest for record 32nd time - The Kathmandu Post" },
    { url: "https://www.bbc.com/news/world-asia-1", title: "Everest: Sherpa climbs mountain for record 32nd time | BBC News" },
    { url: "https://kathmandupost.com/x", title: "Short" },
    { url: "https://example-blog.com/a", title: "My trip to Everest base camp was the best ever" },
  ]);
  assert.deepEqual(found, [
    { title: "Kami Rita Sherpa scales Everest for record 32nd time", publisher: "The Kathmandu Post" },
    { title: "Everest: Sherpa climbs mountain for record 32nd time", publisher: "BBC" },
  ]);
  assert.equal(newsPublisherOf("https://english.onlinekhabar.com/a"), "Onlinekhabar");
  assert.equal(newsPublisherOf("not a url"), "");
});

test("compare card: every bar must be a number from the facts", () => {
  assert.equal(compareValue("8,849 m"), 8849);
  assert.equal(compareValue("३२"), 32);
  assert.equal(compareValue("many"), null);
  assert.ok(factNumbers(research).has("32"));
  const good = card({ kind: "compare", points: [{ when: "32", label: "Kami Rita" }, { when: "30", label: "Pasang Dawa" }, { when: "45", label: "Made up" }] });
  const out = trustedNewsCards([good], research, [], 8, true);
  assert.equal(out.length, 1);
  assert.deepEqual(out[0]!.points.map((p) => p.when), ["32", "30"]);
  const bad = card({ kind: "compare", points: [{ when: "40", label: "Kami Rita" }, { when: "30", label: "Pasang Dawa" }] });
  assert.equal(trustedNewsCards([bad], research, [], 8, true).length, 0);
});

test("full videos drop a headline the AI did not copy exactly; politics keeps the topic headline", () => {
  const heads = [{ title: "Kami Rita Sherpa scales Everest for record 32nd time", publisher: "The Kathmandu Post" }];
  const invented = card({ kind: "headline", title: "Sherpa makes history again" });
  assert.equal(trustedNewsCards([invented], research, heads, 8, true).length, 0);
  assert.equal(trustedNewsCards([invented], research, heads, 8, false)[0]?.title, heads[0]!.title);
  const copied = card({ kind: "headline", title: "kami rita sherpa scales everest for record 32nd time" });
  assert.equal(trustedNewsCards([copied], research, heads, 8, true)[0]?.by, "The Kathmandu Post");
});

test("a named place is the exact shot of at most 2 scenes", () => {
  const plan = [{ named: "Mount Everest" }, { named: "" }, { named: "mount everest" }, { named: "Mount Everest" }, { named: "Lukla" }, { named: "Mount Everest" }];
  assert.deepEqual(capNamedRepeats(plan).map((p) => p.named), ["Mount Everest", "", "mount everest", "", "Lukla", ""]);
});

test("number fix prompt lists only the wrong lines and keeps the pieces", () => {
  const { prompt } = numberFixPrompt("ne", ["Kami Rita climbed Everest 32 times."], [{ order: 7, parts: ["कामी रिताले तीस पटक", "सगरमाथा चढे।"], numbers: ["30"] }]);
  assert.match(prompt, /Scene 7 \(wrong numbers: 30\)/);
  assert.match(prompt, /piece 2: सगरमाथा चढे।/);
  assert.match(prompt, /NEPALI/);
});
