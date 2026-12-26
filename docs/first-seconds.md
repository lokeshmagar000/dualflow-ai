# The first 8 seconds (2026-12-22)

**Why:** in YouTube Studio, 5 of 5 English Shorts we checked lost the most viewers between 0:04 and 0:08, right after
the hook. At that moment our own code drew one text on top of another in 3 of 5 recent videos ("GIANT GRASS" over "91 cm").
We think this pushes viewers away, but it is not proven yet: compare "stayed to watch" and the retention line after about 10 videos.

| What | Before | Now |
| --- | --- | --- |
| Pop text and number card | The code only looked at cards that START near 4 s. A card from 2.7 s was still on screen. | The pop text never shows while any card is on screen (the zoom stays). |
| Pop text words | Any words from the AI, always at 4.0 s | Only words the voice says between 3 and 7 s, at the moment they are spoken. Not spoken = a key word, else zoom only. |
| Follow pill | At 40% of the video (about 0:09), before the payoff | In the last 2.6 seconds |
| Scene 2 | "Never repeat the hook" only | Its first sentence is at most 9 words and must add a reason, a contrast, a danger or an action |

Only V3 shorts change. Full videos, news videos and shorts cut from a full video stay the same.
No extra Gemini request is used.

Code: `planSpokenBeat` and `prepareV2` (packages/video/src/v2build.ts), `SECOND_LINE_RULES` (packages/ai/src/script.ts).

## Off switch

`FIRST_SECONDS=off` (GitHub Actions variable) = everything above as before. `RETENTION_RULES=off` turns it off too.

Also fixed (no switch): a Nepali unit on a number card ("९१ सेमी") was cut into single characters and showed dotted circles.
