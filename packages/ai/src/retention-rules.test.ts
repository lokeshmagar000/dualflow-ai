/**
 * FIX LIST (owner's analytics, 2026-12-10): surprise-first hook, 25-30 s, question ending,
 * 2-line caption with 3 hashtags, Nepal vs World topics. All plain code, no AI calls.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  captionText,
  endsWithShortQuestion,
  hookSaysSurpriseFirst,
  isDateHistoryTopic,
  limitHashtags,
  nextSeriesByShare,
  retentionProblems,
  retentionRulesOn,
  RETENTION_SERIES_SHARE,
  spokenWordCount,
} from "@dualflow/shared";
import { topicProblem } from "./topic";
import { retryNote, v3Problems, writeScript, type Script } from "./script";

test("RETENTION_RULES: on by default; off, or CONTENT_RULES=v2, turns it off", () => {
  assert.equal(retentionRulesOn({}), true);
  assert.equal(retentionRulesOn({ RETENTION_RULES: "off" }), false);
  assert.equal(retentionRulesOn({ RETENTION_RULES: " OFF " }), false);
  assert.equal(retentionRulesOn({ CONTENT_RULES: "v2" }), false);
});

test("hook: the surprise in the first 4 words, never 'Discover how...'", () => {
  assert.equal(hookSaysSurpriseFirst("9% of Earth's birds live here."), true);
  assert.equal(hookSaysSurpriseFirst("Nine percent of all birds live here."), true);
  assert.equal(hookSaysSurpriseFirst("3x deeper than the Grand Canyon."), true);
  assert.equal(hookSaysSurpriseFirst("The deepest gorge on Earth is in Nepal."), true);
  assert.equal(hookSaysSurpriseFirst("विश्वका नौ प्रतिशत चरा नेपालमा छन्।"), true);
  assert.equal(hookSaysSurpriseFirst("Discover how Nepal has so many birds."), false);
  assert.equal(hookSaysSurpriseFirst("Did you know 9% of birds live here?"), false);
  assert.equal(hookSaysSurpriseFirst("Nepal is a beautiful country with many birds."), false);
});

test("ending: one short question people can answer in about 3 words", () => {
  assert.equal(endsWithShortQuestion("And it lives nowhere else. Have you ever seen one?"), true);
  assert.equal(endsWithShortQuestion("तपाईंले कहिल्यै देख्नुभएको छ?"), true);
  assert.equal(endsWithShortQuestion("That's why it is called the silent ghost."), false);
  assert.equal(endsWithShortQuestion("Can you tell me in the comments what you think about all of these amazing birds in Nepal?"), false);
});

test("length: too many words for 25-30 seconds is a problem; the owner's model script passes", () => {
  const model = [
    "Nine percent of the world's bird species live in Nepal.",
    "Why? In a few hours you go from tropical jungle to the highest peaks on Earth.",
    "Every step up is a new home for different birds.",
    "And one of them, the spiny babbler, lives nowhere else on Earth.",
    "Have you ever seen one?",
  ];
  assert.ok(spokenWordCount(model) <= 66);
  assert.deepEqual(retentionProblems({ lines: model, language: "en" }), []);
  const long = [...model.slice(0, 4), ...model.slice(0, 4), "Have you ever seen one?"];
  assert.deepEqual(retentionProblems({ lines: long, language: "en" }).map((p) => p.split(" (")[0]), ["too long"]);
  assert.deepEqual(retentionProblems({ lines: ["Discover Nepal's birds.", "They are pretty."], language: "en" }), [
    "the hook does not say the surprise first",
    "too short (6 words, at least 53)",
    "the last line is not a short question",
  ]);
});

const script = (lines: string[]): Script =>
  ({
    title: "9% of Earth's birds live in Nepal",
    description: "",
    hashtags: [],
    thumbnailHeadline: "",
    scenes: lines.map((text, i) => ({ order: i + 1, text, parts: [] })),
  }) as unknown as Script;

test("script check: the fix-list problems join the V3 problems in ONE retry note", () => {
  const s = script(["Discover the birds of Nepal.", "They live in many places.", "That's all for today."]);
  const off = v3Problems({ script: s, hookStrong: true });
  const on = v3Problems({ script: s, hookStrong: true }, { language: "en" });
  assert.equal(off.length, 0);
  assert.deepEqual(on, ["the hook does not say the surprise first", "too short (14 words, at least 53)", "the last line is not a short question"]);
  const note = retryNote(on);
  assert.match(note, /SAY THE SURPRISE/);
  assert.match(note, /short question/);
  // A weak V3 hook is not reported twice.
  assert.equal(v3Problems({ script: s, hookStrong: false }, { language: "en" }).filter((p) => /hook/.test(p)).length, 1);
});

test("hashtags: at most 3 (subject, nepal, brand), also for older 5-tag videos", () => {
  const brand = ["NamasteFacts"];
  assert.deepEqual(limitHashtags(["rhino", "chitwan", "nepal", "shorts", "NamasteFacts"], { language: "en", brand }), ["rhino", "nepal", "NamasteFacts"]);
  assert.deepEqual(limitHashtags(["birds", "trending", "viral"], { language: "en", brand }), ["birds", "nepal", "NamasteFacts"]);
  assert.deepEqual(limitHashtags(["गैँडा", "chitwan", "नेपाल", "shorts", "NamasteFacts"], { language: "ne", brand: ["NamasteFacts", "NamasteFactsNepali"] }), ["गैँडा", "नेपाल", "NamasteFacts"]);
});

test("caption: 2 lines + question + 3 hashtags for shorts; full videos keep the old caption", () => {
  const v = {
    title: "Nepal had 100 rhinos left. Now 752.",
    description: "Nepal had 100 rhinos left. Now 752.\nRangers guard them day and night in Chitwan.\nHow did Nepal do it?\n\n📷 Photos: Unsplash: Ram K",
    hashtags: ["rhino", "chitwan", "nepal", "shorts", "NamasteFacts"],
  };
  const env = { SOCIAL_TAGS: "off" }; // the fix-list caption; the 5-tag one is in social-tags.test.ts
  assert.equal(
    captionText(v, { language: "en", format: "SHORT", env }),
    "Nepal had 100 rhinos left. Now 752.\nRangers guard them day and night in Chitwan.\n\nHow did Nepal do it?\n\n#rhino #nepal #NamasteFacts",
  );
  // Full video, or RETENTION_RULES=off: unchanged.
  const old = captionText(v);
  assert.equal(captionText(v, { language: "en", format: "LONG", env }), old);
  assert.equal(captionText(v, { language: "en", format: "SHORT", env: { ...env, RETENTION_RULES: "off" } }), old);
  assert.doesNotMatch(captionText(v, { language: "en", format: "SHORT", env }), /TITLE:|📷/);
});

test("topics: date-history loses; Nepal vs World and records win", () => {
  assert.equal(isDateHistoryTopic("Everest was first climbed in 1953"), true);
  assert.equal(isDateHistoryTopic("Kathmandu Durbar Square was founded in 1768"), true);
  assert.equal(isDateHistoryTopic("Nepal's Kali Gandaki gorge is 3 times deeper than the Grand Canyon"), false);
  assert.equal(isDateHistoryTopic("Nepal has 9% of the world's bird species"), false);
  assert.equal(isDateHistoryTopic("Rhinos: 100 in 1990, 752 today, the biggest comeback"), false);
  assert.match(topicProblem({ title: "Everest first climbed in 1953", hook: "In 1953, two men reached the top.", notes: "" }), /date-history|number or comparison/);
  assert.match(topicProblem({ title: "Nepal's birds", hook: "Discover 900 bird species of Nepal.", notes: "" }), /surprise/);
  assert.equal(topicProblem({ title: "Nepal has 9% of Earth's bird species", hook: "9% of Earth's birds live here.", notes: "" }), "");
});

test("series: Nepal vs World gets the biggest share now", () => {
  const enabled = ["nepal-fact", "nepal-vs-world", "himalaya-files", "duniya-rahasya"];
  assert.equal(nextSeriesByShare({ enabled, recent: [], shares: RETENTION_SERIES_SHARE }), "nepal-vs-world");
  // Old shares (35/35): a tie goes to the first enabled bigger share.
  const recent = ["nepal-vs-world", "nepal-vs-world", "nepal-fact", "nepal-vs-world", "himalaya-files"];
  assert.equal(nextSeriesByShare({ enabled, recent, shares: RETENTION_SERIES_SHARE }), "nepal-fact");
});

test("owner's Sherpa sample: an everyday-life comparison hook passes; a slow bio opener does not", () => {
  assert.equal(hookSaysSurpriseFirst("He has stood on top of the world more times than most people have flown in a plane."), true);
  assert.equal(hookSaysSurpriseFirst("This is Mingma David Sherpa, a guide from Nepal."), false);
  assert.equal(hookSaysSurpriseFirst("Meet Mingma David Sherpa, the man who climbs more than anyone."), false);
  const sample = [
    "He has stood on top of the world more times than most people have flown in a plane.",
    "This is Mingma David Sherpa, a mountain guide from Nepal.",
    "In January 2021, he was one of ten Nepali climbers who first stood on K2 in winter.",
    "Everest is not conquered by boots. It is carried by Sherpas.",
    "Who is your Himalayan hero?",
  ];
  assert.deepEqual(retentionProblems({ lines: sample, language: "en" }), []);
  assert.equal(topicProblem({ title: "Mingma David Sherpa, the Sherpa who guides where maps end", hook: "He has stood on top of the world more times than most people have flown in a plane.", notes: "" }), "");
});

test("the Sherpa sample caption: TITLE: never leaks, 3 tags, question kept", () => {
  const c = captionText(
    { title: "TITLE: The Sherpa Who Guides Where Maps End", description: "He made the first winter K2 summit in 2021.\nWho is your Himalayan hero?", hashtags: ["sherpa", "nepal", "himalaya", "shorts", "NamasteFacts"] },
    { language: "en", format: "SHORT", env: { SOCIAL_TAGS: "off" } },
  );
  assert.equal(c, "The Sherpa Who Guides Where Maps End\nHe made the first winter K2 summit in 2021.\n\nWho is your Himalayan hero?\n\n#sherpa #nepal #NamasteFacts");
});

test("full video research must stand on web pages (FULL VIDEO V2)", async () => {
  const { checkWebSearch } = await import("./research");
  assert.throws(() => checkWebSearch(0), /no web pages/);
  assert.doesNotThrow(() => checkWebSearch(3));
});

/* TOO SHORT (2026-12-23): three of four night videos were 15-20 s. */
const shortLines = ["355 wild tigers thrive in Nepal.", "Southern Nepal offers rich river valleys.", "Abundant prey allows males to grow massive.", "Two Chitwan males topped 270 kilograms.", "Would you track one?"];
const longer = ["355 wild tigers thrive in Nepal.", "Southern Nepal gives them rich river valleys. Deer, wild boar and tall grass are all in one place.", "So much food changes their bodies. Males here grow bigger than tigers in most other forests.", "Two males caught in Chitwan topped 270 kilograms. No heavier wild tiger has ever been reported.", "Would you track one?"];

