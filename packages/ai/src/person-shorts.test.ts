/**
 * PERSON SHORTS (2026-12-16): a short about one person is planned again with a FREE fact pack
 * (Wikipedia + Google News). fetch is faked: no key, no internet.
 */
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { personRulesFor, personShortsOn } from "@dualflow/shared";
import { researchTopic } from "./research";
import { cutText, fetchPersonPack, newestAbout, packHeadlines, personPackNotes, type PersonPack } from "./person-facts";
import { fullCardsFor } from "./script";

const realFetch = globalThis.fetch;
const savedEnv = { ...process.env };
afterEach(() => {
  globalThis.fetch = realFetch;
  process.env = { ...savedEnv };
});

const RSS = `<?xml version="1.0"?><rss><channel>
<item><title>Kami Rita Sherpa sets new world record with 32nd Everest summit - The Kathmandu Post</title><link>https://news.google.com/a</link><pubDate>Sun, 17 May 2026 06:00:00 GMT</pubDate><source url="https://kathmandupost.com">The Kathmandu Post</source></item>
<item><title>Kami Rita climbs Everest for 31st time - Reuters</title><link>https://news.google.com/b</link><pubDate>Tue, 27 May 2025 06:00:00 GMT</pubDate><source url="https://reuters.com">Reuters</source></item>
<item><title>Everest season opens - BBC</title><link>https://news.google.com/c</link><pubDate>Mon, 01 Apr 2026 06:00:00 GMT</pubDate><source url="https://bbc.com">BBC</source></item>
</channel></rss>`;
const WIKI = { query: { pages: { "1": { title: "Kami Rita", extract: "Kami Rita (born 17 January 1970 in Thame) is a Nepali Sherpa guide. He first summited Everest in 1994." } } } };

const plan = (person: string, claim: string) => ({
  summary: "Kami Rita's record",
  facts: [{ claim, sourceUrl: "https://example.com" }],
  visualPlan: [
    { purpose: "hook", idea: "Hook", visualQuery: "everest summit ridge", backupQuery: "", altQuery: "", newsPhoto: person, mustShow: "Everest summit", proves: "", shot: "" },
    { purpose: "loop_back", idea: "Question", visualQuery: "everest", backupQuery: "", altQuery: "", newsPhoto: "", mustShow: "Everest", proves: "", shot: "" },
  ],
  focus: "Kami Rita",
  broll: [],
  chapters: [],
  thumbnailQuery: "everest",
  grade: "",
  subject: "Everest climbing",
  heroShot: { query: "", mustShow: "" },
  person,
});
const gemini = (body: unknown) => ({ candidates: [{ content: { parts: [{ text: typeof body === "string" ? body : JSON.stringify(body) }] } }] });

/** Routes requests by host. Gemini answers come from `geminiReplies`, in order. */
function fakeWeb(geminiReplies: unknown[]) {
  const calls: { url: string; body?: any }[] = [];
  let g = 0;
  globalThis.fetch = (async (url: string, init?: RequestInit) => {
    calls.push({ url, body: init?.body ? JSON.parse(String(init.body)) : undefined });
    if (url.includes("wikipedia.org")) return new Response(JSON.stringify(WIKI));
    if (url.includes("news.google.com")) return new Response(RSS);
    const reply = geminiReplies[Math.min(g++, geminiReplies.length - 1)];
    return new Response(JSON.stringify(gemini(reply)));
  }) as typeof fetch;
  return calls;
}

function useGeminiShort() {
  process.env.AI_PROVIDER = "gemini";
  process.env.GEMINI_API_KEY = "test-key";
  delete process.env.AI_MODE;
  delete process.env.PERSON_SHORTS;
}

test("switch: person shorts on unless PERSON_SHORTS=off; full videos keep PERSON_RULES", () => {
  assert.equal(personShortsOn({}), true);
  assert.equal(personShortsOn({ PERSON_SHORTS: "off" }), false);
  assert.equal(personRulesFor("SHORT", { PERSON_SHORTS: "off" }), false);
  assert.equal(personRulesFor("LONG", { PERSON_SHORTS: "off" }), true);
  assert.equal(personRulesFor("LONG", { PERSON_RULES: "off" }), false);
});

test("cards: a person short gets them, other shorts and PERSON_SHORTS=off do not", () => {
  delete process.env.PERSON_SHORTS;
  assert.equal(fullCardsFor({ format: "SHORT", politics: false, personShort: true }), true);
  assert.equal(fullCardsFor({ format: "SHORT", politics: false }), false);
  assert.equal(fullCardsFor({ format: "SHORT", politics: true, personShort: true }), false);
  process.env.PERSON_SHORTS = "off";
  assert.equal(fullCardsFor({ format: "SHORT", politics: false, personShort: true }), false);
});

test("newest headlines that name the person come first; others are dropped", () => {
  const items = [
    { title: "Kami Rita climbs for 31st time", url: "b", publisher: "Reuters", publishedAt: new Date("2025-05-27") },
    { title: "Everest season opens", url: "c", publisher: "BBC", publishedAt: new Date("2026-04-01") },
    { title: "Kami Rita Sherpa sets record with 32nd summit", url: "a", publisher: "The Kathmandu Post", publishedAt: new Date("2026-05-17") },
    { title: "Kami Rita Sherpa sets record with 32nd summit", url: "d", publisher: "The Kathmandu Post", publishedAt: new Date("2026-05-16") },
  ];
  const out = newestAbout(items, "Kami Rita", 5);
  assert.deepEqual(out.map((i) => i.url), ["a", "b"]);
});

