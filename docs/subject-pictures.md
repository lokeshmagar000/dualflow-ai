# Every video shows its subject, and small numbers are checked (2026-12-25)

**Why:** the Himalayan tahr video had no tahr in it (hikers, a bird, an old man), and its quality report said "18/18 all good".

## Why no tahr was found

Wikimedia Commons often answers "search is too busy" with a normal HTTP 200. Our code read that as "0 photos" and wrote nothing in the
log. The searches were also long ("himalayan tahr standing on cliff nepal"). Commons has at least 15 free photos of a tahr.

## What happens now

| Step | Before | Now |
| --- | --- | --- |
| Commons is busy | "0 photos" | Asked again (2.5 s, 5 s), then written in the log |
| Photos of the subject | Only long scene searches, 20 results | Also the subject's name alone: search (50 results), its category and its file names |
| Choosing a topic | Pictures not checked | At least 5 free pictures must be named as the subject, else another topic. Spare topics too. No AI request |
| The AI check passes a wrong picture | It could be used | A picture its own site names as the subject wins |
| Not one picture of the subject | The video was made | An automatic short stops and gives its place to a new topic. Your own ideas are still made |
| Quality report | "all good" | New check "The pictures show the video's subject": frame 1 and at least half of the shots |

A busy site never rejects a topic, and unchecked pictures never stop a video.

## Numbers

- Small measures ("8 meters", "पाँच घण्टा") must be in the facts with the same unit. "Two brothers" and "three times" are not checked.
- A line that is only one wrong sentence no longer stays when no AI request is left: scene 1 gets another hook or the title, the last
  scene gets the comment question, a middle line is left out. If that is not possible, the script step runs again.

## Also fixed

- A number card started on top of the fading hook text; "50 MILLION" looked like "50MILLION".
- Hashtags like #million, #धेरै and #मिटर.
- Jewellery and souvenirs passed as fossils. The Facebook check did not know number words like पन्ध्र.

**Log:** `commons: N free photo(s) of`, `[pictures] topic check`, `[pictures] en: N of M shots show the subject`.

**Off switch (existing):** `ON_SUBJECT=off` = no topic picture check, no subject photos, no stop, no new report line.

Code: `packages/video/src/freephotos.ts`, `stock.ts`, `cinema.ts`, `apps/worker/src/subject-pictures.ts`, `steps/story-number.ts`.
