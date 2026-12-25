import { test } from "node:test";
import assert from "node:assert/strict";
import { personGate, personCheckNote, withoutPerson } from "@dualflow/shared";
import { personLicenceOk, personNameMatches, pickPersonPhotos } from "./newsmedia";
import { pickHookWindows, spliceProps } from "./v2build";
import type { V2Props } from "./v2types";

/* ------------------------------------------------ person photos */

test("person photo gate: 2+ go, 1 warn, 0 stop (or warn with PERSON_NO_PHOTO=go); my pictures count", () => {
  assert.equal(personGate(2, 0, {}), "go");
  assert.equal(personGate(1, 1, {}), "go");
  assert.equal(personGate(1, 0, {}), "warn");
  assert.equal(personGate(0, 0, {}), "stop");
  assert.equal(personGate(0, 0, { PERSON_NO_PHOTO: "go" }), "warn");
  assert.match(personCheckNote({ person: "Kami Rita", photos: 0, mine: 0, gate: "stop" }), /No free photo of Kami Rita/);
  assert.equal(personCheckNote(null), "");
});

test("the person's name never goes to the stock sites; a clan name alone stays", () => {
  assert.equal(withoutPerson("Kami Rita Sherpa smiling in mountaineering gear", "Kami Rita Sherpa"), "smiling in mountaineering gear");
  assert.equal(withoutPerson("Kami Rita on summit", "Kami Rita Sherpa"), "on summit");
  assert.equal(withoutPerson("sherpa guide khumbu nepal", "Kami Rita Sherpa"), "sherpa guide khumbu nepal");
  assert.equal(withoutPerson("Balen Shah kathmandu", "Balen Shah"), "kathmandu");
  assert.equal(withoutPerson("everest base camp", ""), "everest base camp");
});

test("person file names: all name parts, except a clan name at the end of a 3-part name", () => {
  assert.ok(personNameMatches("File:Kami Rita 2019.jpg", "Kami Rita Sherpa"));
  assert.ok(personNameMatches("File:Kami Rita Sherpa at Lukla.jpg", "Kami Rita"));
  assert.ok(!personNameMatches("File:Sherpa guide.jpg", "Kami Rita Sherpa"));
  assert.ok(!personNameMatches("File:Pele.jpg", "Pele"));
});

test("person licences: CC BY / CC0 / PD; CC BY-SA only when turned on", () => {
  assert.ok(personLicenceOk("CC BY 4.0", false));
  assert.ok(personLicenceOk("CC0", false));
  assert.ok(personLicenceOk("Public domain", false));
  assert.ok(!personLicenceOk("CC BY-SA 4.0", false));
  assert.ok(personLicenceOk("CC BY-SA 4.0", true));
  assert.ok(!personLicenceOk("Fair use", true));
});

const page = (title: string, licence: string, width = 1200) => ({
  title,
  imageinfo: [{ thumburl: `https://upload/${title}`, descriptionurl: `https://commons/${title}`, width, height: 800, extmetadata: { LicenseShortName: { value: licence }, Artist: { value: "<a>Jane</a>" } } }],
});

test("pickPersonPhotos: right person, free licence, big enough, biggest first, skips ones we have", () => {
  const pages = [
    page("File:Kami Rita 2018.jpg", "CC BY 4.0", 1000),
    page("File:Kami Rita at base camp.jpg", "CC BY 2.0", 2000),
    page("File:Kami Rita tiny.jpg", "CC BY 4.0", 300), // too small
    page("File:Kami Rita sa.jpg", "CC BY-SA 4.0"), // share-alike: off
    page("File:Everest.jpg", "CC BY 4.0"), // not the person
    page("File:Kami Rita.svg", "CC BY 4.0"), // drawing
  ];
  const picks = pickPersonPhotos(pages, "Kami Rita Sherpa", { shareAlike: false, max: 4, skip: new Set(["https://commons/File:Kami Rita 2018.jpg"]) });
  assert.deepEqual(picks.map((p) => p.pageUrl), ["https://commons/File:Kami Rita at base camp.jpg"]);
  assert.equal(picks[0]!.credit, "Photo: Jane, CC BY 2.0, Wikimedia Commons");
  assert.equal(pickPersonPhotos(pages, "Kami Rita Sherpa", { shareAlike: true, max: 4 }).length, 3);
});

/* ------------------------------------------------ hook shorts */

