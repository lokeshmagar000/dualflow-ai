/** TITLE RULES + TOPIC FOCUS: the code picks the best title; world topics come at most once a week. fetch is faked. */
import { afterEach, test } from "node:test";
import assert from "node:assert/strict";
import { hasNepalLink, pickTitle, TITLE_MAX, titleLength, titleProblems, titleRulesOn } from "@dualflow/shared";
import type { Research } from "./research";
import { bestTitle, writeScript } from "./script";
import { suggestTopic } from "./topic";
import { hasBigNumberOrRecord, topicFocusOn, worldTopicThisWeek } from "./topic-focus";

const realFetch = globalThis.fetch;
const savedEnv = { ...process.env };
afterEach(() => {
  globalThis.fetch = realFetch;
  process.env = { ...savedEnv };
});

function fakeGemini(answers: unknown[]) {
  Object.assign(process.env, { AI_PROVIDER: "gemini", GEMINI_API_KEY: "test-key", SHORT_FACTS: "off" });
  for (const k of ["ANTHROPIC_API_KEY", "AI_MODE", "RETENTION_RULES", "CONTENT_RULES", "TITLE_RULES", "TOPIC_FOCUS"]) delete process.env[k];
  const prompts: string[] = [];
  globalThis.fetch = (async (_url: string, init?: RequestInit) => {
    prompts.push(JSON.parse(String(init?.body)).contents[0].parts[0].text);
    const a = answers[Math.min(prompts.length, answers.length) - 1];
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: typeof a === "string" ? a : JSON.stringify(a) }] } }] }));
  }) as typeof fetch;
  return prompts;
}

test("switches", () => {
  assert.equal(titleRulesOn({}), true);
  assert.equal(titleRulesOn({ TITLE_RULES: "v1" }), false);
  assert.equal(titleRulesOn({ CONTENT_RULES: "v2" }), false);
  assert.equal(topicFocusOn({}), true);
  assert.equal(topicFocusOn({ TOPIC_FOCUS: "off" }), false);
});

test("title problems: long, weak opener, number too late (English and Nepali)", () => {
  assert.deepEqual(titleProblems("300+ snow leopards live in Nepal"), []);
  assert.deepEqual(titleProblems("नेपालमा ८६६ प्रजातिका चरा"), []);
  assert.ok(titleProblems("Why Nepal has more birds").includes("weak opener"));
  assert.ok(titleProblems("किन नेपालमा धेरै चरा छन्").includes("weak opener"));
  assert.ok(titleProblems("The tallest lake in all of Nepal sits at 4,919 m").includes("number too late"));
  assert.ok(titleProblems("x".repeat(TITLE_MAX + 1))[0]!.includes("characters"));
  assert.equal(titleLength("नेपाल"), 3); // न + प + ल: vowel signs are not counted
});

test("the best title: number first and short wins, a number that is not in the facts loses, a tie keeps the first", () => {
  const long = "Why Nepal is the home of so many amazing snow leopards that nobody ever sees";
  const good = "300+ snow leopards live in Nepal";
  const subject = ["snow", "leopard"];
  assert.equal(pickTitle([long, good], { subject }), good);
  assert.equal(pickTitle([good, "900 snow leopards live in Nepal"], { subject, known: new Set(["300"]) }), good);
  assert.equal(pickTitle(["900 snow leopards live in Nepal", good], { subject, known: new Set(["300"]) }), good);
  assert.equal(pickTitle([good, "300+ snow leopards hide in Nepal"], { subject }), good);
  assert.equal(pickTitle([]), "");
});

const research = {
  summary: "Nepal has 550 ferns.",
  facts: [{ claim: "Nepal has 550 ferns", sourceUrl: "" }],
  visualPlan: [{ purpose: "hook", idea: "550 ferns", visualQuery: "fern forest", mustShow: "ferns" }],
  subject: "ferns", focus: "ferns of Nepal", broll: [], chapters: [], hookMoments: [],
} as unknown as Research;

test("bestTitle: hashtags and labels are removed; TITLE_RULES=v1 keeps the AI's own title", () => {
  const script = { title: "TITLE: Why ferns love Nepal #ferns", titleOptions: ["550 ferns grow in Nepal #nepal"], topicChip: "Ferns" };
  delete process.env.TITLE_RULES;
  assert.equal(bestTitle(script, research), "550 ferns grow in Nepal");
  process.env.TITLE_RULES = "v1";
  assert.equal(bestTitle(script, research), "Why ferns love Nepal");
});

test("script prompt: one title rule only, for shorts and full videos; TITLE_RULES=v1 = the old lines", async () => {
  const promptOf = async (format: "SHORT" | "LONG", v1 = false, extra: Record<string, string> = {}) => {
    const prompts = fakeGemini(["not a script"]);
    Object.assign(process.env, extra);
    if (v1) process.env.TITLE_RULES = "v1";
    await writeScript({ language: "en", title: "Ferns of Nepal", format, research }).catch(() => undefined);
    return prompts[0]!;
  };
  for (const p of [await promptOf("SHORT"), await promptOf("LONG"), await promptOf("SHORT", false, { ON_SUBJECT: "off" }), await promptOf("SHORT", false, { RETENTION_RULES: "off" })]) {
    assert.equal(p.match(/^- title:/gm)?.length, 1);
    assert.match(p, /- titleOptions: 3 more titles/);
    assert.doesNotMatch(p, /under 70 characters/);
  }
  const old = await promptOf("SHORT", true);
  assert.match(old, /under 70 characters/);
  assert.doesNotMatch(old, /- titleOptions:/);
});

