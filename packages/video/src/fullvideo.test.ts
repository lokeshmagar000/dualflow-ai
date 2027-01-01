import assert from "node:assert/strict";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { freeForPill, keepClearOf, prepareV2 } from "./v2build";

/** 20 lines of 5 seconds each (line 1 = 0-5 s, line 2 = 5-10 s ...). */
const lines = Array.from({ length: 20 }, (_, i) => ({ order: i + 1, purpose: i === 0 ? "hook" : "point", startMs: i * 5000, endMs: i * 5000 + 4800 }));

test("full video: cards move out of the way of a chapter title", () => {
  const out = keepClearOf(
    [
      { startMs: 1000, endMs: 4000 }, // starts in the title: moved to 3300, still 700 ms -> dropped
      { startMs: 2000, endMs: 9000 }, // moved to 3300
      { startMs: 5000, endMs: 7000 }, // untouched
    ],
    [{ startMs: 0, endMs: 3300 }],
  );
  assert.deepEqual(out, [{ startMs: 3300, endMs: 9000 }, { startMs: 5000, endMs: 7000 }]);
});

test("full video: wide props with chapters and a subscribe pill", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "full-"));
  const words = lines.flatMap((l) => [{ text: `w${l.order}`, startMs: l.startMs + 100, endMs: l.startMs + 900 }]);
  const full = await prepareV2({
    job: { dir, url: (n) => `http://x/${n}` },
    language: "en",
    audioFile: "http://x/voice.wav",
    durationMs: 100_000,
    words,
    lines,
    shots: lines.map((l) => ({ startMs: l.startMs, endMs: l.endMs, media: null })),
    text: { hookLines: ["Why Delhi?"], topicChip: "India visit", cards: [{ order: 6, kind: "number", big: "19", small: "agreements" }] },
    fallbackHook: "x",
    brand: "Namaste Facts",
    brandTag: "",
    wide: true,
    chapters: [{ order: 5, title: "What was signed" }, { order: 1, title: "On the hook: never shown" }],
    maxCards: 8,
    follow: { atMs: 40_000, text: "Subscribe for more" },
  });
  assert.equal(full.wide, true);
  assert.deepEqual(full.chapters, [{ title: "What was signed", startMs: 20000, n: 1 }]);
  assert.deepEqual(full.follow, { atMs: 40_000, text: "Subscribe for more" });
  assert.equal(full.cards.length, 1);
});

test("full video: the subscribe pill waits for a free line", () => {
  const pill = { atMs: 40_000, text: "x" };
  assert.deepEqual(freeForPill(pill, lines, [], 100_000), pill);
  // A chapter title on line 9 (40 s) and a card on line 10 (45 s): line 11 is free.
  assert.equal(freeForPill(pill, lines, [{ startMs: 40_000, endMs: 43_300 }, { startMs: 46_000, endMs: 49_000 }], 100_000)?.atMs, 50_000);
  assert.equal(freeForPill(pill, lines, [{ startMs: 0, endMs: 100_000 }], 100_000), null);
});

test("full video: the answer comes as big text on the payoff line, and graphics show Nepali digits", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "full-"));
  const make = (purpose: string, cards: { order: number; big: string; small: string }[] = []) =>
    prepareV2({
      job: { dir, url: (n) => `http://x/${n}` },
      language: "ne",
      audioFile: "http://x/voice.wav",
      durationMs: 100_000,
      words: lines.map((l) => ({ text: "शब्द", startMs: l.startMs + 100, endMs: l.startMs + 900 })),
      lines: lines.map((l) => (l.order === 18 ? { ...l, purpose } : l)),
      shots: lines.map((l) => ({ startMs: l.startMs, endMs: l.endMs, media: null })),
      text: { hookLines: ["हुक"], payoffText: "पानी साँच्ने ठाउँ", cards },
      fallbackHook: "x",
      brand: "x",
      brandTag: "",
      news: { label: "", date: "", plain: true, cards: [{ order: 7, kind: "timeline", title: "2 वर्ष", by: "", date: "", from: "", to: "", flags: [], points: [{ when: "1982", label: "सुरु" }, { when: "1993", label: "बाढी" }], photo: null }] },
      wide: true,
      chapters: [{ order: 9, title: "भाग" }],
      maxCards: 8,
      follow: { atMs: 40_000, text: "x" },
    } as Parameters<typeof prepareV2>[0]);
  const full = await make("payoff");
  assert.deepEqual(full.payoffPop, { atMs: 85_100, text: "पानी साँच्ने ठाउँ" });
  assert.equal(full.follow?.atMs, 45_000, "line 9 has the chapter title");
  assert.deepEqual(full.news?.cards[0]?.points.map((p) => p.when), ["१९८२", "१९९३"]);
  assert.equal(full.news?.cards[0]?.title, "२ वर्ष");
  assert.equal((await make("point")).payoffPop, null, "no payoff line = no big text");
  assert.equal((await make("payoff", [{ order: 18, big: "5", small: "" }])).payoffPop, null, "never on top of a card");
});