/** 30 lines of 5 seconds each (line 1 = 0-5 s, line 2 = 5-10 s ...). */
const lines = Array.from({ length: 30 }, (_, i) => ({ order: i + 1, startMs: i * 5000, endMs: i * 5000 + 4800 }));

test("hook short: the hook line plays first, then the rest of the moment in order", () => {
  const [w] = pickHookWindows([{ hookScene: 6, firstScene: 3, lastScene: 8, hookText: "32 times on Everest" }], lines, 3, { lead: 0, tail: 0 });
  assert.ok(w);
  // Hook (line 6), then lines 3-5 (one piece), then lines 7-8 (one piece).
  assert.deepEqual(w.segments, [
    { fromMs: 25000, toMs: 29800 },
    { fromMs: 10000, toMs: 24800 },
    { fromMs: 30000, toMs: 39800 },
  ]);
  assert.equal(w.hookText, "32 times on Everest");
  assert.equal(w.durationMs, 4800 + 14800 + 9800);
});

test("hook short: a hook on the first line is a plain cut; too long moments are shortened", () => {
  const [w] = pickHookWindows([{ hookScene: 10, firstScene: 10, lastScene: 22, hookText: "x" }], lines, 3, { lead: 0, tail: 0 });
  assert.equal(w!.segments.length, 1);
  assert.ok(w!.durationMs <= 45_000);
  // Too short (under 15 s) -> skipped.
  assert.equal(pickHookWindows([{ hookScene: 2, firstScene: 2, lastScene: 3, hookText: "x" }], lines).length, 0);
});

test("hook shorts: numbers first, no hook twice, at most max, back in time order", () => {
  const moments = [
    { hookScene: 4, firstScene: 3, lastScene: 8, hookText: "no number here" },
    { hookScene: 12, firstScene: 11, lastScene: 16, hookText: "8 of 14 peaks" },
    { hookScene: 12, firstScene: 10, lastScene: 15, hookText: "same hook again" },
    { hookScene: 22, firstScene: 20, lastScene: 25, hookText: "32 summits" },
  ];
  const picked = pickHookWindows(moments, lines, 2);
  assert.deepEqual(picked.map((w) => w.hookText), ["8 of 14 peaks", "32 summits"]);
});

test("spliceProps: pictures, words and cards follow their piece; the end pill comes in the last seconds", () => {
  const full = {
    durationMs: 100_000,
    shots: [
      { startMs: 0, endMs: 10_000, media: null },
      { startMs: 10_000, endMs: 20_000, media: null },
      { startMs: 20_000, endMs: 30_000, media: null },
    ],
    words: [{ text: "a", startMs: 1000, endMs: 1500 }, { text: "b", startMs: 21_000, endMs: 21_500 }],
    cards: [{ startMs: 22_000, endMs: 25_000, big: "32", small: "", kind: "number" }],
    news: null,
    sfx: [{ atMs: 0, src: "hit.wav", volume: 1 }],
    hook: { lines: ["old"], highlight: 0 },
    follow: { atMs: 40_000, text: "Subscribe" },
    wide: true,
    chapters: [{ startMs: 0, n: 1, title: "x" }],
    payoffPop: { atMs: 50_000, text: "x" },
  } as unknown as V2Props;
  const out = spliceProps(full, [{ fromMs: 20_000, toMs: 30_000 }, { fromMs: 0, toMs: 10_000 }], { audioFile: "a.wav", hookLines: ["32 times", "on Everest"], endText: "Full video on our channel" });
  assert.equal(out.durationMs, 20_000);
  assert.deepEqual(out.shots.map((s) => [s.startMs, s.endMs]), [[0, 10_000], [10_000, 20_000]]);
  assert.deepEqual(out.words.map((w) => [w.text, w.startMs]), [["b", 1000], ["a", 11_000]]);
  assert.deepEqual(out.cards.map((c) => [c.startMs, c.endMs]), [[2850, 5000]]);
  assert.deepEqual(out.follow, { atMs: 16_500, text: "Full video on our channel" });
  assert.deepEqual(out.hook, { lines: ["32 times", "on Everest"], highlight: 1 });
  assert.equal(out.wide, false);
  assert.deepEqual(out.chapters, []);
  assert.equal(out.payoffPop, null);
  assert.equal(out.sfx[0]!.atMs, 0);
});
