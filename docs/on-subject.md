# Pictures on the subject, and 4 script shapes (2026-12-22)

**Why:** the fern video showed a stupa and dry hills. The code allowed it: when no picture of the subject fitted a line, any
picture that fitted the line's words was taken. The prompts also said two opposite things ("each part shows the subject" and
"give each part a DIFFERENT picture: people, a map, a city"), and every script had the same shape and the same example facts.

| Step | Before | Now (normal shorts) |
| --- | --- | --- |
| No subject picture for a line | Any picture for the line's words | Another view of the subject; else the picture before stays (5 s at most); only then the line's own picture |
| Picture rules in the prompts | A new block + an older one that disagreed | One block |
| Extra pictures (`broll`) | People, places, daily life, a map | More views of the subject itself |
| Example facts | Birds, rhinos, the gorge in 3 prompts | Patterns like "[number] times deeper than [something famous]" |
| Script shape | Always Hook > Why > Payoff > Question | 4 shapes, chosen from the topic title: why, contrast, turn, moment |

Still shown without the subject: a real place or thing the line NAMES, a real news photo, and your own pictures.
A comparison (Nepal and Chile) and a person short keep their own picture rules. Full videos and news do not change.

**AI requests:** no extra text request. Picture checks can go up or down a little (they use Flash-Lite, see short-facts.md).

**Log:** `[shape]` = the shape of the video, `[pictures] ... another view of the subject` = a line that was saved this way.

Code: `packages/shared/src/on-subject.ts`, `packages/ai/src/subject-prompts.ts`, `find` in apps/worker/src/steps/index.ts.

## Off switches (GitHub Actions variables)

- `ON_SUBJECT=off` = pictures, prompts and shape as before (`RETENTION_RULES=off` turns it off too).
- `SCRIPT_SHAPES=off` = always the "why" shape.

## Fixed after watching the first night's videos (2026-12-23)

- The picture check now also reads the photo site's own words (title, tags). Boudhanath, the Peace Pagoda and an old Bhaktapur
  temple had passed as Swayambhunath, and a tiger in snow as a Terai tiger. No extra AI request. `ON_SUBJECT=off` = as before.
- Captions stay low while a number card or pop text is at the top (they were drawn over "1979").
- Number cards in a Nepali video show ०-९.
- The number check knows "सत्तर" as well as "सत्तरी" (a correct 270 kg was reported as 200).
