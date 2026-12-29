# Right place in the pictures, right time in full videos (26 December 2026)

Two bugs of the full video about Muktinath.

## 1. Pictures of another place

**What went wrong.** The video opened with a photo that looks like Namche Bazaar. No thumbnail photo passed the picture
check, so a frame of that first shot was used instead, and it became all 8 thumbnails.

**Now** (`packages/video/src/right-place.ts`), when the story's subject is a known place (the list in
`packages/shared/src/map-places.ts`):

| Where | Rule |
| --- | --- |
| Every shot | A picture whose own words name another known place is not used, unless the line itself names that place. |
| Frame 1 and thumbnails | The picture's own words must name the place. |
| Pictures that do not say where they are | The picture check (AI) must fail a temple, town or valley it does not recognise as the place. |
| Whole buildings, towns and landscapes | The picture's own words must say Nepal (or a place in Nepal). Added after the Lumbini video, see below. |
| Any picture | Its words may not name another country, unless the line does. |
| No thumbnail photo passes | One more search for the place itself, then a frame that names the place. |

The place's own photos on Wikimedia Commons are read from its category, which also answers when the search is busy.
Rhinos of Chitwan are not a place: a good rhino photo often does not say where it was taken, so the strict rule is not used.

If nothing names the place, the video is still made and the log says so: `[place] ... look at it before you post`.
`ON_SUBJECT=off` turns this off together with the other subject rules (no new setting).

### What the Lumbini video showed (made 26 December, with these rules)

A temple gate in China, an old European-looking abbey and a cliff monastery still stood for Lumbini. The first rule knows
only places **in Nepal**, so "temple, china" was not "another known place", and the light picture check passed it. The two
rules marked above close that gap with plain code. Close pictures (a monk, lamps, flags) still pass without the word Nepal.

Good to know: fewer pictures pass now, so a shot may stay longer on screen or show another view of the place.

The same video had a thumbnail that read "१५ / एउटै जन्मस्थल, / देश". The big number was always drawn first. Now it stays at
its place in the sentence (`aroundNumber` in `packages/video/src/thumbstyle.ts`). Headlines that start with the number look
as before.

## 2. Scene times in videos over 90 seconds

**What went wrong.** The voice is one recording that is cut at its pauses. A cut on the wrong pause moves the pictures and
subtitles. The repair for this compared the whole recording with a second voice, but only up to 90 seconds, because
4 minutes need a table of about 500 MB.

**Now** (`warpLong` in `packages/voice/src/align.ts`) it is done in two steps: roughly for the whole recording, then exactly
near the rough answer. `REAL_WORD_TIMES=off` turns it off, as before.

Measured on real saved voices joined to 171 s (English) and 204 s (Nepali), with 9 to 11 borders moved on purpose:

| | Borders more than 0.5 s off | Worst |
| --- | --- | --- |
| Before | 9 to 11 of 45 to 55 | 2.6 s |
| After | 0 | 0.4 s |

It took about 6 to 9 seconds for each recording.

## What to check in the next full video

- Log: `[place] ... frame 1 shows ...`, `[place] ... N of M shots name ...`, `[words] scene borders repaired`.
- By eye: the first shot, the thumbnail of the video and of every short.

Not tried yet: a real video, the real photo sites, and the real picture check with its new rule.

## Soldiers and police of Nepal (2026-12-29)

A story without a known place of Nepal had no country check for its people. In a story about Nepal, a picture of soldiers or police is now
used only when the photo site's own words say Nepal, or when the line itself speaks of that other country's army. When no such picture is
found, the video shows another view of its subject. Pictures of animals and nature are not touched.
