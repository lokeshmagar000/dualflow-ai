# No repeated topics (2026-12-22)

**The bug:** the AI got the list of recent titles with "do NOT repeat these", but no code checked its answer.
Between 10 and 22 December it picked butterflies 5 times and Nepal's national flower (rhododendron) 3 times,
each time with new words.

**Now** (`packages/ai/src/topic-repeat.ts`), for the night videos, "Generate now" and the weekly full video:
- The same subject cannot come back for **45 days**, also when the words are different
  ("national flower" = rhododendron).
- A shared verb or adjective ("shelters", "wild") is not a repeat, and what comes after "than" is not the subject
  (fixed 2026-12-23: tigers were rejected because of a snow leopard video).
- "Nepal has N species of ..." videos: at most **one a week**, whatever the animal or plant.
- A repeated idea is rejected and the AI is asked again, at most 3 times in total (each ask = 1 free request).
  If all 3 are repeats, the last one is used, and the log says `no better idea after 3 tries`.
- Your own ideas are never blocked.

Settings (repository variables): `TOPIC_REPEAT=off` = the old way, `TOPIC_REPEAT_DAYS=30` = another number of days.
