/**
 * NO REPEATED TOPICS + PERSON FIRST for every idea (2026-12-22). The titles are real ones from our night runs.
 * fetch is faked: no key, no internet.
 */
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { repeatedTopic, topicRepeatDays, topicRepeatOn, usedSubjectsNote } from "./topic-repeat";
import { findTopicPerson, nameCandidates, notesWithPerson, personFromNotes } from "./topic-person";
import { suggestTopic, topicProblem } from "./topic";
import { SPARE_TOPICS, spareTopic } from "./spare-topics";

const realFetch = globalThis.fetch;
const savedEnv = { ...process.env };
afterEach(() => {
  globalThis.fetch = realFetch;
  process.env = { ...savedEnv };
});
function useGemini() {
  process.env.AI_PROVIDER = "gemini";
  process.env.GEMINI_API_KEY = "test-key";
  delete process.env.AI_MODE;
  delete process.env.TOPIC_REPEAT;
  delete process.env.TOPIC_REPEAT_DAYS;
}
const gemini = (body: unknown) => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(body) }] } }] }));

const now = new Date("2026-12-21T20:52:00Z");
const ago = (days: number) => new Date(now.getTime() - days * 24 * 60 * 60_000);
const old = (title: string, days: number) => [{ title, createdAt: ago(days) }];

test("the same subject in new words is a repeat (real night titles)", () => {
  const usa = "Why Nepal hosts more butterfly species than the entire continental United States";
  assert.equal(repeatedTopic(usa, old("Why Nepal packs over seven hundred butterfly species in a tiny area", 1), { now })?.subject, "butterflies");
  assert.ok(repeatedTopic("Why Nepal's national flower blooms in thirty colors", old("Why Nepal packs more rhododendron species than the entire United States", 9), { now }));
  assert.ok(repeatedTopic("Why Nepal's Tilicho Lake sits higher than Europe's highest peak", old("Why Nepal's highest lake sits above Europe's tallest peak", 9), { now }));
  // A subject that is not in the list: found by its special word.
  assert.equal(repeatedTopic("Who dug Mustang's caves?", old("The Mystery of Nepal's Ten Thousand Sky Caves", 5), { now })?.subject, "cave");
});

test("different subjects are not a repeat, even with the same general words", () => {
  assert.equal(repeatedTopic("Why Nepal's national flag breaks a world rule", old("Why Nepal's national flower blooms in thirty colors", 3), { now }), null);
  assert.equal(repeatedTopic("Why Nepal is the steepest country on Earth", old("Why Nepal packs eight of the world's ten highest mountains", 3), { now }), null);
  assert.equal(repeatedTopic("Why Sherpas climb Everest over twenty times", old("How Kami Rita Sherpa conquered Everest thirty times", 3), { now }), null);
});

test("a subject is free again after 45 days; 'N species' videos wait one week", () => {
  const title = "Over 800 butterfly species live in Nepal";
  assert.ok(repeatedTopic(title, old("Why Nepal has more butterfly species than Europe", 44), { now }));
  assert.equal(repeatedTopic(title, old("Why Nepal has more butterfly species than Europe", 46), { now }), null);
  assert.equal(repeatedTopic("Nepal has 600 fern species", old(title, 3), { now })?.subject, "how many species Nepal has");
  assert.equal(repeatedTopic("Nepal has 600 fern species", old(title, 8), { now }), null);
});

test("settings: on by default, empty workflow variables keep the defaults", () => {
  assert.equal(topicRepeatOn({ TOPIC_REPEAT: "" }), true);
  assert.equal(topicRepeatOn({ TOPIC_REPEAT: "off" }), false);
  assert.equal(topicRepeatDays({ TOPIC_REPEAT_DAYS: "" }), 45);
  assert.equal(topicRepeatDays({ TOPIC_REPEAT_DAYS: "30" }), 30);
  assert.equal(usedSubjectsNote([], { now }), "");
});

const butterfly = { title: "Why Nepal hosts more butterfly species than the United States", notes: "n", hook: "700 butterflies live here.", person: "" };
const river = { title: "Nepal's 6,000 rivers could circle Earth", notes: "n", hook: "6,000 rivers in one tiny country.", person: "" };
const recent = [{ title: "Why Nepal has more butterfly species than Europe", createdAt: new Date() }];

function answers(ideas: unknown[]) {
  const prompts: string[] = [];
  globalThis.fetch = (async (_url: string, init?: RequestInit) => {
    prompts.push(String(init?.body ?? ""));
    return gemini(ideas[Math.min(prompts.length, ideas.length) - 1]);
  }) as typeof fetch;
  return prompts;
}

