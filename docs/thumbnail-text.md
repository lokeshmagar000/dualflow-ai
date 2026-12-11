# Thumbnail text size (2026-12-11)

The owner found that the thumbnail words covered most of the photo. Since 2026-12-11 every new
thumbnail uses **SMALL TEXT**:

- The headline is about 35% smaller (max 112 px wide / 150 px tall, before 175 / 230) and sits low
  on the text side, so the photo stays clearly visible.
- The photo gets more room (wide: 74% of the width, tall: the top 74%) and the dark shade behind
  the words is lighter.
- Number style: just the number in yellow, left of the words. No red box.
- Nepali headline: Noto Sans Devanagari ExtraBold with a thinner outline and taller line height,
  so conjuncts (क्ष, त्र, न्ड) and matras stay clean. English keeps Anton.

All 5 styles (cinematic, number, question, map, closeup) and both shapes (short 9:16, full 16:9)
use it. SUBJECT_RULES' safe area for tall thumbnails is kept.

## Go back to the old look

GitHub → Settings → Secrets and variables → Actions → Variables → add `THUMB_TEXT` = `big`.
Delete the variable to use small text again.

## Check samples

Actions → "Style sample" → what = `thumbnails` renders the 5 styles in NE + EN, both shapes.
Locally, without stock keys: `SAMPLE_PHOTOS=<folder with cinematic.jpg, number.jpg, ...> pnpm --filter @dualflow/video exec tsx src/thumbnail.sample.ts out`.
