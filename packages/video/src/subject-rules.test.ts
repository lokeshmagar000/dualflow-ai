/**
 * SUBJECT RULES (2026-12-07): cards on the spoken word, dates / times found by themselves,
 * Wikimedia Commons videos, and the plain helpers in @dualflow/shared. No network, no AI.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { clipShare, namedQueries, subjectCheckRule, subjectRules, wantClipNext } from "@dualflow/shared";
import { cardKindAuto, cardSpokenAt } from "./v2build";
import { COMMONS_ID_OFFSET, commonsVideoCandidates, pickDerivative, type CommonsVideoPage } from "./freephotos";

test("switch: SUBJECT_RULES=off (or classic) turns it off, anything else is on", () => {
  assert.equal(subjectRules({}), "on");
  assert.equal(subjectRules({ SUBJECT_RULES: "OFF" }), "off");
  assert.equal(subjectRules({ SUBJECT_RULES: "classic" }), "off");
  assert.equal(subjectRules({ SUBJECT_RULES: "on" }), "on");
});

test("the card starts when the voice says the number, not when the line starts", () => {
  const line = { startMs: 3000, endMs: 7000 };
  const words = [
    { text: "Everest", startMs: 3000, endMs: 3500 },
    { text: "is", startMs: 3500, endMs: 3700 },
    { text: "8,849", startMs: 4200, endMs: 4900 },
    { text: "metres", startMs: 4900, endMs: 5400 },
  ];
  assert.equal(cardSpokenAt("8,849 m", words, line), 4200);
  // Nepali digits in the card and the narration.
  const ne = [
    { text: "सगरमाथा", startMs: 3000, endMs: 3600 },
    { text: "८८४९", startMs: 5000, endMs: 5600 },
  ];
  assert.equal(cardSpokenAt("८,८४९ मिटर", ne, line), 5000);
  // A date said with the month first.
  const date = [
    { text: "On", startMs: 3000, endMs: 3200 },
    { text: "May", startMs: 3300, endMs: 3600 },
    { text: "29,", startMs: 3600, endMs: 3900 },
  ];
  assert.equal(cardSpokenAt("29 May 1953", date, line), 3600);
  // Never said: undefined (old timing is kept).
  assert.equal(cardSpokenAt("752", words, line), undefined);
});

test("dates and clock times are found even when the script did not mark them", () => {
  assert.equal(cardKindAuto("29 May 1953"), "date");
  assert.equal(cardKindAuto("जेठ १५"), "date");
  assert.equal(cardKindAuto("१६ डिसेम्बर १९६२"), "date");
  assert.equal(cardKindAuto("4 PM"), "time");
  assert.equal(cardKindAuto("बिहान ४ बजे"), "time");
  assert.equal(cardKindAuto("10:30"), "time");
  assert.equal(cardKindAuto("1953"), "year");
  assert.equal(cardKindAuto("8,849 m"), "number");
  assert.equal(cardKindAuto("752 rhinos"), "number");
  // The script's own kind always wins.
  assert.equal(cardKindAuto("29 May 1953", "number"), "number");
});

test("never 3 photos in a row: the next shot wants a clip after 2 photos", () => {
  assert.equal(wantClipNext([]), false);
  assert.equal(wantClipNext(["image"]), false);
  assert.equal(wantClipNext(["video", "image"]), false);
  assert.equal(wantClipNext(["video", "image", "image"]), true);
  assert.equal(wantClipNext(["image", null]), true);
  assert.equal(Math.round(clipShare(["video", "image", "image", null]) * 100), 33);
});

test("a named place is searched by its exact name first, then a similar Nepal picture", () => {
  assert.deepEqual(namedQueries("Kali Gandaki river", ["river gorge"], "himalayan river gorge nepal", true), [
    "Kali Gandaki river Nepal",
    "Kali Gandaki river",
    "river gorge",
    "himalayan river gorge nepal",
  ]);
  assert.deepEqual(namedQueries("Rara Lake Nepal", [], "", true), ["Rara Lake Nepal"]);
});

test("the picture check is told the place and the people", () => {
  const rule = subjectCheckRule("Khumbu region, Nepal", "Sherpa people of Nepal");
  assert.match(rule, /Khumbu region, Nepal/);
  assert.match(rule, /FAIL foreigners/);
  assert.equal(subjectCheckRule("", ""), "");
});

const page = (over: Partial<NonNullable<CommonsVideoPage["videoinfo"]>[number]> = {}, licence = "CC BY 4.0"): CommonsVideoPage => ({
  pageid: 42,
  title: "File:Phewa Lake Pokhara Nepal.webm",
  videoinfo: [
    {
      width: 1920,
      height: 1080,
      duration: 20,
      mediatype: "VIDEO",
      thumburl: "https://thumb.wikimedia.org/x/500px-Phewa.webm.jpg",
      descriptionurl: "https://commons.wikimedia.org/wiki/File:Phewa_Lake_Pokhara_Nepal.webm",
      extmetadata: { LicenseShortName: { value: licence }, Artist: { value: "<a>Ram</a>" }, Categories: { value: "Phewa Lake|Videos from Nepal" } },
      derivatives: [
        { src: "https://upload.wikimedia.org/t/Phewa.webm.240p.vp9.webm", type: 'video/webm; codecs="vp9, opus"', transcodekey: "240p.vp9.webm", width: 426, height: 240 },
        { src: "https://upload.wikimedia.org/t/Phewa.webm.360p.mpeg4.mov", type: 'video/quicktime; codecs="mp4v"', transcodekey: "360p.mpeg4.mov", width: 640, height: 360 },
        { src: "https://upload.wikimedia.org/t/Phewa.webm.720p.vp9.webm", type: 'video/webm; codecs="vp9, opus"', transcodekey: "720p.vp9.webm", width: 1280, height: 720 },
        { src: "https://upload.wikimedia.org/t/Phewa.webm.1080p.vp9.webm", type: 'video/webm; codecs="vp9, opus"', transcodekey: "1080p.vp9.webm", width: 1920, height: 1080 },
        { src: "https://upload.wikimedia.org/t/Phewa.webm.2160p.vp9.webm", type: 'video/webm; codecs="vp9, opus"', transcodekey: "2160p.vp9.webm", width: 3840, height: 2160 },
      ],
      ...over,
    },
  ],
});

test("Commons videos: free licence only, the 1080p WebM copy, a credit line", () => {
  const [c] = commonsVideoCandidates([page()], true);
  assert.ok(c);
  assert.equal(c.kind, "video");
  assert.equal(c.id, COMMONS_ID_OFFSET + 42);
  assert.match(c.downloadUrl, /1080p\.vp9\.webm$/);
  assert.equal(c.rightShape, false); // landscape clip in a tall short
  assert.match(c.credit, /^Video: Ram, CC BY 4\.0, Wikimedia Commons$/);
  assert.match(c.tags, /Videos from Nepal/);
  // Share-alike, too short and too long videos are skipped.
  assert.equal(commonsVideoCandidates([page({}, "CC BY-SA 4.0")], true).length, 0);
  assert.equal(commonsVideoCandidates([page({ duration: 2 })], true).length, 0);
  assert.equal(commonsVideoCandidates([page({ duration: 600 })], true).length, 0);
  // No usable copy (only a small one): skipped.
  assert.equal(pickDerivative([{ src: "a.webm", type: "video/webm; vp9", width: 426, height: 240 }]), undefined);
});

test("Commons calls wait their turn and retry once after a 429", async () => {
  const { commonsGet } = await import("./freephotos");
  const realFetch = globalThis.fetch;
  const seen: { url: string; at: number }[] = [];
  let first = true;
  globalThis.fetch = (async (url: string) => {
    seen.push({ url, at: Date.now() });
    if (url.endsWith("a") && first) {
      first = false;
      return new Response("", { status: 429, headers: { "retry-after": "0" } });
    }
    return new Response("{}", { status: 200 });
  }) as typeof fetch;
  try {
    const [a, b] = await Promise.all([commonsGet("https://x/a", 50), commonsGet("https://x/b", 50)]);
    assert.equal(a.status, 200); // retried after the 429
    assert.equal(b.status, 200);
    assert.deepEqual(seen.map((s) => s.url), ["https://x/a", "https://x/a", "https://x/b"]); // one at a time, in order
    assert.ok(seen[2]!.at - seen[1]!.at >= 45); // the gap between calls
  } finally {
    globalThis.fetch = realFetch;
  }
});
