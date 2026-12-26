/** Owner ask 2026-12-23: 5 hashtags and our own handles in the posted text. Plain code, no AI calls. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { captionText, descriptionText, facebookCheck, followLine, postHashtags, shortDescription, videoTextFile } from "@dualflow/shared";

const env = {};
const off = { SOCIAL_TAGS: "off" };
const en = {
  title: "Nepal had 100 rhinos left. Now 752.",
  description: "Rangers guard them day and night in Chitwan.\nHow did Nepal do it?",
  hashtags: ["rhino", "chitwan", "nepal", "shorts", "NamasteFacts"],
};
const ne = {
  title: "नेपालमा 100 गैँडा बाँकी थिए। अहिले 752।",
  description: "चितवनमा सेनाले दिनरात पहरा दिन्छ।\nनेपालले यो कसरी गर्‍यो?",
  hashtags: ["गैँडा", "chitwan", "नेपाल", "shorts", "NamasteFacts"],
};

test("5 hashtags: the first 3 as before, then our channel and a second subject", () => {
  assert.deepEqual(postHashtags(en.hashtags, "en", env), ["rhino", "nepal", "NamasteFacts", "NamasteFactsOfficial", "chitwan"]);
  assert.deepEqual(postHashtags(ne.hashtags, "ne", env), ["गैँडा", "नेपाल", "NamasteFacts", "NamasteFactsNepali", "chitwan"]);
});

test("never more than 5, no repeats, safe to run twice, old 3-tag videos are filled up", () => {
  const many = ["#a1", "b2", "c3", "d4", "e5", "f6", "Nepal", "nepal", "viral"];
  const once = postHashtags(many, "en", env);
  assert.deepEqual(once, ["a1", "Nepal", "NamasteFacts", "NamasteFactsOfficial", "b2"]);
  assert.deepEqual(postHashtags(once, "en", env), once);
  assert.deepEqual(postHashtags(["rhino", "nepal", "NamasteFacts"], "en", env), ["rhino", "nepal", "NamasteFacts", "NamasteFactsOfficial", "NepalFacts"]);
  assert.deepEqual(postHashtags(["गैँडा", "नेपाल", "NamasteFacts"], "ne", env), ["गैँडा", "नेपाल", "NamasteFacts", "NamasteFactsNepali", "nepal"]);
});

test("each language names only its own accounts, and never a URL", () => {
  assert.equal(followLine("en"), "📲 Follow us: YouTube @namastefacts.official · Instagram @namastefacts.official · TikTok @namaste.facts · Facebook @namastefactsofficial");
  assert.equal(followLine("ne"), "📲 हामीलाई फलो गर्नुहोस्: YouTube @namastefactsnepali · Instagram @namastefacts.nepali · TikTok @namaste.facts.nep · Facebook @namastefacts.nepali");
  for (const l of ["en", "ne"] as const) assert.doesNotMatch(followLine(l), /https?:|www\.|\.com/);
});

test("text file, Copy box and caption: the handle line comes once, before the hashtags", () => {
  for (const [v, language] of [[en, "en"], [ne, "ne"]] as const) {
    // The pipeline also saves the line in the description: it must not come out twice.
    const saved = { ...v, description: `${v.description}\n\n${followLine(language)}` };
    for (const format of ["SHORT", "LONG"] as const) {
      const opts = { language, format, env };
      for (const text of [videoTextFile(saved, opts), descriptionText(saved, opts), captionText(saved, opts)]) {
        assert.equal(text.split("📲").length - 1, 1, text);
        assert.ok(text.indexOf("📲") < text.indexOf("#"), text);
        assert.equal(text.match(/#/g)!.length, 5);
      }
    }
  }
});

test("SOCIAL_TAGS=off: 3 hashtags on a short and no handle line, also for a video saved while it was on", () => {
  const saved = { ...en, hashtags: postHashtags(en.hashtags, "en", env), description: `${en.description}\n\n${followLine("en")}` };
  const text = videoTextFile(saved, { language: "en", format: "SHORT", env: off });
  assert.doesNotMatch(text, /📲|@/);
  assert.match(text, /\n#rhino #nepal #NamasteFacts\n/);
  assert.equal(shortDescription(saved.description), en.description);
});

test("Facebook check: the English @names do not make a Nepali caption look English", () => {
  const item = facebookCheck({ language: "ne", hookLines: [], title: "100 गैँडा", description: `छोटो कुरा।\n\n${followLine("ne")}`, hashtags: postHashtags(ne.hashtags, "ne", env) });
  assert.equal(item.items.find((i) => i.key === "fbLanguage")!.ok, true);
  assert.equal(item.items.find((i) => i.key === "fbHashtags")!.ok, true);
});

test("words that only count or measure are never a hashtag (#million, #धेरै, #मिटर were posted on 2026-12-25)", () => {
  assert.ok(!postHashtags(["million", "fossils", "nepal"], "en").includes("million"));
  const ne = postHashtags(["धेरै", "मिटर", "जीवाश्म", "नेपाल"], "ne");
  assert.equal(ne[0], "जीवाश्म");
  assert.ok(!ne.includes("धेरै") && !ne.includes("मिटर"));
});
