/** FACEBOOK CHECK and YOUTUBE CHECK: the text and the length of a finished short, in plain code. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { descriptionBody, devanagariLetterShare, hookProblem, platformChecks, type PlatformCheckInput } from "@dualflow/shared";

/** A video that was really made on 2026-12-31. The first Facebook check gave it 3/5 because it has no number. */
const yak: PlatformCheckInput = {
  language: "ne",
  hookLines: ["याकले त", "दूध दिँदैन"],
  firstLine: "याकले दूध दिँदैन। शेर्पाहरू भालेलाई मात्र याक भन्छन्।",
  title: "याक चिजमा कसको दूध हुन्छ?",
  description: "शेर्पाहरू भालेलाई याक र पोथीलाई नाक भन्छन्। नेपालको याक चिज नाक र चौंरीको दूधबाट बन्छ।\n\n📲 हामीलाई फलो गर्नुहोस्: YouTube @namastefactsnepali",
  hashtags: ["याक", "Nepal", "NamasteFacts", "NamasteFactsNepali", "YakCheese"],
  durationSec: 31,
};
const oil: PlatformCheckInput = {
  language: "en",
  hookLines: ["Tea or carpets?", "Neither one"],
  firstLine: "What is Nepal's biggest export: tea, or carpets? Neither. It's soybean oil.",
  title: "Nepal's Biggest Export Is Soybean Oil",
  description: "In the fiscal year that ended in July 2026, refined soybean oil was about 40 percent of Nepal's goods exports by value.",
  hashtags: ["SoybeanOil", "Nepal", "NamasteFacts", "NamasteFactsOfficial", "Exports"],
  durationSec: 33.4,
};
const bad = (v: PlatformCheckInput) => {
  const r = platformChecks(v);
  return [...r.facebook.items, ...r.youtube.items].filter((i) => !i.ok).map((i) => i.key);
};

test("a clear surprise without a number is a good hook, in both languages", () => {
  for (const v of [yak, oil]) {
    const r = platformChecks(v);
    assert.deepEqual(bad(v), []);
    assert.deepEqual([r.facebook.score, r.facebook.total, r.youtube.score, r.youtube.total], [5, 5, 5, 5]);
  }
});

test("a hook must tell or ask something", () => {
  for (const good of ["Green and black tea Same plant", "A camel's hump Isn't a water tank", "8 of 10 highest peaks", "हरियो र कालो चिया बोट एउटै प्रजातिको", "टोक्ने लामखुट्टे आमा बन्न आएकी", "लालुपातेको रातो फूल होइन", "Electric Cars Lead Nepal's New Car Imports", "About seven in ten new cars need no petrol"]) assert.equal(hookProblem(good), "", good);
  for (const wrong of ["", "Meet the mountains", "Did you know yaks give no milk", "1979 UNESCO Swayambhunath Stupa", "नमस्ते साथीहरू", "नेपालको राष्ट्रिय जनावर"]) assert.notEqual(hookProblem(wrong), "", wrong);
});

test("Facebook: a long text on frame 1, labels, file names, bait and hashtags are caught", () => {
  assert.deepEqual(bad({ ...oil, hookLines: ["Nepal has eight of the ten highest mountains on Earth today"] }), ["fbHook"]);
  assert.ok(bad({ ...oil, title: "TITLE: Nepal's Biggest Export Is Soybean Oil" }).includes("fbClean"));
  assert.ok(bad({ ...oil, description: "NEPALI-rhino-short.mp4" }).includes("fbClean"));
  assert.deepEqual(bad({ ...oil, description: `${oil.description} Watch till the end!` }), ["fbClean"]);
  assert.deepEqual(bad({ ...oil, hashtags: ["SoybeanOil"] }), ["fbClean"]);
  assert.deepEqual(bad({ ...oil, hashtags: ["SoybeanOil", ...Array.from({ length: 11 }, (_, i) => `t${i}`)] }), ["fbClean"]);
});

test("the wrong language is caught on both platforms", () => {
  assert.deepEqual(bad({ ...oil, language: "ne" }), ["fbLanguage", "ytLanguage"]);
  assert.deepEqual(bad({ ...yak, language: "en" }), ["fbLanguage", "ytLanguage"]);
});

test("YouTube: a slow first sentence, a long title and a hashtag of another subject", () => {
  assert.deepEqual(bad({ ...oil, firstLine: "In the green hills of the far east of Nepal many people grow tea and make carpets." }), ["ytStart"]);
  assert.deepEqual(bad({ ...oil, title: "Nepal's Biggest Export Is Soybean Oil, and Not Tea or the Carpets" }), ["ytTitle"]);
  assert.deepEqual(bad({ ...oil, hashtags: ["banana", ...oil.hashtags.slice(1)] }), ["ytText"]);
  assert.deepEqual(bad({ ...oil, description: oil.title }), ["ytText"]);
  // A short Nepali word with an ending: #ऊँट is in "ऊँटको".
  assert.deepEqual(bad({ ...yak, title: "ऊँटको जुरोमा पानी होइन, बोसो हुन्छ", hashtags: ["ऊँट", "Nepal", "NamasteFacts"] }), []);
});

test("length: too short or too long; not known = nothing to say", () => {
  assert.deepEqual(bad({ ...oil, durationSec: 8 }), ["fbLength", "ytLength"]);
  assert.deepEqual(bad({ ...oil, durationSec: 75 }), ["fbLength", "ytLength"]);
  assert.deepEqual(bad({ ...oil, durationSec: null }), []);
  assert.equal(platformChecks({ ...oil, firstLine: null }).youtube.total, 4);
});

test("a paused point does not count, but a real fault can not be paused", () => {
  const v = { ...oil, hookLines: ["Soybean oil"], language: "ne" as const };
  const r = platformChecks(v, new Set(["fbHook", "fbLanguage"])).facebook;
  assert.equal(r.total, 4);
  assert.equal(r.score, 3);
  assert.equal(r.items.find((i) => i.key === "fbLanguage")!.paused, undefined);
});

test("Devanagari share counts letters only", () => {
  assert.equal(devanagariLetterShare("123 !!"), 0);
  assert.ok(devanagariLetterShare("नेपाल Nepal") > 0.4);
});

test("an approved description that also has the title's words in it is posted, a bare repeat is not", () => {
  const title = "Whose Milk Is in Yak Cheese?";
  const own = "Sherpas call the male a yak and the female a nak. Nepal's yak cheese is made from the milk of the nak and the chauri.";
  const body = (description: string) => descriptionBody({ title, description }, { language: "en", format: "SHORT", env: {} });
  assert.ok(body(own).startsWith(own));
  assert.ok(!body("Whose milk is in the yak cheese of Nepal?").includes("Whose milk"));
});

test("a short name in the text counts for the first hashtag (#EVNepal and \"EV\", 1 January 2027)", () => {
  const v = { language: "ne" as const, hookLines: ["नेपालका नयाँ कार", "बिजुलीका कति?"], title: "नेपाल आउने नयाँ कारमध्ये बिजुलीका कति?", hashtags: ["#EVNepal", "#Nepal", "#NamasteFacts"], durationSec: 26 };
  const text = (description: string) => platformChecks({ ...v, description }).youtube.items.find((i) => i.key === "ytText")!.ok;
  assert.equal(text("नेपालमा आयात भएका कारमध्ये 10 मध्ये करिब 7 वटा बिजुली गाडी (EV) थिए।"), true);
  assert.equal(text("नेपालमा आयात भएका कारमध्ये 10 मध्ये करिब 7 वटा बिजुली गाडी थिए।"), false);
});
