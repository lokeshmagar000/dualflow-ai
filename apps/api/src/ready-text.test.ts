/** CONTENT RULES V3: zip text files without "TITLE:" labels, and the language first in file names. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { downloadName, hookLinesOf, uploadFiles, uploadText } from "./routes/ready";

const video = {
  title: "Nepal had 100 rhinos left. Now 752.",
  description: "100 rhinos left. Now 752.\nHow did Nepal do it?",
  hashtags: ["rhino", "nepal", "shorts", "NamasteFacts"],
  comment: "💬 Did you know this?",
};

test("the caption file holds only what you paste: no TITLE: or DESCRIPTION: labels", () => {
  const files = uploadFiles(video);
  assert.deepEqual(files.map((f) => f.suffix), ["-caption.txt", "-pinned-comment.txt"]);
  assert.equal(files[0]!.text, "Nepal had 100 rhinos left. Now 752.\n\n100 rhinos left. Now 752.\nHow did Nepal do it?\n\n#rhino #nepal #shorts #NamasteFacts\n");
  assert.doesNotMatch(files[0]!.text, /TITLE:|DESCRIPTION:|HASHTAGS:/);
  assert.equal(uploadFiles({ ...video, comment: "" }).length, 1);
});

test("CONTENT_RULES=v2 keeps the old text file", () => {
  assert.match(uploadText(video), /^TITLE:\n/);
});

test("file names start with the language in big letters (v3) or not (v2)", () => {
  const base = { createdAt: new Date("2026-12-04T01:00:00Z"), englishTitle: "Nepal had 100 rhinos left", kind: "video" as const };
  const before = process.env.CONTENT_RULES;
  delete process.env.CONTENT_RULES;
  assert.match(downloadName({ ...base, language: "ne" }), /^NEPALI-2026-12-04-ne-/);
  assert.match(downloadName({ ...base, language: "en" }), /^ENGLISH-2026-12-04-en-/);
  process.env.CONTENT_RULES = "v2";
  assert.match(downloadName({ ...base, language: "ne" }), /^2026-12-04-ne-/);
  if (before === undefined) delete process.env.CONTENT_RULES;
  else process.env.CONTENT_RULES = before;
});

test("hookLinesOf reads frame 1 text from the saved style, safely", () => {
  assert.deepEqual(hookLinesOf({ hookLines: ["8 of 10", " ", "highest peaks", "x"] }), ["8 of 10", "highest peaks"]);
  assert.deepEqual(hookLinesOf(null), []);
  assert.deepEqual(hookLinesOf({ hookLines: "oops" }), []);
});

test("the downloaded text has no photo credits or sources, only title + short description + hashtags", () => {
  const withCredits = {
    ...video,
    description:
      "100 rhinos left. Now 752.\nHow did Nepal do it?\nWould you visit Chitwan?\nOne more line that is too much.\n\n📷 Photos: Unsplash: Ram K · Wikimedia Commons: Hari B (CC0)\nSource: Kathmandu Post\nPhoto by Sita M on Unsplash",
  };
  const text = uploadFiles(withCredits)[0]!.text;
  assert.equal(
    text,
    "Nepal had 100 rhinos left. Now 752.\n\n100 rhinos left. Now 752.\nHow did Nepal do it?\nWould you visit Chitwan?\n\n#rhino #nepal #shorts #NamasteFacts\n",
  );
  assert.doesNotMatch(text, /📷|Unsplash|Wikimedia|Source/);
  const ne = uploadFiles({ ...video, description: "नेपालमा गैँडा बढे।\n\n📷 फोटो: Wikimedia Commons: Hari B (Public domain)\nस्रोत: नेपाल सरकार" })[0]!.text;
  assert.doesNotMatch(ne, /📷|फोटो:|स्रोत/);
  assert.doesNotMatch(uploadText(withCredits), /📷|Unsplash|Source:/);
});

test("a credit stays ONLY when the licence requires it (Wikimedia CC BY), never for Unsplash or CC0", () => {
  const desc = "Snow leopards in Nepal.\n\n📷 Photos: Unsplash: Ram K · Wikimedia Commons: Hari B (CC BY 4.0), Gita T (CC0), Om P (Public domain), Sita M (CC BY 2.0)";
  const text = uploadFiles({ ...video, description: desc })[0]!.text;
  assert.equal(
    text,
    "Nepal had 100 rhinos left. Now 752.\n\nSnow leopards in Nepal.\n\n📷 Credit: Hari B (CC BY 4.0), Sita M (CC BY 2.0), Wikimedia Commons\n\n#rhino #nepal #shorts #NamasteFacts\n",
  );
  assert.doesNotMatch(text, /Unsplash|Ram K|Gita T|Om P/);
  const ne = uploadFiles({ ...video, description: "गैँडा।\n\n📷 फोटो: Wikimedia Commons: Hari B (CC BY 4.0)" })[0]!.text;
  assert.match(ne, /📷 फोटो\/भिडियो: Hari B \(CC BY 4\.0\), Wikimedia Commons/);
  const free = uploadFiles({ ...video, description: "Facts.\n\n📷 Photos: Unsplash: Ram K · Wikimedia Commons: Gita T (CC0)" })[0]!.text;
  assert.doesNotMatch(free, /📷/);
});
