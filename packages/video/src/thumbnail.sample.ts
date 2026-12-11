/**
 * Thumbnail samples: the 5 styles, English + Nepali, in the 2 shapes we use (20 pictures):
 * short 1080x1920 and full 1280x720 (owner rule 2026-12-02: one thumbnail per video, its own shape).
 * THUMB_TEXT=big draws the old big text; otherwise the SMALL TEXT look (2026-12-11).
 * SAMPLE_PHOTOS=<folder> uses <style>.jpg from that folder instead of searching (offline check).
 * Real photos come from Pixabay / Pexels (free keys) and pass the Gemini picture check when
 * GEMINI_API_KEY is set. No keys: drawn without a photo (to check the layout only).
 * Run: pnpm --filter @dualflow/video exec tsx src/thumbnail.sample.ts <output folder>
 */
import { copyFile, mkdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { BRAND_COLORS, brandFor } from "@dualflow/shared";
import { closeRenderer, makeJobFolder, renderThumbnail } from "./render";
import { findPhoto } from "./stock";
import type { ThumbnailStyle } from "./thumbstyle";

const out = process.argv[2] ?? "thumbnail-samples";

const SAMPLES: { style: ThumbnailStyle; query: string; topic: string; en: string; ne: string; ep: number }[] = [
  { style: "cinematic", query: "nepal flag waving", topic: "Nepal's national flag", en: "Nepal's flag is UNIQUE", ne: "नेपालको झन्डा अनौठो", ep: 12 },
  { style: "number", query: "mount everest summit", topic: "Mount Everest", en: "3 hidden secrets", ne: "सगरमाथाका ३ रहस्य", ep: 3 },
  { style: "question", query: "bhaktapur temple", topic: "Temples of Bhaktapur, Nepal", en: "Who built this?", ne: "यो कसले बनायो?", ep: 4 },
  { style: "map", query: "boudhanath stupa", topic: "Places only found in Nepal", en: "Only in Nepal!", ne: "नेपालमा मात्र!", ep: 5 },
  { style: "closeup", query: "nepal festival mask", topic: "Nepali festival masks", en: "You didn't know!", ne: "थाहा थिएन होला!", ep: 7 },
];
const compact = (process.env.THUMB_TEXT ?? "").trim().toLowerCase() !== "big";
const localPhotos = process.env.SAMPLE_PHOTOS;

const NE_DIGITS = "०१२३४५६७८९";
const neNum = (n: number) => String(n).replace(/[0-9]/g, (d) => NE_DIGITS[Number(d)]!);

await mkdir(out, { recursive: true });
const job = await makeJobFolder();
const used = new Set<number>();
for (const s of SAMPLES) {
  const check = { mustShow: s.query, topic: s.topic };
  let wide: { file: string; sourceUrl?: string } | null;
  let tall: typeof wide;
  if (localPhotos && existsSync(path.join(localPhotos, `${s.style}.jpg`))) {
    await copyFile(path.join(localPhotos, `${s.style}.jpg`), path.join(job.dir, `${s.style}.jpg`));
    wide = tall = { file: `${s.style}.jpg`, sourceUrl: "local" };
  } else {
    wide = await findPhoto(s.query, false, job.dir, `${s.style}-wide`, used, check);
    tall = await findPhoto(s.query, true, job.dir, `${s.style}-tall`, used, check);
  }
  console.log(`${s.style}: wide photo ${wide?.sourceUrl ?? "none"}, tall photo ${tall?.sourceUrl ?? "none"}`);
  for (const language of ["en", "ne"] as const) {
    const b = brandFor(language);
    for (const size of ["youtube", "shorts"] as const) {
      const photo = size === "youtube" ? (wide ?? tall) : (tall ?? wide);
      await renderThumbnail(
        {
          format: size === "youtube" ? "LONG" : "SHORT",
          size,
          language,
          style: s.style,
          headline: s[language],
          media: photo ? { src: job.url(photo.file), kind: "image" } : null,
          brand: b.name,
          brandTag: b.tag,
          accent: BRAND_COLORS.marigold,
          compact,
          series: {
            label: language === "ne" ? `नेपाल तथ्य #${neNum(s.ep)}` : `Nepal Fact #${s.ep}`,
            color: BRAND_COLORS.crimson,
            ink: "#fff",
          },
        },
        path.join(out, `${s.style}-${language}-${size}.jpg`),
      );
    }
  }
}
await job.remove();
await closeRenderer();
console.log("done");
process.exit(0);
