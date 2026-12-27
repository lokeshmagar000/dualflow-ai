# A hook is a sentence, not a label (2026-12-27)

From the reach check of 27 December. The hook check passed any number in the first 4 words, so
"1979 UNESCO Swayambhunath Stupa" counted as a strong hook and even beat a real sentence.

| Hook | Before | Now |
| --- | --- | --- |
| Only a year ("1979 UNESCO ...") | passes | fault: a year is a date, not a surprise |
| Number + name ("108 Muktinath water spouts") | passes | fault: a label, not a sentence |
| "9% of Earth's birds live here." | passes | passes |
| "3x deeper than the Grand Canyon." (comparison) | passes | passes |

- The writer is told this at once, and again in the ONE retry a script already has. No extra AI request is added,
  but a label hook can now be the reason for that retry. It asks only when enough free requests are left (the same rule as
  for a script that is only too short), so the night's second story keeps its requests.
- Among the AI's 4 hook versions, a label loses 6 points, so a real sentence wins.
- Frame 1: when the big text is only a year and a name, the spoken hook (3-8 words) takes its place.
- If the retry is a label too, the better answer is kept: a night video is never lost because of this rule.

Limit: English verbs have no fixed ending, so the check uses a word list. A label with a little word in it
("108 water spouts at Muktinath") is not caught.

Code: `packages/shared/src/hook-rules.ts`. Off: `HOOK_RULES=off` (GitHub Actions variable). `RETENTION_RULES=off` turns it off too.