test("too short: five one-sentence lines are a problem, a 25 s script is not", () => {
  assert.match(retentionProblems({ lines: shortLines, language: "en" }).join(), /^too short \(\d+ words, at least 53\)$/);
  assert.deepEqual(retentionProblems({ lines: longer, language: "en" }), []);
  assert.match(retryNote(["too short (30 words, at least 53)"]), /30 words.*FROM THE FACTS/);
});

/** writeScript with a fake Gemini. `answers`: the lines of each answer in turn; null = busy. */
async function write(answers: (string[] | null)[], mayAskLonger: boolean) {
  const realFetch = globalThis.fetch;
  const env = { ...process.env };
  Object.assign(process.env, { AI_PROVIDER: "gemini", GEMINI_API_KEY: "test-key", GEMINI_FALLBACK_MODEL: "" });
  for (const k of ["ANTHROPIC_API_KEY", "AI_MODE", "RETENTION_RULES", "CONTENT_RULES", "VIDEO_STYLE"]) delete process.env[k];
  let calls = 0;
  globalThis.fetch = (async () => {
    const lines = answers[calls++];
    if (!lines) return new Response("busy", { status: 503 });
    const answer = {
      title: "355 tigers in Nepal", description: "Tigers", hashtags: ["tiger"], thumbnailHeadline: "355 TIGERS", titleOptions: [], hookOptions: [],
      scenes: lines.map((text, i) => ({ order: i + 1, text, parts: [] })),
      hookLines: ["355 tigers"], hookHighlight: 0, topicChip: "Tigers", emphasis: [], cards: [], followText: "", commentQuestion: "", popText: "", payoffText: "",
      newsCards: [], people: [], chapterTitles: [], shortHooks: [],
    };
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(answer) }] } }] }));
  }) as typeof fetch;
  try {
    const research = {
      summary: "Nepal has 355 tigers.", facts: [{ claim: "Nepal has 355 tigers", sourceUrl: "" }, { claim: "Two males exceeded 270 kilograms", sourceUrl: "" }],
      visualPlan: lines5.map((purpose) => ({ purpose, idea: "tigers", visualQuery: "tiger", backupQuery: "", altQuery: "", newsPhoto: "", mustShow: "", proves: "", shot: "" })),
      focus: "", broll: [], chapters: [], thumbnailQuery: "", grade: "", subject: "tigers", heroShot: { query: "", mustShow: "" }, person: "",
    } as unknown as Parameters<typeof writeScript>[0]["research"];
    const r = await writeScript({ language: "en", title: "355 tigers", format: "SHORT", research, mayAskLonger, busyWaitMs: 1 });
    return { calls, words: spokenWordCount(r.script.scenes.map((s) => s.text)), requests: r.costs.length };
  } finally {
    globalThis.fetch = realFetch;
    process.env = env;
  }
}
const lines5 = ["hook", "point", "example", "payoff", "loop_back"];

test("too short: asked once more only when requests are left; a busy AI keeps the first script", async () => {
  const short = spokenWordCount(shortLines);
  assert.deepEqual(await write([shortLines, longer], true), { calls: 2, words: spokenWordCount(longer), requests: 2 });
  assert.deepEqual(await write([shortLines, longer], false), { calls: 1, words: short, requests: 1 });
  // HOOK RULES: a label hook alone does not spend the second story's requests either.
  const label = ["355 Nepal tigers", ...longer.slice(1)];
  assert.equal((await write([label, longer], false)).calls, 1);
  assert.equal((await write([label, longer], true)).calls, 2);
  // Busy once (2026-12-24, 48 words): the longer version is asked for again. Still busy: the first script is kept.
  assert.deepEqual(await write([shortLines, null, longer], true), { calls: 3, words: spokenWordCount(longer), requests: 2 });
  assert.deepEqual(await write([shortLines, null, null], true), { calls: 3, words: short, requests: 1 });
});
