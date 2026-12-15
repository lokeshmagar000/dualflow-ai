/** Owner's rule 2026-12-15: English digits (0-9) in the POSTED text, Nepali digits stay in the video and thumbnail. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { growthSeries, nepaliDigits, pinnedComment, postTextDigits, seriesLabel, seriesTitle, textDigits, textDigitsMode, westernDigits } from "@dualflow/shared";
import { readyTextDigits, zipTextFiles } from "./routes/ready";

const series = growthSeries("nepal-fact") ?? growthSeries(undefined);

const nepaliVideo = {
  title: "नेपालमा १०० वटा गैंडा मात्र थिए, अहिले ७५२ | नेपाल फ्याक्ट #१३",
  description: "सन् २०२६ मा ७५२ गैंडा।\nनेपालले कसरी गर्‍यो?\nस्रोत: DNPWC",
  hashtags: ["गैंडा२०२६", "nepal", "NamasteFacts"],
  comment: "💬 तपाईंलाई थाहा थियो? ३ मा जवाफ दिनुहोस्",
  language: "ne" as const,
  format: "SHORT" as const,
};

test("Nepali digits become English digits; English text is unchanged", () => {
  assert.equal(westernDigits("नेपाल फ्याक्ट #१३, ७५२ गैंडा"), "नेपाल फ्याक्ट #13, 752 गैंडा");
  assert.equal(textDigits("Nepal Fact #13", {}), "Nepal Fact #13");
  assert.equal(textDigits(null, {}), null);
  assert.equal(textDigits(textDigits("#१३", {}), {}), "#13"); // safe to run twice
});

test("default is English digits; TEXT_DIGITS=nepali keeps the old Nepali digits", () => {
  assert.equal(textDigitsMode({}), "english");
  assert.equal(textDigitsMode({ TEXT_DIGITS: "nepali" }), "nepali");
  assert.equal(textDigits("#१३", { TEXT_DIGITS: "nepali" }), "#१३");
  assert.deepEqual(postTextDigits(nepaliVideo, { TEXT_DIGITS: "nepali" }), nepaliVideo);
});

test("title, description and hashtags change; other fields do not", () => {
  const v = postTextDigits(nepaliVideo, {});
  assert.equal(v.title, "नेपालमा 100 वटा गैंडा मात्र थिए, अहिले 752 | नेपाल फ्याक्ट #13");
  assert.equal(v.description, "सन् 2026 मा 752 गैंडा।\nनेपालले कसरी गर्‍यो?\nस्रोत: DNPWC");
  assert.deepEqual(v.hashtags, ["गैंडा2026", "nepal", "NamasteFacts"]);
  assert.equal(v.comment, nepaliVideo.comment);
});

test("the ONE .txt in the zip has no Nepali digits at all (title, description, hashtags, sources, comment)", () => {
  const text = zipTextFiles(nepaliVideo, [], {})[0]!.text;
  assert.doesNotMatch(text, /[०-९]/);
  assert.match(text, /नेपाल फ्याक्ट #13/);
  assert.match(text, /#गैंडा2026/);
  assert.match(text, /3 मा जवाफ/);
  // Old way back with the switch.
  assert.match(zipTextFiles(nepaliVideo, [], { TEXT_DIGITS: "nepali" })[0]!.text, /नेपाल फ्याक्ट #१३/);
});

test("Ready page copy text: pinned comment, its question, series label and shorts' titles get English digits", () => {
  const label = series ? seriesLabel(series, "ne", 13) : "नेपाल फ्याक्ट #१३";
  const row = readyTextDigits(
    {
      title: nepaliVideo.title,
      description: nepaliVideo.description,
      hashtags: nepaliVideo.hashtags,
      pinnedComment: pinnedComment({ language: "ne", question: "३ कुरा?", series: { label, playlist: "नेपाल फ्याक्ट" } }),
      commentQuestion: "३ कुरा?",
      seriesLabel: label,
      clips: [{ title: "भाग १: ७५२ गैंडा" }],
    },
    {},
  );
  assert.doesNotMatch(JSON.stringify(row), /[०-९]/);
  assert.equal(row.clips[0]!.title, "भाग 1: 752 गैंडा");
  assert.equal(row.commentQuestion, "3 कुरा?");
});

test("the VIDEO side keeps Nepali digits: series label for the video pill/thumbnail badge is unchanged", () => {
  if (!series) return;
  assert.match(seriesLabel(series, "ne", 13), /#१३$/);
  assert.equal(nepaliDigits(13), "१३");
  // The series title still finds the old Nepali-digit tail and the new English-digit tail (no double label).
  assert.equal(seriesTitle("गैंडा | नेपाल फ्याक्ट #13", "नेपाल फ्याक्ट #१४"), "गैंडा | नेपाल फ्याक्ट #१४");
});
