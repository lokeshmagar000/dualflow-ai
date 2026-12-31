import assert from "node:assert/strict";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { keepClearOf, prepareV2 } from "./v2build";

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
