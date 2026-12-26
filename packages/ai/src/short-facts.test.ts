/** SHORT FACTS: a normal short is planned from free real pages. fetch is faked: no key, no internet. */
import { afterEach, test } from "node:test";
import assert from "node:assert/strict";
import { shortFactsOn } from "@dualflow/shared";
import { researchTopic } from "./research";
import { aboutTopic, countInHeadline, fetchShortPack, namesTopic, newestCount, shortPackNotes, shortSearches, titleFit, usefulText } from "./short-facts";

const realFetch = globalThis.fetch;
const savedEnv = { ...process.env };
afterEach(() => {
  globalThis.fetch = realFetch;
  process.env = { ...savedEnv };
});

const plan = {
  summary: "Nepal has 3,808 glaciers.",
  facts: [
    { claim: "Nepal has 3,808 glaciers", sourceUrl: "W1" },
    { claim: "They feed big rivers", sourceUrl: "https://made-up.example/page" },
  ],
  visualPlan: [{ purpose: "hook", idea: "3,808 glaciers", visualQuery: "glacier nepal", backupQuery: "", altQuery: "", newsPhoto: "", mustShow: "", proves: "", shot: "" }],
  focus: "", broll: [], chapters: [], thumbnailQuery: "glacier", grade: "", subject: "glaciers", heroShot: { query: "", mustShow: "" }, person: "",
};
const RSS = `<?xml version="1.0"?><rss><channel>
<item><title>Glaciers of Nepal melt faster - The Kathmandu Post</title><link>https://news.google.com/a</link><pubDate>Sun, 17 May 2026 06:00:00 GMT</pubDate><source url="https://kathmandupost.com">The Kathmandu Post</source></item>
<item><title>Nepal football team wins - Some Paper</title><link>https://news.google.com/b</link><pubDate>Mon, 18 May 2026 06:00:00 GMT</pubDate><source url="https://x.com">Some Paper</source></item>
</channel></rss>`;

/** `articles`: title -> text. Every Wikipedia search answers with all the titles. */
function fakeWeb(articles: Record<string, string>) {
  const prompts: string[] = [];
  const urls: string[] = [];
  globalThis.fetch = (async (input: string, init?: RequestInit) => {
    const url = String(input);
    urls.push(url);
    if (url.includes("wikipedia.org")) {
      const q = new URL(url).searchParams;
      if (q.get("list") === "search") return new Response(JSON.stringify({ query: { search: Object.keys(articles).map((title) => ({ title })) } }));
      const title = q.get("titles")!;
      return new Response(JSON.stringify({ query: { pages: { "1": { title, extract: articles[title] } } } }));
    }
    if (url.includes("news.google.com")) return new Response(RSS);
    prompts.push(String(init?.body ?? ""));
    const text = prompts.length === 1 ? "27,000 glaciers (from memory)" : JSON.stringify(plan);
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }));
  }) as typeof fetch;
  return { prompts, urls };
}
function useGemini() {
  process.env.AI_PROVIDER = "gemini";
  process.env.GEMINI_API_KEY = "test-key";
  for (const k of ["ANTHROPIC_API_KEY", "AI_MODE", "SHORT_FACTS", "RETENTION_RULES", "CONTENT_RULES"]) delete process.env[k];
}
const ARTICLES = { "Football in Nepal": "Football is popular.", "Glaciers of Nepal": "Nepal has 3,808 glaciers according to ICIMOD." };

test("switch: on by default, off with SHORT_FACTS or RETENTION_RULES", () => {
  assert.equal(shortFactsOn({}), true);
  assert.equal(shortFactsOn({ SHORT_FACTS: "off" }), false);
  assert.equal(shortFactsOn({ RETENTION_RULES: "off" }), false);
});

test("searches: no numbers or comparison words, then only the subject + Nepal", () => {
  assert.deepEqual(shortSearches("Nepal Has 27,000 Glaciers"), ["Nepal Glaciers", "glacier Nepal"]);
  const birds = shortSearches("Nepal has 800+ butterfly species, more than all of Europe");
  assert.ok(birds.every((q) => !/\d|more|than/.test(q)), birds.join(" | "));
  assert.equal(birds.at(-1), "butterfly Nepal");
  assert.deepEqual(shortSearches("How Nepal's Rhinos Came Back From 100 to 752").at(-1), "rhino Nepal");
});

