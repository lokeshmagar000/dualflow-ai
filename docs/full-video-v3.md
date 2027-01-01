# Full video V3: your own script, one switch, one video

Owner's request (2026-12-31). **After the merge full videos are OFF.** Nothing starts until you turn them on.

## The switch

**Ideas & auto mode** or **Scripts**: "Full videos are off". Press it to turn them on, press again to turn them off.

| | Off | On |
| --- | --- | --- |
| Thursday-night timer (at most 2 a month, two weeks apart) | nothing | makes the next full video script |
| Generate now (Full video), Make now, Make video, Retry | refused, and it says why | works |
| A full video that was stopped in the middle | waits (only "resume" by hand on GitHub continues it) | is continued |
| Adding full video scripts | works, they wait | works |
| Remake of a finished full video | works | works |

## Your own script

Paste it on the **Scripts** page (the same box as for shorts), or let Claude Code send it ([script-door.md](script-door.md)).
Every script has a badge, **Short** or **Full video**, and each sort has its own waiting list. A full video never takes the place of a night short.

What makes a full video script (`packages/queue/src/script-format.ts`):

- `"video": "full"`. Without it, it is a short, so all older scripts stay as they were.
- 24 to 80 scenes, about 5 minutes (a warning under 3:45 and over 8:30).
- `chapters`: 3 to 9 of `{ scene, ne, en }`; `scene` = the chapter's first scene (2 or later), at least 3 scenes each.
- `graphics`: 0 to 8 of `{ scene, kind, values, ne: { title, labels }, en: { title, labels } }`. `compare` = 2-3 bars, `timeline` = 2-4 years, `trip` = from one place to another. Every value must be in the facts, and bars need the same unit.
- The first scene of a chapter shows the chapter title: put a card or graphic on the next one.
- Description: 3 lines are used, as in shorts. The chapter times come under them.
- `cards`: at most 8. `mentions` are not used and `choices` are refused.
- Purpose `call_to_action` is allowed for the last lines.

Order of topics: your next full video script. Generate now then takes your oldest waiting idea, then the AI. The Thursday timer lets the AI pick only while the night scripts are switched off.

## What is better in the video

- **No shorts are cut out of it any more.** Older ones stay on Ready to upload until that full video is made again.
- Frame 1 and the thumbnail show the strongest picture of the subject, and a script may plan its own thumbnail picture and camera, as in shorts.
- A line without a good free picture gets another view of the subject.
- The picture changes faster in the first 30 seconds.
- **The finished video is looked at** (48 frames in 3 free Flash-Lite requests): wrong pictures, text over text, wrong numbers. A fault is taken out and the video is rendered once more. Still a fault = it is held, with the reason. A part that got no answer = "not checked" or a note, never "ok".
- The answer (`payoffText`) comes as big text when the voice says it. The "Subscribe" pill waits for a line without a title, card or graphic. Bars stay inside their panel, with ०-९ in Nepali (2027-01-01).
- The chapter times go into the description by themselves, also into the text you copy and the zip, so YouTube shows the chapters.

Not in full videos: photo depth, map zoom, clip flow, the versus ending (they need too much time or are made for tall videos).

## Free limits

With your own script no AI writes anything. A 5-minute Nepali video needs about 3-4 of the 14 free voice requests of the day. Picture checks use Flash-Lite, which has its own limit. So no paid key is needed for 2 full videos a month.
A full video from an idea or an AI topic also needs the writing requests (20 a day): then the night shorts may have to wait.

## For developers

Switch: `packages/queue/src/full-switch.ts` (`AppSetting` "video.full", nothing saved = off). The sort of a stored script is in its `kind` ("full-history"), so there is no database change. Starter: `apps/worker/src/full-video.ts`.
