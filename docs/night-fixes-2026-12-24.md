# Fixes after the night of 24 December 2026

What we saw in the 4 videos of that night, and what changed.

| Seen | Cause | Fix | Where |
|---|---|---|---|
| Shorts of 20, 21, 25 and 37 s (wanted: 25-30) | One Gemini voice speaks about 1.85 words a second, the other about 2.2, so a word limit alone cannot work | New word limits, then the finished voice is made up to 15% faster or 6% slower. Subtitles and scenes move with it | `RETENTION_MIN/MAX_WORDS`, `packages/voice/src/pace.ts` |
| Elephant thumbnail looked like an African elephant | The thumbnail did pass the same picture check, but the check had no rule about the species | Species and Himalaya rule in the check. Photos whose own tags name another country are dropped first. If the check does not answer, only a photo tagged Nepal is used | `checkPictures`, `fromAnotherPlace` |
| Title "15 minutes ahead of India" without Nepal | No rule asked for it | Titles with Nepal win; else "Nepal: " goes in front when it fits in 50 characters | `titleWithNepal` |
| Title and thumbnail said 500, the count in the video was 227 | An unconfirmed number (fixed in PR #95) and no check that the texts agree | The number of the title and thumbnail must be said by the voice | `agreeNumbers` |
| "UTC PLUS 5 HOURS" | The big text was cut to 4 words | A text with a number is shown whole (up to 8 words) or not at all | `wholeValue` |

Free AI requests: no new kind of request. The "too short" retry (at most 1 per script, only when 5 requests are left) can
happen more often, because the minimum is higher.

## Off switches (GitHub repository variables)

`VOICE_PACE=off`, `TITLE_RULES=v1` (titles and number agreement), `ON_SUBJECT=off` (picture tags and species rules).

## What to check on the next night

- Log: `[voice] pace x1.08: 32.1 s -> 29.7 s`. A voice at the 1.15 limit can still be a little over 30 s.
- The voice sounds natural, and the subtitles match it.
- `[title]` lines contain Nepal; `[numbers] ... has a number the video does not say` is rare.
