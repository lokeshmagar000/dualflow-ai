# Subject rules: videos that follow their subject

Added on 2026-12-07 after the owner's feedback. It is **on by default**.
To go back to the old behaviour, add this GitHub Actions variable:

`SUBJECT_RULES` = `off`

(Settings → Secrets and variables → Actions → Variables → New repository variable.)

## What changes

| Part | Before | Now |
|---|---|---|
| **A. Thumbnail photo** | Could be the same photo as in the video. | Never a photo the video uses. Each short cut from a full video gets its own photo. |
| **A. Tall thumbnail (9:16)** | Logo, photo top and series ribbon sat in the top/bottom 240 px, which Instagram, TikTok and Facebook profile grids cut off (they show only the middle 3:4). | Logo, photo subject, words and ribbon stay inside the middle 1080×1440. The photo is aimed at where the picture check saw the subject, so heads and peaks are not cut. |
| **B. Pictures** | The picture check knew only the topic. | Research also writes the **place** (e.g. "Khumbu region, Nepal") and the **people** (e.g. "Sherpa people of Nepal"). The picture check fails other countries and foreigners. A line that **names** one real thing ("Kali Gandaki river") searches that exact name first, then a similar picture from the same country. |
| **C. Number / date / time cards** | Appeared when the line started (before the voice said the number), in a dark box. | Appear the moment the voice says the number. New caption-style look: yellow digits with a black outline roll into place like a car meter, a yellow line draws under them, no box. Dates flip a calendar, times turn a clock, even when the script did not mark them. |
| **D. Moving clips** | Photos tagged Nepal could win every time, so videos were mostly photos. | Never 3 photos in a row when a checked clip exists. Wikimedia Commons **videos** are searched too (free licences only: CC0, public domain, CC BY; share-alike is skipped). The log says "moving clips: N% of shots". |
| **E. Titles** | (V3 rule only.) | The writer is told to name the subject and keep the big number. |

## Files

- `packages/shared/src/subject-rules.ts`: the switch and small helpers.
- `packages/video/src/remotion/CaptionCard.tsx`: the new card look.
- `packages/video/src/v2build.ts`: `cardSpokenAt`, `cardKindAuto`.
- `packages/video/src/freephotos.ts`: `searchCommonsVideos`.
- `packages/video/src/stock.ts`: clip preference in `findCheckedMedia`, subject zone in `findPhoto`.
- `packages/video/src/remotion/Thumbnail.tsx`: `safe` layout.
- `apps/worker/src/steps/index.ts`: everything wired together.
- `packages/video/src/subject.sample.ts`: renders before/after thumbnails and a card sample offline.

## Costs

Still free. A line that names a thing can use one extra picture check (Gemini free tier), and wanting a clip can check one extra batch. Commons needs no key.
