# Voice, music and subtitles that fit the story (2026-12-25)

**Why:** every video had the same lively voice and the same 9.6 s tune, and subtitle times were guessed from the number of letters.
The owner listened to samples and chose the new voice and the mood music. Cost: $0, and no extra Gemini request.

| What | Before | Now |
| --- | --- | --- |
| Mood | One for all videos | The research request names one: mystery, pride, wonder, calm, tension or sad. No answer = guessed from the topic words. |
| Voice | Gemini 3.1, one style | Gemini 3.8 Lite with a style for the mood, then 3.8, then 3.1 and 2.5 as before, then Edge (English only; a Nepali video waits for the next free voices) |
| Voice sound | As it comes | A little less rumble, clearer consonants, more even loudness. Same length and loudness. |
| Music | One 9.6 s loop, nearly mono | Made by code for the mood, stereo, another tune for each story |
| Subtitle times | Guessed from letters | Edge (free) reads the same text and gives real word times; they are moved to the Gemini voice by comparing the sound |

News and politics videos keep their voice and music; only their subtitle times change.

## Good to know

- The 3.8 voices read **everything** in the text aloud, also "Read this like...". So the style is sent apart (Interactions API, `speech_metadata`).
  A recording with a length that cannot be right is not used, and the next model is asked.
- Free limit, from Google's own answers: 10 requests a day for each 3.8 model. One short in one language = 1 request. Reset: 1:45 PM Nepal time.
- A full video needs a few requests. If a limit ends in the middle, its last part is read by the next model with the same voice name, so it can sound a little different.
- If Edge does not answer in 90 s, or a scene does not match well, the guessed times stay. The video never stops for this.

## Measured

- English, new times against another aligner (PocketSphinx): middle error 0.04 s, 1 of 67 words over 0.2 s. The guessed times were 0.14-0.16 s off the new ones, about 4 of 10 words over 0.2 s.
- Nepali: two different Edge voices give the same times (middle difference 0.01-0.02 s). The guessed times were 0.15-0.24 s off. There is no independent check for Nepali.
- Real run on GitHub (voice, sound, word times, pace): Nepali with 3.8 Lite, English with 3.8 because Lite's 10 requests were used up. 5-9 s each.

## Look in the log

`[mood] ne: mystery`, `[words] real word times in 5 of 5 scenes`, and `[voice] ... Trying the next voice model.` when a limit is used up.

When a scene was cut at the wrong pause (seen with "8,848.86 meters" in English), the whole recording is compared and the cut is moved. The log says `[words] scene borders repaired: 9.1 -> 12.4 s`.

## Off switches (GitHub Actions variables)

`STORY_MOOD=off` = the old voice and music. `REAL_WORD_TIMES=off` = the guessed subtitle times.

Code: `story-mood.ts` (packages/shared), `gemini.ts`, `align.ts`, `pace.ts` (packages/voice), `mood-music.ts` (packages/video).
