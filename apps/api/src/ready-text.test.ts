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

/** The combined caption file (title + description), as before. */
const captionOf = (files: { suffix: string; text: string }[]) => files.find((f) => f.suffix === "-caption.txt")!.text;

test("the caption file holds only what you paste: no TITLE: or DESCRIPTION: labels", () => {
  const files = uploadFiles(video);
  assert.deepEqual(files.map((f) => f.suffix), ["-title.txt", "-description.txt", "-caption.txt", "-pinned-comment.txt"]);
  assert.equal(captionOf(files), "Nepal had 100 rhinos left. Now 752.\n\n100 rhinos left. Now 752.\nHow did Nepal do it?\n\n#rhino #nepal #shorts #NamasteFacts\n");
  for (const f of files) assert.doesNotMatch(f.text, /TITLE:|DESCRIPTION:|HASHTAGS:/);
  assert.equal(uploadFiles({ ...video, comment: "" }).length, 3);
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
  const text = captionOf(uploadFiles(withCredits));
  assert.equal(
    text,
    "Nepal had 100 rhinos left. Now 752.\n\n100 rhinos left. Now 752.\nHow did Nepal do it?\nWould you visit Chitwan?\n\n#rhino #nepal #shorts #NamasteFacts\n",
  );
  assert.doesNotMatch(text, /📷|Unsplash|Wikimedia|Source/);
  const ne = captionOf(uploadFiles({ ...video, description: "नेपालमा गैँडा बढे।\n\n📷 फोटो: Wikimedia Commons: Hari B (Public domain)\nस्रोत: नेपाल सरकार" }));
  assert.doesNotMatch(ne, /📷|फोटो:|स्रोत/);
  assert.doesNotMatch(uploadText(withCredits), /📷|Unsplash|Source:/);
});

test("a credit stays ONLY when the licence requires it (Wikimedia CC BY), never for Unsplash or CC0", () => {
  const desc = "Snow leopards in Nepal.\n\n📷 Photos: Unsplash: Ram K · Wikimedia Commons: Hari B (CC BY 4.0), Gita T (CC0), Om P (Public domain), Sita M (CC BY 2.0)";
  const text = captionOf(uploadFiles({ ...video, description: desc }));
  assert.equal(
    text,
    "Nepal had 100 rhinos left. Now 752.\n\nSnow leopards in Nepal.\n\n📷 Credit: Hari B (CC BY 4.0), Sita M (CC BY 2.0), Wikimedia Commons\n\n#rhino #nepal #shorts #NamasteFacts\n",
  );
  assert.doesNotMatch(text, /Unsplash|Ram K|Gita T|Om P/);
  const ne = captionOf(uploadFiles({ ...video, description: "गैँडा।\n\n📷 फोटो: Wikimedia Commons: Hari B (CC BY 4.0)" }));
  assert.match(ne, /📷 फोटो\/भिडियो: Hari B \(CC BY 4\.0\), Wikimedia Commons/);
  const free = captionOf(uploadFiles({ ...video, description: "Facts.\n\n📷 Photos: Unsplash: Ram K · Wikimedia Commons: Gita T (CC0)" }));
  assert.doesNotMatch(free, /📷/);
});

test("title and description get their own files (2026-12-10 owner ask): Title box and Description box", () => {
  // Today's Nepali mammals short, as the pipeline saved it.
  const ne = {
    title: "एक सयभन्दा बढी स्तनधारी जीवहरू नेपालको हिमालमा बस्छन् | नेपाल vs विश्व #९",
    description:
      "नेपालको सानो क्षेत्रफलमा उष्णकटिबंधीय मैदानदेखि उच्च हिमालसम्म २०८ प्रजातिका स्तनधारी जीवहरू पाइन्छन्।\nतपाईंलाई कुन हिमाली जीव मन पर्छ?\n\n📷 फोटो: Wikimedia Commons: Ninara31 (CC BY 2.0)\nस्रोत: DNPWC",
    hashtags: ["wildlife", "नेपाल", "NamasteFacts", "shorts", "facts"],
    comment: "",
    language: "ne" as const,
    format: "SHORT" as const,
  };
  const files = uploadFiles(ne);
  const title = files.find((f) => f.suffix === "-title.txt")!.text;
  const description = files.find((f) => f.suffix === "-description.txt")!.text;
  // Title file: exactly one line, the title.
  assert.equal(title, `${ne.title}\n`);
  // Description file: no title, the fact, the question, the one required credit, max 3 hashtags; no sources.
  assert.ok(!description.includes("एक सयभन्दा बढी"), "the description must not repeat the title");
  assert.match(description, /२०८ प्रजातिका/);
  assert.match(description, /मन पर्छ\?/);
  assert.match(description, /📷 फोटो\/भिडियो: Ninara31 \(CC BY 2\.0\), Wikimedia Commons/);
  assert.doesNotMatch(description, /स्रोत|DNPWC/);
  assert.ok((description.match(/#/g) ?? []).length <= 3);
  // The caption = the title + the description (nothing lost, nothing extra).
  assert.equal(captionOf(files).replace(/\s+/g, " "), `${ne.title}\n${description}`.replace(/\s+/g, " "));
});
