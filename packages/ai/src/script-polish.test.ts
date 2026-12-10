/**
 * Script polish (2026-12-06 YouTube review): a middle line that changes per video, no worn-out lines,
 * an ending that never repeats the title, at most 3 numbers, plain words, and the previous-episode link.
 * All plain code, no AI calls.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  bannedPhrasesIn,
  countNumbers,
  endingRepeatsTitle,
  hardWordsIn,
  pickPivotStyle,
  pinnedComment,
  pivotAndEndingRules,
  PIVOT_STYLES,
  previousEpisodeLine,
  scriptProblems,
} from "@dualflow/shared";
import { applyV3, retryNote, v3Problems, type Script } from "./script";

test("the middle-line style changes between topics but is the same for both languages of one topic", () => {
  const titles = ["Nepal fits inside Chile", "124 languages in Nepal", "Rhinos of Chitwan", "Dog festival Kukur Tihar", "Everest grows every year", "8 of the 10 highest peaks", "Gurkha soldiers", "Lumbini birthplace"];
  const ids = new Set(titles.map((t) => pickPivotStyle(t).id));
  assert.ok(ids.size >= 3, `only ${ids.size} styles used for ${titles.length} topics`);
  assert.equal(pickPivotStyle("Rhinos of Chitwan").id, pickPivotStyle("Rhinos of Chitwan").id);
  assert.equal(PIVOT_STYLES.length, 6);
  const rules = pivotAndEndingRules("Rhinos of Chitwan");
  assert.match(rules, /NEVER write "But that's not even the strangest part"/);
  assert.match(rules, /At most 3 numbers/);
  // The old example sentence is never given as the line to use.
  assert.doesNotMatch(rules, /promises more \("But that's not even the strangest part\."\)/);
});

test("worn-out lines are caught in English and Nepali", () => {
  assert.deepEqual(bannedPhrasesIn(["Nepal is small.", "But that is not even the strangest part."]), ["strangest part", "not even the strangest part"]);
  assert.deepEqual(bannedPhrasesIn(["तर यो सबैभन्दा अनौठो कुरा होइन।"]), ["सबैभन्दा अनौठो कुरा होइन"]);
  assert.deepEqual(bannedPhrasesIn(["Size on a map doesn't measure height."]), []);
});

test("an ending that repeats the title is caught, a new detail or question is fine", () => {
  const title = "Why Nepal Celebrates a Festival Just for Dogs | Nepal Fact #4";
  assert.equal(endingRepeatsTitle("That's why an entire country celebrates a festival just for dogs.", title), true);
  assert.equal(endingRepeatsTitle("So Nepal celebrates a festival just for dogs.", title), true);
  assert.equal(endingRepeatsTitle("In Kathmandu that day, every dog wears a flower garland. Would you celebrate it?", title), false);
  assert.equal(endingRepeatsTitle("", title), false);
});

test("numbers are counted once each, spoken or in digits", () => {
  assert.equal(countNumbers(["Only a hundred rhinos were left."]), 1);
  assert.equal(countNumbers(["Three hundred and seventy-two rhinos in two thousand five."]), 2);
  assert.equal(countNumbers(["From fewer than 100 to over 750."]), 2);
  // The old rhino script: far too many.
  assert.ok(countNumbers(["In the 1960s only 100 were left.", "By 1996 there were 372, then 612 in 2005.", "In 2015 there were 645, and 752 in 2021."]) > 3);
  assert.equal(countNumbers(["एक सय गैँडा मात्र बाँकी थिए।", "अहिले सात सय बाउन्न छन्।"]), 2);
  assert.equal(countNumbers(["No one knows why."]), 0);
});

test("hard science words are flagged", () => {
  assert.deepEqual(hardWordsIn(["The ground rises by isostatic rebound and tectonic forces."]), ["isostatic", "tectonic"]);
  assert.deepEqual(hardWordsIn(["The ground floats up like a boat when its cargo is unloaded."]), []);
});

test("scriptProblems lists the worn-out line and the title-repeat ending", () => {
  const problems = scriptProblems({ lines: ["Nepal fits inside Chile five times.", "But that's not even the strangest part.", "That's why Nepal fits inside Chile."], title: "Nepal Fits Inside Chile Five Times" });
  assert.equal(problems.length, 2);
  assert.deepEqual(scriptProblems({ lines: ["Nepal fits inside Chile five times.", "Now look up, and the numbers flip.", "Would you climb it?"], title: "Nepal Fits Inside Chile Five Times" }), []);
});

const research = {
  subject: "Nepal and Chile",
  focus: "size vs height",
  visualPlan: [
    { purpose: "hook", idea: "", visualQuery: "nepal map", mustShow: "nepal" },
    { purpose: "open_loop", idea: "", visualQuery: "nepal mountains", mustShow: "nepal" },
    { purpose: "loop_back", idea: "", visualQuery: "everest", mustShow: "nepal" },
  ],
} as never;

function script(lines: string[], cards = 3): Script {
  return {
    title: "Nepal fits inside Chile five times",
    description: "Nepal fits inside Chile five times.",
    hashtags: [],
    thumbnailHeadline: "NEPAL × 5 = CHILE",
    scenes: lines.map((text, i) => ({ order: i + 1, text, parts: [] })),
    hookLines: ["Nepal × 5", "= Chile"],
    hookHighlight: 0,
    hookOptions: [],
    topicChip: "Nepal vs Chile",
    emphasis: [],
    cards: Array.from({ length: cards }, (_, i) => ({ order: i + 1, kind: "number", big: `${i + 5}`, small: "x" })),
    followText: "",
    popText: "",
    payoffText: "",
    commentQuestion: "",
    newsCards: [],
    people: [],
    chapterTitles: [],
  } as unknown as Script;
}

test("applyV3 keeps at most 2 number cards, and v3Problems sees a title-repeat ending", () => {
  const bad = applyV3(script(["Nepal fits inside Chile five times.", "But that's not even the strangest part.", "That's why Nepal fits inside Chile five times."]), research);
  assert.equal(bad.script.cards.length, 2);
  const problems = v3Problems(bad);
  assert.equal(problems.length, 2);
  const note = retryNote(problems);
  assert.match(note, /worn-out line/);
  assert.match(note, /repeated the title/);
  const good = applyV3(script(["Nepal fits inside Chile five times.", "Now look up, and the numbers flip.", "Would you climb it?"]), research);
  assert.deepEqual(v3Problems(good), []);
});

test("the previous episode goes in the pinned comment (text only)", () => {
  const prev = { label: "Nepal Fact #5", title: "8 of the 10 highest peaks are in Nepal | Nepal Fact #5" };
  assert.equal(previousEpisodeLine("en", prev), "⏮ Previous: Nepal Fact #5 – 8 of the 10 highest peaks are in Nepal");
  const c = pinnedComment({ language: "en", question: "Which peak?", previous: prev, series: { label: "Nepal Fact #6", playlist: "Nepal Facts" } });
  assert.deepEqual(c.split("\n"), ["💬 Which peak?", "⏮ Previous: Nepal Fact #5 – 8 of the 10 highest peaks are in Nepal", '📺 All episodes: "Nepal Facts" playlist']);
  assert.match(previousEpisodeLine("ne", { label: "नेपाल तथ्य #५", title: "हिमाल | नेपाल तथ्य #५" }), /^⏮ अघिल्लो भाग: नेपाल तथ्य #५ – हिमाल$/);
  // Without a previous episode the comment is as before.
  assert.equal(pinnedComment({ language: "en", question: "Q?" }), "💬 Q?");
});