test("topic picker: a repeated subject is rejected (also twice) and a new one is picked", async () => {
  useGemini();
  const prompts = answers([butterfly, butterfly, river]);
  const { idea, costs } = await suggestTopic({ recentTitles: recent.map((t) => t.title), recent });
  assert.equal(idea.title, river.title);
  assert.equal(costs.length, 3);
  assert.match(prompts[0]!, /Subjects already used[^"]*butterflies/);
  assert.match(prompts[1]!, /repeats the subject/);
});

test("topic picker: stops after 3 asks, and TOPIC_REPEAT=off never asks again", async () => {
  useGemini();
  answers([butterfly]);
  const tired = await suggestTopic({ recentTitles: [], recent });
  assert.equal(tired.costs.length, 3);
  process.env.TOPIC_REPEAT = "off";
  answers([butterfly]);
  assert.equal((await suggestTopic({ recentTitles: [], recent })).costs.length, 1);
});

/** Wikipedia knows each name with a Wikidata id; ids in `humans` are people. */
function fakeWiki(pages: Record<string, string>, humans: string[]) {
  const calls: string[] = [];
  globalThis.fetch = (async (url: string) => {
    calls.push(new URL(url).hostname);
    if (url.includes("wikidata.org")) {
      const entities = Object.fromEntries(Object.values(pages).map((id) => [id, { claims: { P31: [{ mainsnak: { datavalue: { value: { id: humans.includes(id) ? "Q5" : "Q1" } } } }] } }]));
      return new Response(JSON.stringify({ entities }));
    }
    if (url.includes("wikipedia.org")) return new Response(JSON.stringify({ query: { pages: Object.fromEntries(Object.entries(pages).map(([title, id], i) => [i, { title, pageprops: { wikibase_item: id } }])) } }));
    return gemini({ person: "Kami Rita" });
  }) as typeof fetch;
  return calls;
}
const no = async () => false;
const yes = async () => true;

test("person check: an English title costs no AI request", async () => {
  useGemini();
  assert.ok(nameCandidates("How Kami Rita Sherpa conquered Everest").includes("Kami Rita Sherpa"));
  const calls = fakeWiki({ "Kami Rita": "Q100", "Mount Everest": "Q200" }, ["Q100"]);
  const found = await findTopicPerson({ title: "Kami Rita Sherpa climbs Mount Everest" }, yes);
  assert.deepEqual(found, { person: "Kami Rita", costs: [] });
  assert.ok(calls.every((h) => !h.includes("googleapis")));
  // Two people, or none, is not a video about one person.
  fakeWiki({ "Tenzing Norgay": "Q1a", "Edmund Hillary": "Q2a" }, ["Q1a", "Q2a"]);
  assert.equal((await findTopicPerson({ title: "Tenzing Norgay and Edmund Hillary" }, yes)).person, "");
});

test("person check: a Nepali title asks the AI once, only when a request is left", async () => {
  useGemini();
  fakeWiki({}, []);
  const asked = await findTopicPerson({ title: "कामी रिता शेर्पाको कथा" }, yes);
  assert.equal(asked.person, "Kami Rita");
  assert.equal(asked.costs.length, 1);
  assert.equal((await findTopicPerson({ title: "कामी रिता शेर्पाको कथा" }, no)).person, "");
});

test("person check: the saved name is used again, and a site that fails never stops the video", async () => {
  useGemini();
  const notes = notesWithPerson("My idea", "Kami Rita");
  assert.equal(personFromNotes(notes), "Kami Rita");
  assert.equal(notesWithPerson(notes, "Kami Rita"), notes);
  globalThis.fetch = (async () => { throw new Error("offline"); }) as typeof fetch;
  assert.equal((await findTopicPerson({ title: "x", notes }, no)).person, "Kami Rita");
  assert.equal((await findTopicPerson({ title: "Kami Rita Sherpa" }, no)).person, "");
});

test("verbs and general words are not a subject (night of 2026-12-23)", () => {
  const recent = [{ title: "Why Nepal shelters over 300 wild snow leopards", createdAt: new Date() }];
  assert.equal(repeatedTopic("Why Nepal shelters over two hundred royal Bengal tigers", recent), null);
  assert.equal(repeatedTopic("Why wild elephants return to Nepal", recent), null);
  assert.equal(repeatedTopic("Nepal's snow leopards hunt at night", recent)?.subject, "snow leopards");
});

test("night of 22 Dec: two known subjects with one shared verb are not a repeat; the thing after 'than' is not the subject", () => {
  const old = (title: string) => [{ title, createdAt: new Date() }];
  assert.equal(repeatedTopic("Tigers roam Nepal's plains", old("Snow leopards roam Nepal's peaks")), null); // two known subjects
  assert.equal(repeatedTopic("Nepal's elephant polo cup", old("Why clouds weigh more than a million elephants")), null);
  assert.ok(repeatedTopic("Nepal's 355 tigers", old("Why Nepal shelters over two hundred royal Bengal tigers")));
});

// The real titles of December, newest first, as the night of 23 December saw them.
const decemberTitles = () => [
  { title: "Why Nepal shelters over 300 wild snow leopards", createdAt: ago(14) },
  { title: "How Nepal tripled its wild tiger population", createdAt: ago(16) },
];

test("tigers (night of 23 Dec): the real old video is named, not the snow leopard one", () => {
  const recent = decemberTitles();
  const tripled = "How Nepal tripled its wild tiger population";
  for (const title of ["Why Nepal shelters over two hundred royal Bengal tigers", "Why Nepal packs over two hundred wild tiger species into lowland jungles"]) {
    assert.deepEqual(repeatedTopic(title, recent, { now }), { subject: "tigers", title: tripled });
  }
  // "shelter" and "wild" alone are still no repeat.
  assert.equal(repeatedTopic("Why Nepal shelters over seven thousand wild Asian elephants", recent, { now }), null);
  // The title hides the subject, the hook names it.
  assert.equal(repeatedTopic("Nepal's striped comeback", recent, { now, hook: "355 wild tigers live here." })?.subject, "tigers");
  // The title's own subject wins over an animal that the hook only mentions.
  assert.equal(repeatedTopic("Nepal's elephants never forget", recent, { now, hook: "Even tigers step aside." }), null);
});

test("filler words are not a subject (real pairs of titles from December)", () => {
  for (const [title, before] of [
    ["Why glass is actually a slow-moving liquid", "Why sharks are actually older than trees"],
    ["Why the Gurkha Khukuri never sheathes without drawing blood", "Why Sherpas never get altitude sickness like normal climbers"],
    ["How Sanu Sherpa climbed Earth's fourteen giants twice", "Why banana plants are actually giant herbs, not trees"],
  ] as const) assert.equal(repeatedTopic(title, old(before, 3), { now }), null, title);
});

test("topic picker: 3 repeats in a row are never made, a spare topic is", async () => {
  useGemini();
  const tigers = { title: "Why Nepal shelters over two hundred royal Bengal tigers", notes: "n", hook: "355 wild tigers live here.", person: "" };
  const recent = [{ title: "How Nepal tripled its wild tiger population", createdAt: new Date() }];
  const prompts = answers([tigers]);
  const { idea, costs } = await suggestTopic({ recentTitles: recent.map((t) => t.title), recent });
  assert.equal(idea.title, SPARE_TOPICS[0]!.title);
  assert.equal(costs.length, 3); // the spare topic costs no request
  assert.match(prompts[0]!, /Subjects already used[^"]*tigers/);

  // Gemini fails after a repeated idea: the repeat is not kept either.
  let calls = 0;
  globalThis.fetch = (async () => (++calls === 1 ? gemini(tigers) : new Response("{}", { status: 400 }))) as typeof fetch;
  assert.equal((await suggestTopic({ recentTitles: [], recent })).idea.title, SPARE_TOPICS[0]!.title);
});

test("spare topics: each is a new subject that follows our own topic rules, and is used once", () => {
  const made: { title: string; createdAt: Date }[] = [];
  for (const topic of SPARE_TOPICS) {
    assert.equal(topicProblem(topic), "", topic.title);
    assert.equal(spareTopic(made, { now })?.title, topic.title);
    made.unshift({ title: topic.title, createdAt: ago(1) });
  }
  assert.equal(spareTopic(made, { now }), null);
});

test("a number no page confirms: asked again with the real number, a second one = a spare topic (2 requests)", async () => {
  useGemini();
  const wrong = { title: "Why Nepal packs over five hundred wild elephants", notes: "", hook: "500 wild elephants live in Nepal.", person: "" };
  const right = { title: "Why Nepal keeps 230 wild elephants", notes: "", hook: "230 wild elephants live in Nepal.", person: "" };
  const numberProblem = async (i: { title: string }) => (/five hundred/.test(i.title) ? 'says 500, which no real page confirms. The pages say: "230 individuals"' : "");
  const prompts = answers([wrong, right]);
  const good = await suggestTopic({ recentTitles: [], numberProblem });
  assert.equal(good.idea.title, right.title);
  assert.match(prompts[1]!, /230 individuals/);
  assert.match(prompts[1]!, /same subject with a number the real pages give/);

  answers([wrong]);
  const spare = await suggestTopic({ recentTitles: [], numberProblem });
  assert.equal(spare.idea.title, SPARE_TOPICS[0]!.title);
  assert.equal(spare.costs.length, 2);
});

test("a subject nobody photographed: asked again, and the spare topic must also have pictures", async () => {
  useGemini();
  const bad = { title: "Why Nepal's cave beetle lives 3,000 meters down", notes: "", hook: "3,000 meters down, one beetle.", person: "", subject: "cave beetle" };
  const good = { title: "Why Nepal keeps 230 wild elephants", notes: "", hook: "230 wild elephants live in Nepal.", person: "", subject: "elephant" };
  const pictureProblem = async (i: { subject?: string }) => (["cave beetle", SPARE_TOPICS[0]!.subject].includes(i.subject) ? "has only 0 picture(s)" : "");
  const prompts = answers([bad, good]);
  assert.equal((await suggestTopic({ recentTitles: [], pictureProblem })).idea.title, good.title);
  assert.match(prompts[1]!, /has only 0 picture/);
  answers([bad]);
  assert.equal((await suggestTopic({ recentTitles: [], pictureProblem })).idea.title, SPARE_TOPICS[1]!.title);
});
