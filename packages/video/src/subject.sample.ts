/**
 * SUBJECT RULES sample (no network, no AI): renders the tall thumbnail before / after the
 * safe-area change, and a 12-second short with the new caption-style cards (number, date, time)
 * on the spoken word, mixing a photo and a WebM clip.
 * Run: pnpm --filter @dualflow/video exec tsx src/subject.sample.ts <photo.jpg> <clip.webm> <output folder>
 */
import { copyFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { BRAND_COLORS, brandFor } from "@dualflow/shared";
import { makeJobFolder, renderThumbnail, renderVideoV2 } from "./render";
import { prepareV2 } from "./v2build";
import type { VideoWord } from "./types";

const [photo, clip, out = "."] = process.argv.slice(2);
if (!photo || !clip) throw new Error("Usage: subject.sample.ts <photo.jpg> <clip.webm> <output folder>");

function toneWav(seconds: number): Buffer {
  const rate = 24000;
  const n = rate * seconds;
  const data = Buffer.alloc(n * 2);
  for (let i = 0; i < n; i++) data.writeInt16LE(Math.round(Math.sin((2 * Math.PI * 220 * i) / rate) * 600), i * 2);
  const h = Buffer.alloc(44);
  h.write("RIFF", 0); h.writeUInt32LE(36 + data.length, 4); h.write("WAVE", 8); h.write("fmt ", 12);
  h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(rate, 24);
  h.writeUInt32LE(rate * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write("data", 36);
  h.writeUInt32LE(data.length, 40);
  return Buffer.concat([h, data]);
}
function timed(text: string, startMs: number): VideoWord[] {
  let t = startMs;
  return text.split(" ").map((w) => {
    const len = 200 + [...w].length * 40;
    const word = { text: w, startMs: t, endMs: t + len };
    t += len + 60;
    return word;
  });
}

const job = await makeJobFolder();
await copyFile(photo, path.join(job.dir, "photo.jpg"));
await copyFile(clip, path.join(job.dir, "clip.webm"));
const brand = brandFor("en");

// 1. Thumbnails: before (safe off) and after (safe on), 3 styles.
for (const style of ["cinematic", "closeup", "number"] as const) {
  for (const safe of [false, true]) {
    await renderThumbnail(
      {
        format: "SHORT",
        size: "shorts",
        language: "en",
        headline: style === "number" ? "8849 METRES HIGH" : "THE SNOW GHOST",
        style,
        media: { src: job.url("photo.jpg"), kind: "image", subjectZone: "middle" },
        brand: brand.name,
        brandTag: brand.tag,
        accent: BRAND_COLORS.marigold,
        series: { label: "NEPAL FACT #12", color: "#C8102E", ink: "#fff" },
        safe,
      },
      path.join(out, `thumb-${style}-${safe ? "after" : "before"}.jpg`),
    );
  }
}
console.log("thumbnails done");

// 2. A short with the new cards.
const lineTexts = [
  "Snow leopards live in Nepal's high mountains.",
  "Everest stands 8,849 metres above the sea.",
  "Tenzing reached the top on 29 May 1953.",
  "They stood on the summit at 11:30 AM.",
];
const words: VideoWord[] = [];
const lines: { order: number; purpose: string | null; startMs: number; endMs: number }[] = [];
let t = 300;
lineTexts.forEach((text, i) => {
  const ws = timed(text, t);
  words.push(...ws);
  lines.push({ order: i + 1, purpose: i === 0 ? "hook" : "point", startMs: ws[0]!.startMs, endMs: ws.at(-1)!.endMs });
  t = ws.at(-1)!.endMs + 250;
});
const durationMs = t + 400;
await writeFile(path.join(job.dir, "voice.wav"), toneWav(Math.ceil(durationMs / 1000)));
const props = await prepareV2({
  job,
  language: "en",
  audioFile: job.url("voice.wav"),
  durationMs,
  words,
  lines,
  shots: lines.map((l, i) => ({
    startMs: i === 0 ? 0 : l.startMs,
    endMs: lines[i + 1]?.startMs ?? durationMs,
    media: i % 2 ? { src: job.url("clip.webm"), kind: "video" as const, durationSec: 5 } : { src: job.url("photo.jpg"), kind: "image" as const },
  })),
  text: {
    hookLines: ["SNOW GHOST", "OF NEPAL"],
    hookHighlight: 0,
    topicChip: "Everest facts",
    emphasis: [],
    cards: [
      { order: 2, big: "8,849 m", small: "above the sea" },
      { order: 3, big: "29 May 1953", small: "first on top" },
      { order: 4, big: "11:30 AM", small: "on the summit" },
    ],
  },
  fallbackHook: "Snow ghost",
  brand: brand.name,
  brandTag: brand.tag,
});
console.log("cards:", JSON.stringify(props.cards.map((c) => ({ big: c.big, kind: c.kind, startMs: c.startMs }))));
console.log("card words:", ["8,849", "29", "11:30"].map((x) => words.find((w) => w.text.startsWith(x))?.startMs));
await renderVideoV2(props, path.join(out, "cards-sample.mp4"));
console.log("video done");