test("a page must name the subject (plural or not)", () => {
  assert.equal(namesTopic("List of butterflies of Nepal", "800 butterfly species in Nepal"), true);
  assert.equal(namesTopic("Football in Nepal", "800 butterfly species in Nepal"), false);
  // Only general words in the title: two of them are needed.
  assert.equal(namesTopic("The tallest peaks on Earth", "Eight of the World's Ten Tallest Peaks"), true);
  assert.equal(namesTopic("World Cup 2026", "Eight of the World's Ten Tallest Peaks"), false);
});

test("a long article keeps its start and the later sentences with a number about the subject", () => {
  const filler = "This sentence is only here to make the article long enough for a cut. ".repeat(120);
  const out = usefulText(`Glaciers are ice. ${filler}ICIMOD counted 3,808 glaciers in the country. A hotel there has 120 rooms and a pool. ${filler}`, "Nepal's glaciers");
  assert.ok(out.length <= 6100);
  assert.match(out, /^Glaciers are ice/);
  assert.match(out, /3,808 glaciers/);
  assert.doesNotMatch(out, /120 rooms/);
});

test("a normal short: 2 AI requests as before, the plan sees the real pages, made-up links are removed", async () => {
  useGemini();
  const { prompts } = fakeWeb(ARTICLES);
  const r = await researchTopic({ title: "Nepal Has 27,000 Glaciers", format: "SHORT" });
  assert.equal(prompts.length, 2);
  assert.match(prompts[1]!, /REAL PAGES/);
  assert.match(prompts[1]!, /3,808 glaciers according to ICIMOD/);
  assert.doesNotMatch(prompts[1]!, /Football in Nepal|football team/);
  assert.deepEqual(r.research.facts.map((f) => f.sourceUrl), ["https://en.wikipedia.org/wiki/Glaciers_of_Nepal", ""]);
  assert.deepEqual(r.sources.map((s) => s.title), ["Glaciers of Nepal - Wikipedia"]);
  assert.deepEqual(r.shortPack?.pages.map((p) => p.ref), ["W1", "N1"]);
});

test("no page names the subject, or the switch is off: the research is as before", async () => {
  useGemini();
  let web = fakeWeb({ "Football in Nepal": "Football is popular." });
  let r = await researchTopic({ title: "Nepal Has 27,000 Glaciers", format: "SHORT" });
  assert.ok(!r.shortPack);
  assert.doesNotMatch(web.prompts[1]!, /REAL PAGES/);
  process.env.SHORT_FACTS = "off";
  web = fakeWeb(ARTICLES);
  r = await researchTopic({ title: "Nepal Has 27,000 Glaciers", format: "SHORT" });
  assert.ok(!r.shortPack);
  assert.ok(!web.urls.some((u) => u.includes("wikipedia.org")));
});

test("a known person keeps the person pack only", async () => {
  useGemini();
  const web = fakeWeb(ARTICLES);
  const r = await researchTopic({ title: "32 times on Everest", notes: "The video is about: Kami Rita.", format: "SHORT" });
  assert.ok(!r.shortPack);
  assert.doesNotMatch(web.prompts[1]!, /REAL PAGES/);
});

test("night of 2026-12-23: the search is about the tiger, not about shelters or the royal family", () => {
  const tigers = "Why Nepal shelters over two hundred royal Bengal tigers";
  assert.equal(shortSearches(tigers).at(-1), "bengal tiger Nepal");
  assert.equal(namesTopic("ShelterBox delivers emergency aid to families displaced by Nepal floods", tigers), false);
  assert.equal(namesTopic("Himani Shah is a former crown princess of the royal family", tigers), false);
  assert.equal(namesTopic("Nepal counts its tigers again", tigers), true);
});

test("the page about the subject comes first, not another stupa or the general word", () => {
  const topic = "Why Kathmandu's Swayambhunath Stupa stares at everyone";
  const order = ["Boudha Stupa", "Stupa", "Kathmandu", "Swayambhunath"].sort((a, b) => titleFit(b, topic) - titleFit(a, topic));
  assert.deepEqual(order, ["Swayambhunath", "Stupa", "Boudha Stupa", "Kathmandu"]);
});

test("busy at the plan: the next try uses the same notes and does not ask for them again", async () => {
  useGemini();
  const web = fakeWeb(ARTICLES);
  const working = globalThis.fetch;
  let aiCalls = 0;
  let busy = true;
  globalThis.fetch = (async (url: string, init?: RequestInit) => {
    if (!String(url).includes("generativelanguage")) return working(url, init);
    aiCalls++;
    return busy && String(init?.body).includes("responseJsonSchema") ? new Response("busy", { status: 503 }) : working(url, init);
  }) as typeof fetch;
  const input = { title: "Nepal has 27,000 glaciers melting", format: "SHORT" as const, languages: ["en" as const] };
  await assert.rejects(researchTopic(input), /busy/);
  busy = false;
  const before = aiCalls;
  const { costs } = await researchTopic(input);
  assert.equal(aiCalls - before, 1); // only the plan
  assert.equal(costs.length, 2); // both requests are still on the costs page
  assert.equal(web.prompts.length, 2);
});

