/**
 * CONTENT RULES V3 (views report, 2026-12-04): topic filter, hook scoring, hashtags, captions,
 * thumbnail words and the script polish (applyV3). All plain code, no AI calls.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  captionText,
  contentRules,
  hasNumber,
  hookIsStrong,
  isWeakTopic,
  nextSeriesByShare,
  pickBestHook,
  pickV3Hashtags,
  scoreHook,
  stripLabels,
  subjectWords,
  thumbnailMatchesTitle,
} from "@dualflow/shared";
import { namedInLine, applyV3, type Script, retryNote, v3Problems } from "./script";
import { topicProblem } from "./topic";
import type { Research } from "./research";

test("CONTENT_RULES: v3 by default, v2 turns it off", () => {
  assert.equal(contentRules({}), "v3");
  assert.equal(contentRules({ CONTENT_RULES: "v2" }), "v2");
  assert.equal(contentRules({ CONTENT_RULES: " V2 " }), "v2");
  assert.equal(contentRules({ CONTENT_RULES: "anything" }), "v3");
});

test("space and weather topics are weak, unless they are about Nepal", () => {
  assert.equal(isWeakTopic("Why the planet Mercury has no moon"), true);
  assert.equal(isWeakTopic("How clouds float in the sky"), true);
  assert.equal(isWeakTopic("Why the moon is on Nepal's flag"), false);
  assert.equal(isWeakTopic("Nepal's one-horned rhinos came back from 100 to 752"), false);
  assert.equal(isWeakTopic("Why wombat poop is cube shaped"), false);
});

test("topic ideas need a number or comparison in the hook", () => {
  assert.equal(topicProblem({ title: "Rhinos of Chitwan", notes: "", hook: "Only 100 rhinos were left." }), "");
  assert.match(topicProblem({ title: "Rhinos of Chitwan", notes: "", hook: "Meet an amazing animal." }), /number or comparison/);
  assert.match(topicProblem({ title: "Facts about the planet Mercury", notes: "", hook: "Mercury is 3 times smaller." }), /space or weather/);
});

test("numbers are found in English and Nepali, but 'a'/'is' words are not numbers", () => {
  assert.equal(hasNumber("100 rhinos left"), true);
  assert.equal(hasNumber("Nepal fits inside Chile five times"), true);
  assert.equal(hasNumber("एक सय गैँडा मात्र बाँकी"), true); // "सय" = hundred
  assert.equal(hasNumber("१०० गैँडा"), true);
  assert.equal(hasNumber("नेपालमा एउटा जनावर छ"), false); // "छ" here means "is"
  assert.equal(hasNumber("No one knows why"), false);
});

test("the hook with the number first wins", () => {
  const subject = subjectWords("Indian one-horned rhinoceros", "Nepal's rhinos");
  const best = pickBestHook(
    ["Welcome to Nepal's amazing wildlife story.", "Have you heard about rhinos?", "100 rhinos left. Now 752."],
    { subject },
  );
  assert.equal(best?.text, "100 rhinos left. Now 752.");
  assert.ok(scoreHook("Namaste, today we learn about rhinos").score < 0);
  assert.equal(hookIsStrong("100 rhinos left. Now 752."), true);
  assert.equal(hookIsStrong("Meet an amazing animal."), false);
});

test("series share: Nepal Fact and Nepal vs World come up about 70% of the time", () => {
  const enabled = ["nepal-fact", "himalaya-files", "nepal-vs-world", "duniya-rahasya", "festival-facts"];
  const recent: string[] = [];
  for (let i = 0; i < 40; i++) {
    const id = nextSeriesByShare({ enabled, recent, calendarId: "festival-facts", calendarDue: false })!;
    recent.unshift(id);
  }
  const nepal = recent.filter((id) => id === "nepal-fact" || id === "nepal-vs-world").length;
  assert.ok(nepal / recent.length >= 0.65 && nepal / recent.length <= 0.75, `Nepal share was ${nepal}/${recent.length}`);
  assert.equal(recent.includes("festival-facts"), false);
  // A big day near: the festival series goes first.
  assert.equal(nextSeriesByShare({ enabled, recent, calendarId: "festival-facts", calendarDue: true }), "festival-facts");
  // Only one series ticked: that one.
  assert.equal(nextSeriesByShare({ enabled: ["duniya-rahasya"], recent }), "duniya-rahasya");
});

test("V3 hashtags: 5 tags, all about the video (no #banana on a wombat video)", () => {
  const tags = pickV3Hashtags({
    language: "en",
    format: "SHORT",
    candidates: ["banana", "bananaplant", "wombat", "wombatpoop", "1million", "australia"],
    videoText: "Why wombat poop is cube shaped. Wombats live in Australia and make cube-shaped droppings.",
    brand: ["NamasteFacts"],
  });
  assert.equal(tags.length, 5);
  assert.deepEqual(tags, ["wombat", "wombatpoop", "nepal", "shorts", "NamasteFacts"]);
  assert.ok(!tags.some((t) => /banana|million/i.test(t)));
});

test("V3 hashtags in Nepali: Devanagari subject tags fit, the Nepal tag is नेपाल", () => {
  const tags = pickV3Hashtags({
    language: "ne",
    format: "SHORT",
    candidates: ["गैँडा", "trending", "chitwan"],
    videoText: "नेपालमा गैँडा: एक सयबाट सात सय बाउन्न। Chitwan National Park rhinos.",
    brand: ["NamasteFacts", "NamasteFactsNepali"],
  });
  assert.deepEqual(tags, ["गैँडा", "chitwan", "नेपाल", "shorts", "NamasteFacts"]);
});

test("captions never start with TITLE: or DESCRIPTION:", () => {
  const caption = captionText({
    title: "TITLE: Nepal had 100 rhinos left. Now 752.",
    description: "DESCRIPTION:\n100 rhinos left. Now 752.\nHow did Nepal do it?",
    hashtags: ["rhino", "#nepal"],
  });
  assert.equal(caption, "Nepal had 100 rhinos left. Now 752.\n\n100 rhinos left. Now 752.\nHow did Nepal do it?\n\n#rhino #nepal");
  assert.equal(stripLabels("HASHTAGS:\n#a #b"), "#a #b");
});

test("thumbnail words must repeat the title's number", () => {
  assert.equal(thumbnailMatchesTitle("100 → 752 RHINOS", "Nepal had 100 rhinos left. Now 752."), true);
  assert.equal(thumbnailMatchesTitle("ONLY IN NEPAL!", "Nepal had 100 rhinos left. Now 752."), false);
  assert.equal(thumbnailMatchesTitle("१०० → ७५२ गैँडा", "नेपालमा १०० गैँडा, अहिले ७५२"), true);
});

/* ---------------------------------------------------------------- applyV3 */

