/** CONTENT RULES V3: zip text files without "TITLE:" labels, and the language first in file names. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { descriptionText, sourcesLine, withRequiredCredits } from "@dualflow/shared";
import { downloadName, factSourcesOf, hookLinesOf, textFilesMode, uploadFiles, uploadText, zipTextFiles } from "./routes/ready";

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
  // Description file: no title, the fact, the question, the one required credit, max 5 hashtags; no sources.
  assert.ok(!description.includes("एक सयभन्दा बढी"), "the description must not repeat the title");
  assert.match(description, /२०८ प्रजातिका/);
  assert.match(description, /मन पर्छ\?/);
  assert.match(description, /📷 फोटो\/भिडियो: Ninara31 \(CC BY 2\.0\), Wikimedia Commons/);
  assert.doesNotMatch(description, /स्रोत|DNPWC/);
  assert.ok((description.match(/#/g) ?? []).length <= 5);
  // The caption = the title + the description (nothing lost, nothing extra).
  assert.equal(captionOf(files).replace(/\s+/g, " "), `${ne.title}\n${description}`.replace(/\s+/g, " "));
});

test("ONE text file, NO headings (2026-12-12 owner ask): title, description, hashtags, sources", () => {
  const ne = {
    title: "एक सयभन्दा बढी स्तनधारी जीवहरू नेपालको हिमालमा बस्छन्",
    description:
      "नेपालको सानो क्षेत्रफलमा २०८ प्रजातिका स्तनधारी जीवहरू पाइन्छन्।\nतपाईंलाई कुन हिमाली जीव मन पर्छ?\n\n📷 फोटो: Wikimedia Commons: Ninara31 (CC BY 2.0)\nस्रोत: DNPWC",
    hashtags: ["wildlife", "नेपाल", "NamasteFacts", "shorts", "facts"],
    comment: "",
    language: "ne" as const,
    format: "SHORT" as const,
  };
  const sources = factSourcesOf(null, { sources: [{ url: "https://dnpwc.gov.np/mammals", title: "DNPWC" }] });
  const files = zipTextFiles(ne, sources, {});
  assert.equal(files.length, 1);
  const text = files[0]!.text;
  // No heading lines at all.
  assert.doesNotMatch(text, /^(TITLE|DESCRIPTION|HASHTAGS|SOURCES|PINNED COMMENT)/m);
  assert.doesNotMatch(text, /^-$/m);
  // Title first, then a blank line, then the description.
  assert.ok(text.startsWith(`${ne.title}\n\nनेपालको सानो`), text);
  const parts = text.trimEnd().split("\n\n");
  const tagsAt = parts.findIndex((p) => p.startsWith("#"));
  assert.ok(tagsAt > 1, "hashtags come after the description");
  // 2026-12-13: credits leave the description; ONE names-only sources line at the bottom, no links.
  assert.doesNotMatch(parts.slice(1, tagsAt).join("\n\n"), /📷|Ninara31/);
  assert.equal(parts[tagsAt + 1], "स्रोत: DNPWC · फोटो (सम्पादित): Ninara31 (CC BY 2.0), Wikimedia Commons");
  assert.doesNotMatch(text, /https?:|www\.|\.gov\.np/);
});

test("sources as NAMES only (2026-12-13): one comma line, all credits together, never a URL", () => {
  const desc =
    "Snow leopards in Nepal.\nWould you see one?\n\n📷 Photos: Unsplash: Ram K, Sita M · Wikimedia Commons: Hari B (CC BY 4.0), Gita T (CC0)\nSource: Kathmandu Post · https://wwfnepal.org/x\nPhoto by Om P on Pexels";
  const facts = [
    { name: "The Kathmandu Post: Snow leopards counted", url: "https://kathmandupost.com/a" },
    { name: "wwfnepal.org", url: "https://www.wwfnepal.org/rhino" },
    { url: "https://en.wikipedia.org/wiki/Snow_leopard" },
    { name: "Kathmandu Post", url: "https://kathmandupost.com/b" },
  ];
  const text = zipTextFiles({ ...video, description: desc, language: "en", format: "LONG" }, facts, {})[0]!.text;
  assert.equal(
    text,
    "Nepal had 100 rhinos left. Now 752.\n\nSnow leopards in Nepal.\nWould you see one?\n\n" +
      "📲 Follow us: YouTube @namastefacts.official · TikTok @namaste.facts · Facebook @namastefactsofficial\n\n" +
      "#rhino #nepal #NamasteFacts #NamasteFactsOfficial #NepalFacts\n\n" +
      "Sources: Kathmandu Post, wwfnepal · Photos (edited): Hari B (CC BY 4.0), Wikimedia Commons\n\n" +
      "💬 Did you know this?\n",
  );
  assert.doesNotMatch(text, /https?:|www\.|\.org|\.com/);
  // Nothing to credit: no sources line at all.
  assert.doesNotMatch(zipTextFiles({ ...video, description: "Just a fact." }, [], {})[0]!.text, /Sources/);
});

test("SOURCE_LINKS=on brings back the credit line in the description and the source lines with links", () => {
  const desc = "Facts.\n\n📷 Photos: Wikimedia Commons: Hari B (CC BY 4.0)\nSource: DNPWC";
  const text = zipTextFiles({ ...video, description: desc }, [{ name: "wwfnepal.org", url: "https://www.wwfnepal.org/rhino" }], { SOURCE_LINKS: "on" })[0]!.text;
  assert.match(text, /Facts\.\n\n📷 Credit: Hari B \(CC BY 4\.0\), Wikimedia Commons\n\n#rhino/);
  assert.match(text, /📷 Photos: Wikimedia Commons: Hari B \(CC BY 4\.0\)\nSource: DNPWC\nwwfnepal\.org: https:\/\/www\.wwfnepal\.org\/rhino/);
});

test("Ready Copy box: the sources line replaces the credit line; older API keeps the credit line", () => {
  const v = { title: "T", description: "Facts.\n\n📷 Photos: Wikimedia Commons: Hari B (CC BY 4.0)", hashtags: ["nepal"] };
  assert.equal(descriptionText(v, { sourcesLine: "Sources: Hari B (CC BY 4.0, Wikimedia Commons), DNPWC" }), "Facts.\n\nSources: Hari B (CC BY 4.0, Wikimedia Commons), DNPWC\n\n#nepal");
  assert.equal(descriptionText(v, { sourcesLine: "" }), "Facts.\n\n#nepal");
  assert.equal(descriptionText(v), "Facts.\n\n📷 Credit: Hari B (CC BY 4.0), Wikimedia Commons\n\n#nepal");
});

test("no headings: pinned comment is the last part, empty parts are left out", () => {
  const text = zipTextFiles({ ...video, description: "Just a fact." }, [], {})[0]!.text;
  assert.match(text, /\n\n💬 Did you know this\?\n$/);
  assert.doesNotMatch(text, /\n\n\n|^-$/m);
});

test("TEXT_HEADINGS=on: the 2026-12-11 file with TITLE / DESCRIPTION / HASHTAGS / SOURCES headings", () => {
  const ne = {
    title: "एक सयभन्दा बढी स्तनधारी जीवहरू नेपालको हिमालमा बस्छन्",
    description:
      "नेपालको सानो क्षेत्रफलमा २०८ प्रजातिका स्तनधारी जीवहरू पाइन्छन्।\nतपाईंलाई कुन हिमाली जीव मन पर्छ?\n\n📷 फोटो: Wikimedia Commons: Ninara31 (CC BY 2.0)\nस्रोत: DNPWC",
    hashtags: ["wildlife", "नेपाल", "NamasteFacts", "shorts", "facts"],
    comment: "",
    language: "ne" as const,
    format: "SHORT" as const,
  };
  const sources = factSourcesOf(null, { sources: [{ url: "https://dnpwc.gov.np/mammals", title: "DNPWC" }], facts: [{ sourceUrl: "https://dnpwc.gov.np/mammals" }, { sourceUrl: "not a url" }] });
  const files = zipTextFiles(ne, sources, { TEXT_HEADINGS: "on", SOURCE_LINKS: "on" });
  assert.equal(files.length, 1, "exactly one text file");
  assert.equal(files[0]!.suffix, ".txt");
  const text = files[0]!.text;
  // The four parts, in the owner's order.
  const at = ["TITLE", "DESCRIPTION", "HASHTAGS", "SOURCES"].map((h) => text.indexOf(`${h}\n`));
  assert.ok(at.every((i, n) => i >= 0 && (n === 0 || i > at[n - 1]!)), `order: ${at}`);
  assert.ok(text.startsWith(`TITLE\n${ne.title}\n\nDESCRIPTION\n`));
  // Description: fact + question + the one required credit, no hashtags, no "स्रोत".
  const description = text.slice(at[1]!, at[2]!);
  assert.match(description, /208 प्रजातिका/); // English digits in the text (owner, 2026-12-15)
  assert.match(description, /📷 फोटो\/भिडियो: Ninara31/);
  assert.doesNotMatch(description, /#|स्रोत/);
  // Hashtags: max 5 (2026-12-23).
  const hashtags = text.slice(at[2]!, at[3]!);
  assert.ok((hashtags.match(/#/g) ?? []).length <= 5 && (hashtags.match(/#/g) ?? []).length >= 1);
  // Sources: the saved credit + source lines and the fact web page, once each.
  const sourcesPart = text.slice(at[3]!);
  assert.match(sourcesPart, /स्रोत: DNPWC/);
  assert.match(sourcesPart, /📷 फोटो: Wikimedia Commons: Ninara31/);
  assert.equal(sourcesPart.split("https://dnpwc.gov.np/mammals").length - 1, 1);
  assert.doesNotMatch(sourcesPart, /not a url/);
  assert.doesNotMatch(text, /PINNED COMMENT/);
});

test("TEXT_HEADINGS=on without SOURCE_LINKS: headings, and the sources as one names-only line", () => {
  const text = zipTextFiles({ ...video, description: "Fact.\nSource: DNPWC" }, [{ name: "wwfnepal.org", url: "https://wwfnepal.org/a" }], { TEXT_HEADINGS: "on" })[0]!.text;
  assert.match(text, /SOURCES\nSources: DNPWC, wwfnepal\n/);
  assert.doesNotMatch(text, /https?:/);
});

test("TEXT_HEADINGS=on: pinned comment at the end, '-' for an empty part", () => {
  const text = zipTextFiles({ ...video, description: "Just a fact." }, [], { TEXT_HEADINGS: "on" })[0]!.text;
  assert.match(text, /SOURCES\n-\n\nPINNED COMMENT \(post it, then pin it\)\n💬 Did you know this\?\n$/);
});

test("TEXT_FILES=split brings back the PR #66 files; CONTENT_RULES=v2 the old -text.txt", () => {
  assert.equal(textFilesMode({}), "one");
  assert.deepEqual(zipTextFiles(video, [], { TEXT_FILES: "split" }).map((f) => f.suffix), ["-title.txt", "-description.txt", "-caption.txt", "-pinned-comment.txt"]);
  assert.deepEqual(zipTextFiles(video, [], { CONTENT_RULES: "v2" }).map((f) => f.suffix), ["-text.txt"]);
});

test("the text file is named like its video", () => {
  const name = downloadName({ createdAt: new Date("2026-12-11T01:00:00Z"), language: "en", englishTitle: "Nepal rhinos", kind: "text" });
  assert.match(name, /-en-nepal-rhinos\.txt$/);
});

test("short credits (2026-12-28): only authors whose licence asks for it, one licence once; the upload posts the same", () => {
  const saved =
    "57 years ahead.\n\n📷 फोटो: Unsplash: Ram K, Rudra D · Wikimedia Commons: Karrattul (Public domain), neiljs (CC BY 2.0), Amitbalani (CC0), S Pakhrin from DC, USA (CC BY 2.0), Westindischer Maler um 1400 (Public domain)";
  const short = "फोटो (सम्पादित): neiljs, S Pakhrin from DC, USA (CC BY 2.0), Wikimedia Commons";
  assert.equal(sourcesLine(saved, [{ url: "https://en.wikipedia.org/wiki/Calendar" }], "ne"), `स्रोत: Wikipedia · ${short}`);
  assert.equal(withRequiredCredits(saved, "ne"), `57 years ahead.\n\n${short}`);
  assert.equal(withRequiredCredits("Facts.\n\n📷 Photos: Unsplash: Ram K", "en"), "Facts.");
  assert.equal(withRequiredCredits("Facts.", "en"), "Facts.");
});
