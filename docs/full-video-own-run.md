# A full video gets its own run (25 December 2026)

**What happened:** the weekly full video (Muktinath) waited for a free Gemini limit. A normal run took it later. A normal run has 95 minutes and makes two videos at the same time, so it was stopped twice in the middle. While it waited, the night run did not add the two shorts either ("The new one waits for the next run").

| | Before | Now |
| --- | --- | --- |
| Normal run (night, catch-up, Generate now) | Took every waiting step, also a full video's | Leaves the full video alone |
| The two shorts of the night | Waited for the full video | Are made |
| A stopped full video | Stopped again and again | The backup timer starts "Full video - resume" (300 minutes, one language at a time) |

The backup timer starts it between 2 AM and 8 PM Nepal, after both shorts are there, when no other run is going, at most once in 6 hours.

By hand: Actions, Pipeline, Run workflow, write `resume` in the full video box.

Code: `fullVideosInQueue`, `claimNext({ skipFull })` (packages/queue), `FULL_VIDEO_STEPS` (pipeline.yml, set by the workflow itself), `fullResumeTick` (apps/api/src/backup-timer.ts).
