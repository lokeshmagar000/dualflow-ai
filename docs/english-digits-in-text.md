# English digits in the posted text (2026-12-15)

**Owner's rule:** the Nepali channel's **video** keeps Nepali numbers (०-९): on-screen text, subtitles,
voice and the thumbnail. The **text you post** uses English numbers (0-9):

| Where | Digits |
|---|---|
| Title, description, hashtags | 0-9 |
| Series number in the title ("नेपाल फ्याक्ट #13") | 0-9 |
| Pinned comment, Ready page Copy boxes, the one `.txt` in the zip, TikTok caption, automatic uploads | 0-9 |
| Video: on-screen text, subtitles, voice, series pill | ०-९ (unchanged) |
| Thumbnail (incl. the series badge) | ०-९ (unchanged) |

This is the default. There is no button in Settings.

## How it works

- `textDigits()` / `postTextDigits()` in `packages/shared/src/growth.ts` change ०-९ to 0-9. English text is not touched.
- The worker saves new titles, descriptions and hashtags with 0-9.
- The dashboard (Ready page, zip, text download) and the upload step also change them when they read
  the database, so **videos made before this change** get 0-9 too.
- The number check of the video (QC, PR #66) reads the voice lines, not the title, so it is not affected.

## Switch back to the old way

Set `TEXT_DIGITS=nepali` as a GitHub Actions variable (worker) **and** as an environment variable on
Vercel (dashboard). Remove it to go back to English digits.
