# When the AI is busy, the video rests and then continues

**Why:** on the night of 14-15 Dec 2026, Google's Gemini answered "503 busy" at 1:35 AM Nepal.
The research step's 3 quick tries came only 10-20 seconds apart, all failed, and the night's
second video was lost. The failed story also used one of the 2 places of the day, so nothing
made it again.

## What happens now

1. A step fails because the AI is **busy** (503, overloaded, no answer in time, network drop,
   per-minute limit). It still gets its 3 quick tries.
2. If all 3 fail, the step **rests for 30 minutes**. The story stays "being made", and the
   dashboard shows: *Resting: the AI was busy ... Continuing from the research step at 2:07 AM.*
3. After the rest, it runs again with 3 new tries, **from the same step**. Finished steps
   (research, script, voice ...) are not done again.
4. This repeats for up to **12 hours** after the story was made. After that, it fails like before.

Who starts it again after the rest:
- the same GitHub run waits for it when the run still has time left (free on a public repo),
- otherwise the dashboard's backup timer starts **"Continue a rested video (backup timer)"**,
  day or night. That run adds **no** new story.
- the 2:15 PM catch-up run also finishes it.

A resting story does **not** stop the night's other video from being added.

## Daily count (2 a day)

A story that really **fails** gives its place back, so the backup timer can make a new one that
night. At most **2** failed stories a day are given back, so a broken key cannot make and fail
stories all night and use up the free Gemini requests. Deleted stories still count, as before.

## Switches (GitHub > Settings > Secrets and variables > Actions > Variables)

| Variable | Default | Meaning |
|---|---|---|
| `RESUME_AFTER_MINUTES` | 30 | Rest this long. `0` = off: busy errors fail like before. |
| `RESUME_FOR_HOURS` | 12 | Stop trying this many hours after the story was made. |
| `FAILED_REPLACED_PER_DAY` | 2 | Failed stories that give their place back each day. `0` = never (old way). |

Errors that retrying can never fix (wrong key, bad request, no Claude credit) and the free
**daily** Gemini limit (it waits for the reset by itself) are not "busy" and work as before.