test("cutText keeps whole sentences", () => {
  assert.equal(cutText("One two. Three four. Five six seven eight.", 25), "One two. Three four.");
  assert.equal(cutText("Short.", 100), "Short.");
});

test("fact pack: reads Wikipedia + news, notes put the newest record first", async () => {
  fakeWeb([]);
  const pack = (await fetchPersonPack("Kami Rita")) as PersonPack;
  assert.equal(pack.title, "Kami Rita");
  assert.match(pack.text, /Thame/);
  assert.equal(pack.headlines[0]?.title, "Kami Rita Sherpa sets new world record with 32nd Everest summit");
  assert.equal(pack.headlines[0]?.publisher, "The Kathmandu Post");
  const notes = personPackNotes(pack, new Date("2026-12-16"));
  assert.ok(notes.indexOf("32nd") < notes.indexOf("31st"));
  assert.match(notes, /en\.wikipedia\.org\/wiki\/Kami_Rita/);
  assert.equal(packHeadlines(pack)[0]?.publisher, "The Kathmandu Post");
});

test("fact pack: null when neither site answers (never throws)", async () => {
  globalThis.fetch = (async () => new Response("down", { status: 503 })) as unknown as typeof fetch;
  assert.equal(await fetchPersonPack("Nobody Here"), null);
});

test("a person short is planned again with the fact pack (latest count wins)", async () => {
  useGeminiShort();
  const calls = fakeWeb(["notes from memory: over twenty climbs", plan("Kami Rita", "He climbed Everest over 20 times."), plan("Kami Rita", "On 17 May 2026 he reached the summit for the 32nd time.")]);
  const result = await researchTopic({ title: "Why Sherpas climb Everest over twenty times", format: "SHORT" });
  assert.equal(result.research.facts[0]?.claim, "On 17 May 2026 he reached the summit for the 32nd time.");
  assert.equal(result.research.person, "Kami Rita");
  assert.equal(result.pack?.title, "Kami Rita");
  assert.equal(result.sources[0]?.url, "https://en.wikipedia.org/wiki/Kami_Rita");
  const geminiCalls = calls.filter((c) => c.url.includes("generativelanguage"));
  assert.equal(geminiCalls.length, 3);
  const lastPrompt = JSON.stringify(geminiCalls[2]!.body);
  assert.match(lastPrompt, /VERIFIED FACT PACK/);
  assert.match(lastPrompt, /32nd Everest summit/);
  // The plan rules ask for the person's name only in newsPhoto.
  assert.match(JSON.stringify(geminiCalls[1]!.body), /A SHORT ABOUT ONE REAL PERSON/);
});

test("no free request left: the first plan is kept (pack still returned)", async () => {
  useGeminiShort();
  const calls = fakeWeb(["notes", plan("Kami Rita", "first plan")]);
  const result = await researchTopic({ title: "Kami Rita", format: "SHORT", allowExtraRequest: async () => false });
  assert.equal(result.research.facts[0]?.claim, "first plan");
  assert.equal(result.pack?.title, "Kami Rita");
  assert.equal(calls.filter((c) => c.url.includes("generativelanguage")).length, 2);
});

test("not a person, or PERSON_SHORTS=off: no pack, no extra request", async () => {
  useGeminiShort();
  process.env.SHORT_FACTS = "off"; // a normal short has its own free pages now (short-facts.test.ts); this is about the person pack
  let calls = fakeWeb(["notes", plan("", "rhinos")]);
  await researchTopic({ title: "Rhinos of Chitwan", format: "SHORT" });
  assert.equal(calls.some((c) => c.url.includes("wikipedia.org")), false);
  process.env.PERSON_SHORTS = "off";
  calls = fakeWeb(["notes", plan("Kami Rita", "x")]);
  const result = await researchTopic({ title: "Kami Rita", format: "SHORT" });
  assert.equal(calls.some((c) => c.url.includes("wikipedia.org")), false);
  assert.equal(calls.filter((c) => c.url.includes("generativelanguage")).length, 2);
  assert.equal(result.pack, undefined);
  // The plan prompt no longer has the person-short rules.
  assert.doesNotMatch(JSON.stringify(calls[1]!.body), /A SHORT ABOUT ONE REAL PERSON/);
});

test("same name, other person: a cricket headline is dropped from a climber's pack (night 21-22 Dec)", async () => {
  const items = [
    { title: "Kami Rita Sherpa inspires Canada to two-wicket win over UAE in ICC qualifier", url: "x", publisher: "ESPNcricinfo", publishedAt: new Date("2026-12-20") },
    { title: "Kami Rita Sherpa sets new world record with 32nd Everest summit", url: "a", publisher: "The Kathmandu Post", publishedAt: new Date("2026-05-17") },
  ];
  const { aboutSamePerson } = await import("./person-facts");
  const kept = aboutSamePerson(items, "Kami Rita", "Kami Rita is a Nepali Sherpa guide. He first summited Everest in 1994.");
  assert.deepEqual(kept.map((i) => i.url), ["a"]);
  // No context: nothing is dropped.
  assert.equal(aboutSamePerson(items, "Kami Rita", "").length, 2);
});