const plan = (q: string, alt: string, must: string): Research["visualPlan"][number] => ({
  purpose: "point",
  idea: "",
  visualQuery: q,
  backupQuery: q.split(" ")[0]!,
  altQuery: alt,
  newsPhoto: "",
  mustShow: must,
  proves: "",
  shot: "",
});

const research: Pick<Research, "subject" | "focus" | "visualPlan"> = {
  subject: "Indian one-horned rhinoceros",
  focus: "Nepal's rhinos",
  visualPlan: [
    { ...plan("rhino walking grass", "rhino close up", "a one-horned rhinoceros"), purpose: "hook" },
    plan("lone rhino grassland chitwan", "rhino horn close up", "one rhinoceros alone"),
    plan("rhino herd chitwan", "rhinos grazing", "several rhinoceroses together"),
  ],
};

function script(over: Partial<Script> = {}): Script {
  return {
    title: "TITLE: Nepal had 100 rhinos left. Now 752. #rhino",
    description: "DESCRIPTION:\n100 rhinos left, now 752. #trending\nHow did Nepal do it?",
    mentions: [],
    choices: [],
    hashtags: [],
    thumbnailHeadline: "ONLY IN NEPAL!",
    scenes: [
      { order: 1, text: "Welcome to an amazing story.", parts: [] },
      {
        order: 2,
        text: "Only a hundred were left, each one bigger than a football field goal.",
        parts: [
          { text: "Only a hundred were left,", visualQuery: "lone rhino grassland", mustShow: "one rhino" },
          { text: "each one bigger than a football field goal.", visualQuery: "football field stadium", mustShow: "a football field" },
        ],
      },
      { order: 3, text: "Now there are seven hundred fifty-two.", parts: [] },
    ],
    hookLines: ["Nepal's rhinos", "came back"],
    hookHighlight: 1,
    hookOptions: ["Have you heard this?", "100 rhinos left. Now 752.", "Rhinos are big."],
    topicChip: "Nepal's rhinos",
    emphasis: [],
    cards: [{ order: 1, kind: "number", big: "100 → 752", small: "rhinos" }],
    followText: "",
    popText: "",
    payoffText: "",
    commentQuestion: "",
    newsCards: [],
    people: [],
    chapterTitles: [],
    ...over,
  };
}

