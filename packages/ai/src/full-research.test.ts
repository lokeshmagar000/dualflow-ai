/**
 * FULL RESEARCH (2026-12-21): the weekly full video stopped on 18 Dec because no AI could search
 * the web. Now a FREE fact pack (Wikipedia + Google News) is used instead; FULL_RESEARCH=strict = stop.
 * PERSON FIRST: a topic about a person with no free photo is dropped before any research.
 * fetch is faked: no key, no internet.
 */
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { fullResearchStrict, personFirstOn } from "@dualflow/shared";
import { researchTopic } from "./research";
import { topicSearchWords } from "./person-facts";
import { suggestTopic, topicNotes } from "./topic";

const realFetch = globalThis.fetch;
const savedEnv = { ...process.env };
afterEach(() => {
  globalThis.fetch = realFetch;
  process.env = { ...savedEnv };
});

const RSS = `<?xml version="1.0"?><rss><channel>
<item><title>Archaeologists map more Mustang sky caves - The Kathmandu Post</title><link>https://news.google.com/a</link><pubDate>Sun, 17 May 2026 06:00:00 GMT</pubDate><source url="https://kathmandupost.com">The Kathmandu Post</source></item>
</channel></rss>`;
const SEARCH = { query: { search: [{ title: "Mustang Caves" }] } };
const ARTICLE = { query: { pages: { "1": { title: "Mustang Caves", extract: "The Mustang Caves are some 10,000 man-made caves in the Mustang District of Nepal." } } } };

const plan = (summary: string) => ({
  summary,
  facts: [{ claim: "About 10,000 caves", sourceUrl: "https://en.wikipedia.org/wiki/Mustang_Caves" }],
  visualPlan: [
    { purpose: "hook", idea: "Hook", visualQuery: "mustang cliff caves", backupQuery: "", altQuery: "", newsPhoto: "", mustShow: "cliff caves", proves: "", shot: "" },
  ],
  focus: "Mustang caves",
  broll: [],
  chapters: [],
  thumbnailQuery: "mustang caves",
  grade: "",
  subject: "Mustang caves",
  heroShot: { query: "", mustShow: "" },
  person: "",
});
const gemini = (body: unknown) => ({ candidates: [{ content: { parts: [{ text: typeof body === "string" ? body : JSON.stringify(body) }] } }] });

/** Gemini answers WITHOUT web pages (the search did not work); Wikipedia + News answer as set. */
function fakeWeb(opts: { article?: boolean } = {}) {
  const calls: string[] = [];
  const replies = ["notes from memory", plan("first plan"), plan("plan with the fact pack")];
  let g = 0;
  globalThis.fetch = (async (url: string) => {
    calls.push(url);
    if (url.includes("wikipedia.org")) {
      if (url.includes("list=search")) return new Response(JSON.stringify(opts.article === false ? { query: { search: [] } } : SEARCH));
      return new Response(JSON.stringify(ARTICLE));
    }
    if (url.includes("news.google.com")) return new Response(RSS);
    return new Response(JSON.stringify(gemini(replies[Math.min(g++, replies.length - 1)])));
  }) as typeof fetch;
  return calls;
}

function useGemini() {
  process.env.AI_PROVIDER = "gemini";
  process.env.GEMINI_API_KEY = "test-key";
  delete process.env.ANTHROPIC_API_KEY;
  delete process.env.AI_MODE;
  delete process.env.FULL_RESEARCH;
  delete process.env.PERSON_RULES;
}

test("switches: fact pack and person-first on by default; strict / off bring the old way back", () => {
  assert.equal(fullResearchStrict({}), false);
  assert.equal(fullResearchStrict({ FULL_RESEARCH: "strict" }), true);
  assert.equal(personFirstOn({}), true);
  assert.equal(personFirstOn({ PERSON_FIRST: "off" }), false);
});

test("topicSearchWords drops the catchy words of a title", () => {
  assert.equal(topicSearchWords("The Mystery of Nepal's Ten Thousand Sky Caves"), "Nepal's Ten Thousand Sky Caves");
  assert.equal(topicSearchWords("Why?"), "Why?");
});

test("full video with no web search: planned again with the free fact pack, its pages are the sources", async () => {
  useGemini();
  const calls = fakeWeb();
  const result = await researchTopic({ title: "The Mystery of Nepal's Ten Thousand Sky Caves", format: "LONG" });
  assert.equal(result.research.summary, "plan with the fact pack");
  assert.equal(result.sources[0]?.url, "https://en.wikipedia.org/wiki/Mustang_Caves");
  assert.ok(result.sources.some((s) => s.url === "https://news.google.com/a"));
  assert.ok(calls.some((u) => u.includes("list=search")));
});

test("FULL_RESEARCH=strict: no web search still stops the full video", async () => {
  useGemini();
  process.env.FULL_RESEARCH = "strict";
  fakeWeb();
  await assert.rejects(researchTopic({ title: "Sky caves", format: "LONG" }), /no web pages/);
});

test("no Wikipedia article for the topic: stops with a clear reason", async () => {
  useGemini();
  fakeWeb({ article: false });
  await assert.rejects(researchTopic({ title: "Sky caves", format: "LONG" }), /Wikipedia has no article/);
});

test("person first: a topic about a person with no photo is dropped and another is picked", async () => {
  useGemini();
  const ideas = [
    { title: "Kami Rita's 32 Everest summits", notes: "record", hook: "32 times on top of the world.", person: "Kami Rita" },
    { title: "886 bird species live in Nepal", notes: "birds", hook: "9% of Earth's birds live here.", person: "" },
  ];
  const prompts: string[] = [];
  let g = 0;
  globalThis.fetch = (async (_url: string, init?: RequestInit) => {
    prompts.push(String(init?.body ?? ""));
    return new Response(JSON.stringify(gemini(ideas[Math.min(g++, ideas.length - 1)])));
  }) as typeof fetch;
  const checked: string[] = [];
  const { idea, costs } = await suggestTopic({
    recentTitles: [],
    hasPersonPhotos: async (p) => {
      checked.push(p);
      return false;
    },
  });
  assert.equal(idea.title, "886 bird species live in Nepal");
  assert.deepEqual(checked, ["Kami Rita"]);
  assert.equal(costs.length, 2);
  assert.match(prompts[1] ?? "", /is about Kami Rita, and no free real photo.*Do NOT pick a topic about one person/);
});

test("person first: a person WITH a photo is kept, and the name goes into the notes", async () => {
  useGemini();
  const idea = { title: "Kami Rita's 32 Everest summits", notes: "record", hook: "32 times on top of the world.", person: "Kami Rita" };
  globalThis.fetch = (async () => new Response(JSON.stringify(gemini(idea)))) as typeof fetch;
  const result = await suggestTopic({ recentTitles: [], hasPersonPhotos: async () => true });
  assert.equal(result.idea.person, "Kami Rita");
  assert.equal(result.costs.length, 1);
  assert.match(topicNotes(result.idea), /The video is about: Kami Rita\./);
});
