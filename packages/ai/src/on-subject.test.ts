/** ON SUBJECT: pictures stay on the subject, one picture rule per prompt, 4 script shapes. fetch is faked. */
import { afterEach, test } from "node:test";
import assert from "node:assert/strict";
import { heldTooLong, isComparisonSubject, onSubjectOn, pickScriptShape, SCRIPT_SHAPES, subjectViews } from "@dualflow/shared";
import { researchTopic, type Research } from "./research";
import { writeScript } from "./script";

const realFetch = globalThis.fetch;
const savedEnv = { ...process.env };
afterEach(() => {
  globalThis.fetch = realFetch;
  process.env = { ...savedEnv };
});

const research = {
  summary: "Ferns grow fast.",
  facts: [{ claim: "Nepal has 550 ferns", sourceUrl: "" }],
  visualPlan: [
    { purpose: "hook", idea: "550 ferns", visualQuery: "fern forest", mustShow: "ferns" },
    { purpose: "payoff", idea: "They are old", visualQuery: "fern close up", mustShow: "ferns" },
  ],
  subject: "ferns", focus: "ferns of Nepal", broll: [], chapters: [], hookMoments: [],
} as unknown as Research;

/** Every prompt sent to Gemini, as plain text. */
async function promptsOf(run: () => Promise<unknown>): Promise<string[]> {
  const prompts: string[] = [];
  Object.assign(process.env, { AI_PROVIDER: "gemini", GEMINI_API_KEY: "test-key", SHORT_FACTS: "off" });
  for (const k of ["ANTHROPIC_API_KEY", "AI_MODE", "RETENTION_RULES", "CONTENT_RULES", "SCRIPT_SHAPES"]) delete process.env[k];
  globalThis.fetch = (async (_url: string, init?: RequestInit) => {
    prompts.push(JSON.parse(String(init?.body)).contents[0].parts[0].text);
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: "notes" }] } }] }));
  }) as typeof fetch;
  await run().catch(() => undefined); // "notes" is not a real plan: only the prompt matters here
  return prompts;
}
const scriptPromptOf = async (more: object = {}) =>
  (await promptsOf(() => writeScript({ language: "en", title: "Ferns of Nepal", format: "SHORT", research, ...more })))[0]!;

test("switches", () => {
  assert.equal(onSubjectOn({}), true);
  assert.equal(onSubjectOn({ ON_SUBJECT: "off" }), false);
  assert.equal(onSubjectOn({ RETENTION_RULES: "off" }), false);
});

test("shapes: one title always gets the same one, titles get different ones, off = why", () => {
  const titles = ["Nepal's flag", "Rara Lake", "Red pandas", "Honey hunters", "Sky caves", "Snow leopards", "Tilicho", "Ferns", "Yaks", "Gurkhas", "Kumari", "Lumbini"];
  assert.equal(pickScriptShape(titles[0]!, {}).id, pickScriptShape(titles[0]!, {}).id);
  assert.equal(new Set(titles.map((t) => pickScriptShape(t, {}).id)).size, SCRIPT_SHAPES.length);
  assert.ok(titles.every((t) => pickScriptShape(t, { SCRIPT_SHAPES: "off" }).id === "why"));
});

test("subject views: only pictures that name the subject, hero shot first", () => {
  assert.deepEqual(subjectViews("the ferns", "giant fern forest", [{ query: "nepal map" }, { query: "fern leaf macro" }, { query: "buddhist stupa" }], true), [
    "giant fern forest", "fern leaf macro", "ferns nepal", "ferns",
  ]);
  assert.equal(isComparisonSubject("Nepal and Chile"), true);
  assert.equal(isComparisonSubject("Indian one-horned rhinoceros"), false);
});

test("a picture may stay a little longer, but not too long; the first shot always needs one", () => {
  const shots = [0, 2000, 4000, 6000].map((startMs) => ({ startMs, endMs: startMs + 2000 }));
  assert.equal(heldTooLong(shots, [], 0), true);
  assert.equal(heldTooLong(shots, ["a"], 1), false);
  assert.equal(heldTooLong(shots, ["a", null], 2), true);
  assert.equal(heldTooLong(shots, ["a", null, "b"], 3), false);
});