test("applyV3 picks the number-first hook and puts the number on frame 1", () => {
  const { script: out, hookStrong } = applyV3(script(), research);
  assert.equal(hookStrong, true);
  assert.equal(out.scenes[0]!.text, "100 rhinos left. Now 752.");
  assert.deepEqual(out.scenes[0]!.parts, []);
  assert.deepEqual(out.hookLines, ["Nepal's rhinos", "100 → 752 rhinos"]);
});

test("applyV3 keeps every picture on the subject (no football in a rhino video)", () => {
  const { script: out } = applyV3(script(), research);
  const parts = out.scenes[1]!.parts;
  assert.equal(parts[0]!.visualQuery, "lone rhino grassland"); // already about rhinos
  assert.equal(parts[1]!.visualQuery, "rhino horn close up"); // the scene's other planned view of rhinos
  assert.equal(parts[1]!.mustShow, "one rhinoceros alone");
});

test("clip flow: another thing the line names is listed when the AI forgot it; a comparison or a person is not", () => {
  assert.equal(namedInLine("spotted deer herd", "They live where spotted deer live too."), "spotted");
  assert.equal(namedInLine("soldiers patrolling forest", "Soldiers patrol the forest."), "Soldiers");
  assert.equal(namedInLine("football field", "Each one is bigger than a football field."), null);
  assert.equal(namedInLine("king mahendra portrait", "King Mahendra opened the park."), null);
  assert.equal(namedInLine("jungle protection forest", "Soldiers patrol the forest."), null);
  assert.deepEqual(applyV3(script(), research).script.mentions, []);
});

test("applyV3 cleans the title and description and matches the thumbnail to the title", () => {
  const { script: out } = applyV3(script(), research);
  assert.equal(out.title, "Nepal had 100 rhinos left. Now 752.");
  // Since 2026-12-28 a first line that only repeats the title is swapped for the next line of the story (freshDescription).
  assert.equal(out.description, "Only a hundred were left, each one bigger than a football field goal.\nHow did Nepal do it?");
  assert.equal(out.thumbnailHeadline, "100 → 752 rhinos");
});

test("applyV3 says when no hook has a number or comparison", () => {
  const { hookStrong } = applyV3(script({ hookOptions: ["Meet a big animal.", "Look at this."], scenes: [{ order: 1, text: "Welcome to Nepal.", parts: [] }] }), research);
  assert.equal(hookStrong, false);
});

test("applyV3: the hook with the story's number wins over a stronger hook with another number (2026-12-25)", () => {
  const says752 = (line: string) => line.includes("752");
  const s = script({ hookOptions: ["100 rhinos left. That is less than one school.", "Nepal has 752 rhinos now."] });
  s.scenes[0]!.text = "Only 100 rhinos left.";
  assert.equal(applyV3(s, research, says752).script.scenes[0]!.text, "Nepal has 752 rhinos now.");
  // None has it: the strongest stays, and the script is asked for once more.
  const none = applyV3(s, research, () => false);
  assert.ok(v3Problems(none, undefined, () => false).includes("the hook does not say the story's number"));
  assert.match(retryNote(["the hook does not say the story's number"]), /THE STORY'S NUMBER/);
});

test("a topic without its own number: no height is pulled into the hook or the title, no number is asked for (2026-12-29)", () => {
  const facts = { subject: "Kangchenjunga", focus: "border", visualPlan: research.visualPlan, summary: "Nepal and India share it.", facts: [{ claim: "Kangchenjunga is 8,586 m high.", sourceUrl: "" }] };
  const made = () =>
    script({
      title: "Kangchenjunga stands in Nepal and India",
      titleOptions: ["8,586 meters high Kangchenjunga in Nepal"],
      hookOptions: ["8,586 meters high, Kangchenjunga stands here."],
      scenes: [{ order: 1, text: "Kangchenjunga belongs to both countries.", parts: [] }],
    } as Parameters<typeof script>[0]);
  const free = applyV3(made(), facts, undefined, true);
  assert.equal(free.script.scenes[0]!.text, "Kangchenjunga belongs to both countries.");
  assert.equal(free.script.title, "Kangchenjunga stands in Nepal and India");
  assert.deepEqual(v3Problems(free, { language: "en", numberFree: true }).filter((p) => /hook/.test(p)), []);
  // A story with its own number works as before.
  assert.match(applyV3(made(), facts).script.scenes[0]!.text, /^8,586/);
});