test("Nepal link", () => {
  for (const t of ["Nepal's birds", "Tilicho, the high lake", "Machhapuchhre is 6,993 m", "Tharu stick dance"]) assert.equal(hasNepalLink(t), true, t);
  for (const t of ["Why octopuses have three hearts", "Honey never spoils"]) assert.equal(hasNepalLink(t), false, t);
});

const octopus = { title: "Octopuses have 3 hearts", notes: "n", hook: "3 hearts beat in one octopus.", person: "" };
const lake = { title: "Rara: Nepal's biggest lake is 167 m deep", notes: "n", hook: "167 m deep, and crystal clear.", person: "" };
const days = (n: number) => new Date(Date.now() - n * 86_400_000);

test("topic picker: a second world topic in 7 days is rejected, a first one or an old one is not", async () => {
  const world = [{ title: "Honey never spoils", createdAt: days(3) }];
  assert.equal(worldTopicThisWeek(world)?.title, "Honey never spoils");
  assert.equal(worldTopicThisWeek([{ title: "Honey never spoils", createdAt: days(8) }]), null);

  const prompts = fakeGemini([octopus, octopus, lake]);
  const got = await suggestTopic({ recentTitles: [], recent: world });
  assert.equal(got.idea.title, lake.title);
  assert.equal(got.costs.length, 3);
  assert.match(prompts[0]!, /MUST be about Nepal/);
  assert.match(prompts[1]!, /already has a world topic/);

  fakeGemini([octopus]);
  assert.equal((await suggestTopic({ recentTitles: [], recent: [] })).costs.length, 1);
  fakeGemini([octopus]);
  assert.equal((await suggestTopic({ recentTitles: [], recent: world, worldAllowed: true })).costs.length, 1);
  fakeGemini([octopus]);
  process.env.TOPIC_FOCUS = "off";
  assert.equal((await suggestTopic({ recentTitles: [], recent: world })).costs.length, 1);
});

test("night of 22 Dec: a year is not the title's number, and 3 words are not a title", () => {
  const year = "1979 Swayambhunath Stupa UNESCO Site in Nepal";
  const eyes = "Swayambhunath's eyes watch all four directions";
  assert.ok(titleProblems(year).includes("starts with a year"));
  assert.equal(pickTitle([year, eyes], { subject: ["swayambhunath"] }), eyes);
  assert.equal(pickTitle(["१९७९ मा युनेस्कोले जोगाएको स्वयम्भूनाथ", "स्वयम्भूनाथका आँखाले चारै दिशा हेर्छन्"]), "स्वयम्भूनाथका आँखाले चारै दिशा हेर्छन्");
  assert.equal(pickTitle(["355 बाघ नेपालमा", "नेपालमा अहिले 355 पाटेबाघ छन्"]), "नेपालमा अहिले 355 पाटेबाघ छन्");
});

test("topic idea: a big number or a record is needed, a year is not enough", () => {
  assert.equal(hasBigNumberOrRecord("Why the stupa stares at everyone\nIt has watched since 1979."), false);
  assert.equal(hasBigNumberOrRecord("Nepal has 355 tigers"), true);
  assert.equal(hasBigNumberOrRecord("Eight of the highest peaks"), true);
  assert.equal(hasBigNumberOrRecord("The world's only flag that is not a rectangle"), true);
});

test("a Nepal video says Nepal in the title (2026-12-24: \"15 minutes ahead of India\")", () => {
  const clocks = { subject: "Gaurishankar mountain", focus: "Nepal's clocks", summary: "Nepal time is UTC+5:45.", facts: [{ claim: "Nepal is 15 minutes ahead of India", sourceUrl: "" }] };
  const title = (t: string, titleOptions: string[] = []) => bestTitle({ title: t, titleOptions, topicChip: "Time zone" }, clocks);
  assert.equal(title("15 minutes ahead of India"), "Nepal: 15 minutes ahead of India");
  assert.equal(title("भारतभन्दा 15 मिनेट अगाडि छ यो घडी"), "नेपाल: भारतभन्दा 15 मिनेट अगाडि छ यो घडी");
  assert.equal(title("15 minutes ahead of India", ["15 minutes put Nepal ahead of India"]), "15 minutes put Nepal ahead of India");
  assert.equal(title("३००,००० जंगली ब्वाँसो संसारभर घुम्छन्"), "३००,००० जंगली ब्वाँसो संसारभर घुम्छन्");
  // The subject itself is named, or the video is not about Nepal: nothing is added.
  assert.equal(title("Gaurishankar sets this clock 15 minutes off"), "Gaurishankar sets this clock 15 minutes off");
  assert.equal(bestTitle({ title: "91 cm of bamboo in a single day", titleOptions: [], topicChip: "Bamboo" }, { subject: "bamboo", focus: "fast growth", summary: "", facts: [] }), "91 cm of bamboo in a single day");
});

test("a turned-around title loses to a natural one (57 years ahead, 2026-12-28)", () => {
  const turned = "57 years ahead lives Nepal's calendar";
  const natural = "Nepal's calendar is 57 years ahead";
  assert.ok(titleProblems(turned).includes("turned-around sentence"));
  assert.deepEqual(titleProblems(natural), []);
  assert.equal(pickTitle([turned, natural], { subject: ["calendar"], nepal: true }), natural);
  assert.deepEqual(titleProblems("Nepal's own calendar runs 57 years ahead"), []); // word 5
  for (const fine of ["300+ snow leopards live in Nepal", "3 old temples stand in Lumbini"]) assert.deepEqual(titleProblems(fine), []);
});