test("script prompt: one picture rule, this video's shape, no old example facts", async () => {
  const p = await scriptPromptOf();
  assert.equal(p.match(/Pictures inside a line/g)?.length, 1);
  assert.doesNotMatch(p, /DIFFERENT picture|older picture rules|Earth's birds|Grand Canyon|spiny babbler|100 rhinos|Yaks live/);
  assert.ok(p.includes(pickScriptShape("Ferns of Nepal", {}).flow));
  assert.match(p, /SCENE 2 decides/);
});

test("ON_SUBJECT=off, and a person short, keep the older blocks", async () => {
  assert.match(await scriptPromptOf({ personShort: true }), /give\s+each part a DIFFERENT picture/);
  process.env.ON_SUBJECT = "off";
  const p = await scriptPromptOf();
  assert.match(p, /give\s+each part a DIFFERENT picture/);
  assert.match(p, /spiny babbler/);
});

test("research prompt: the same shape as the script, no broll about other things", async () => {
  const run = () => researchTopic({ title: "Ferns of Nepal", format: "SHORT" });
  // The plan is the last request: after a failed try the notes are not asked for again.
  const plan = (await promptsOf(run)).at(-1)!;
  assert.ok(plan.includes(pickScriptShape("Ferns of Nepal", {}).flow));
  assert.doesNotMatch(plan, /VARIETY: the viewer|Earth's birds|Example for rhinos/);
  process.env.ON_SUBJECT = "off";
  assert.match((await promptsOf(run)).at(-1)!, /VARIETY: the viewer/);
});

test("SHORT UPGRADES: one kind of last question and a graphic rule in the prompts; off, a person short and a full video = not there", async () => {
  const on = await scriptPromptOf();
  assert.match(on, /KIND OF LAST QUESTION/);
  assert.match(on, /newsCards: 0-1 graphic/);
  const plan = (await promptsOf(() => researchTopic({ title: "Ferns of Nepal", format: "SHORT" }))).find((p) => /STORY SHAPE/.test(p))!;
  assert.match(plan, /KIND OF LAST QUESTION/);
  assert.match(plan, /keep both\s+numbers in ONE fact/);
  assert.doesNotMatch(await scriptPromptOf({ personShort: true }), /newsCards: 0-1|KIND OF LAST/);
  assert.doesNotMatch(await scriptPromptOf({ format: "LONG" }), /newsCards: 0-1|KIND OF LAST/);
  process.env.SHORT_UPGRADES = "off";
  const off = await scriptPromptOf();
  assert.doesNotMatch(off, /KIND OF LAST QUESTION|newsCards: 0-1/);
  assert.match(off, /newsCards and people: leave empty/);
});

test("full video: story rules in the script, not in shorts or news, CHAPTER_PLAN=off = without them", async () => {
  const p = await scriptPromptOf({ format: "LONG" });
  assert.match(p, /ANSWER EARLY/);
  assert.match(p, /NEVER says where a fact was read/);
  assert.match(await scriptPromptOf({ format: "LONG", language: "ne" }), /एक सय दस दशमलव सात छ/);
  assert.doesNotMatch(await scriptPromptOf(), /ANSWER EARLY/);
  assert.doesNotMatch(await scriptPromptOf({ format: "LONG", politics: true }), /ANSWER EARLY/);
  process.env.CHAPTER_PLAN = "off";
  assert.doesNotMatch(await scriptPromptOf({ format: "LONG" }), /ANSWER EARLY/);
});

test("the free daily limit counts only the main Gemini model, not the backup (night of 2026-12-27)", async () => {
  const { geminiCounted, DEFAULT_GEMINI_FALLBACK } = await import("./gemini");
  assert.equal(geminiCounted(), "gemini:gemini-flash-latest");
  assert.notEqual(geminiCounted(), `gemini:${DEFAULT_GEMINI_FALLBACK}`);
});

test("a page keeps its counts written as words, after the sentences with digits", async () => {
  const { usefulText } = await import("./short-facts");
  const long = `Manaslu is a mountain in Nepal. ${"It is a high and quiet place with many old paths. ".repeat(400)}`;
  const text = usefulText(`${long}The Manaslu region from Arughat to Larkhe La has six climatic zones. The Manaslu pass is 5,106 m high.`, "Why Nepal's Manaslu circuit packs five climate zones");
  assert.ok(text.indexOf("5,106") > 0 && text.indexOf("six climatic zones") > text.indexOf("5,106"));
});
