# Nepali only, English on hold

Since 31 December 2026 every new story gets **only a Nepali video**: night shorts, Generate now, your own ideas, news videos and full videos.

## Turn English on again

Dashboard, **Ideas & auto mode**, the switch **English is on hold**. Press it. From the next story on, there are two videos again.
Press it once more to pause English again. Nothing else has to be changed.

## What stays while English is on hold

- The English channels, voices and settings.
- All English videos that are already made. They still wait on Ready to upload.
- The English text in every script. The Scripts page still needs both texts, so a script made today can be used later too.

## Good to know

- Remake makes only the Nepali video again while English is on hold. A story that has only an English video can still be made again.
- **Retry** on an old failed story makes the videos that story already had, also the English one.
- A story made while English is on hold does not get an English video by itself later.
- One full video in other languages: Run workflow on GitHub, "Full video: languages", for example `ne,en`.

## How it works

The choice is saved in the database (`AppSetting`, `video.languages`). Nothing saved = Nepali only.
All places that make a story ask `videoLanguages()` in `packages/queue/src/languages.ts`.

## Full videos: at most 2 a month

Before, one full video was made every week. Now the Thursday-night timer makes one only when the last full video is about two
weeks old and this month has fewer than 2. A full video you start yourself counts too, so your own topics go first.
**Generate now** and **Make video** still work at any time. The rule: `packages/queue/src/full-schedule.ts`.