test("night of 2026-12-24: a page that only mentions the subject far down is not used", () => {
  const far = "Wolves live in packs across the north. ".repeat(60);
  const elephants = "Why Nepal packs over five hundred wild elephant residents in its southern plains";
  assert.equal(aboutTopic({ title: "Wolf", text: `${far} In Nepal, wolves avoid elephants.` }, elephants), false);
  assert.equal(aboutTopic({ title: "Indian elephant", text: `${far} It lives in Nepal.` }, elephants), true);
  assert.equal(aboutTopic({ title: "African bush elephant", text: "It lives in Africa." }, elephants), false); // no word about Nepal
  const clocks = "Why Nepal's clocks run 15 minutes ahead of India";
  assert.equal(aboutTopic({ title: "Nepal Standard Time", text: "It is one of only three time zones with a 45-minute offset." }, clocks), true);
  assert.equal(aboutTopic({ title: "Future of rail transport in India", text: `Trains are getting faster. ${far} Nepal is 15 minutes away.` }, clocks), false);
});

test("the count in real census headlines", () => {
  const tigers = "Why Nepal shelters over two hundred royal Bengal tigers";
  for (const h of [
    "Tiger Census-2026: Tiger population reaches 429 in Nepal",
    "Nepal's tiger population climbs to 429, nearly quadrupling since 2010",
    "From 121 in 2009 to 429 in 2026, Nepal witnesses significant increase in tiger population",
    "WWF Nepal says success goes beyond population totals as survey finds 429 tigers",
  ]) assert.equal(countInHeadline(h, tigers), "429", h);
  for (const h of [
    "Nepal starts tiger census with 1,100 camera traps",
    "Number of people killed by tigers in Nepal reaches 38",
    "Chitwan National Park tiger population reaches 145 in Nepal",
    "Nepal's tiger population up 21 percent",
    "Nepal's rhino population reaches 752",
  ]) assert.equal(countInHeadline(h, tigers), "", h);
});

test("the newest count is shown to the AI as the number to use", () => {
  const n = (ref: string, date: string, title: string) => ({ ref, url: ref, title, text: `${date}: ${title}` });
  const pack = { pages: [n("N1", "2022-07-29", "Nepal's tiger population reaches 355"), n("N2", "2026-07-29", "Nepal's tiger population reaches 429")] };
  assert.equal(newestCount(pack, "Nepal's tigers")?.number, "429");
  assert.match(shortPackNotes(pack, "Nepal's tigers"), /NEWEST COUNT: 429/);
});

test("night of 2026-12-25: the tahr is read on its own page, not on the snow leopard's", async () => {
  const title = "Why Nepal's Himalayan tahr can leap across vertical cliffs";
  const pages: Record<string, string> = {
    "Snow leopard": "The snow leopard of the Himalayas and Nepal lives at 3,000–4,500 m featuring cliffs and ridges. It hunts tahr.",
    Tahr: "Tahrs are large Asian ungulates. The Himalayan tahr lives in Nepal.",
    "Himalayan tahr": "The Himalayan tahr is native to the Himalayas in Nepal, India and Tibet.",
  };
  const searches: string[] = [];
  globalThis.fetch = (async (input: string) => {
    const url = String(input);
    if (!url.includes("wikipedia.org")) return new Response(RSS);
    const q = new URL(url).searchParams;
    if (q.get("list") === "search") {
      searches.push(q.get("srsearch")!);
      const found = q.get("srsearch") === "tahr" ? ["Tahr", "Himalayan tahr"] : ["Snow leopard"];
      return new Response(JSON.stringify({ query: { search: found.map((t) => ({ title: t })) } }));
    }
    const t = q.get("titles")!;
    return new Response(JSON.stringify({ query: { pages: { "1": { title: t, extract: pages[t] } } } }));
  }) as typeof fetch;
  const pack = await fetchShortPack(title);
  assert.equal(searches.at(-1), "tahr");
  assert.deepEqual(pack!.pages.filter((p) => p.ref.startsWith("W")).map((p) => p.title), ["Himalayan tahr - Wikipedia"]);
  assert.ok(titleFit("Himalayan fossil hoax", "Why sea fossils lie 4,000 meters high in Nepal") < 0.5);
});
