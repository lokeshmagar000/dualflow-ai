/**
 * Thumbnail samples: the 5 styles, English + Nepali, in all 3 sizes (30 pictures).
 * Real photos come from Pixabay / Pexels (free keys) and pass the Gemini picture check when
 * GEMINI_API_KEY is set. No keys: drawn without a photo (to check the layout only).
 * Run: pnpm --filter @dualflow/video exec tsx src/thumbnail.sample.ts <output folder>
 */
import { mkdir } from "node:fs/promises";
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

const NE_DIGITS = "०१२३४५६७८९";
const neNum = (n: number) => String(n).replace(/[0-9]/g, (d) => NE_DIGITS[Number(d)]!);

await mkdir(out, { recursive: true });
const job = await makeJobFolder();
const used = new Set<number>();
for (const s of SAMPLES) {
  const check = { mustShow: s.query, topic: s.topic };
  const wide = await findPhoto(s.query, false, job.dir, `${s.style}-wide`, used, check);
  const tall = await findPhoto(s.query, true, job.dir, `${s.style}-tall`, used, check);
  console.log(`${s.style}: wide photo ${wide?.sourceUrl ?? "none"}, tall photo ${tall?.sourceUrl ?? "none"}`);
  for (const language of ["en", "ne"] as const) {
    const b = brandFor(language);
    for (const size of ["youtube", "shorts", "feed"] as const) {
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
