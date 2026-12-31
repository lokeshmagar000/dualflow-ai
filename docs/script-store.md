# Script store (the Scripts page)

Finished scripts come from a separate Claude Code project that only writes scripts. You paste them here, and DualFlow makes the voice and the video. It never changes a word of them.

**The switch is OFF after the merge.** Until you press **Turn on**, the night videos are made as before.

## How you use it

1. Scripts page, **Copy topic list for Claude Code**. Paste it there, so it does not write a topic again.
2. Claude Code writes 5-6 scripts, you read them once and say yes. It gives you one block of text.
3. Paste the block under **Add scripts**, press **Check scripts**, read them, press **Add the ticked scripts**.
4. **Make now** makes one script's videos at once, also while the switch is off. It counts toward the 2 a day, but the limit does not stop it.
5. **Turn on**: every night the next 2 scripts become videos (2 Nepali + 2 English).

| List | Meaning |
| --- | --- |
| Waiting | Made in this order. **Make next** puts one first |
| Being made | Taken, the videos are not finished. "Waiting for GitHub to start" for more than a few minutes = press **Start** (it adds nothing extra) |
| Needs a look | Set aside (for example too few free photos), or its videos failed. **Try again**, or open the story and press Retry |
| Used | Kept, so the same topic is not written twice |

When the list is empty, **no short is made**. The AI does not fill the gap. Home shows a yellow note under 3 scripts and a red one at 0.

## While the switch is on

- Not used at night: your ideas, AI topics, the topic test, numbered series, news series.
- Still working: "Make video" on an idea, "Generate politics video now".

Tired of copy and paste? Claude Code can send the scripts itself after your yes: [script-door.md](script-door.md).

## Full videos

The same page takes scripts for a video of about 5 minutes. They have their own list, badge and switch: [full-video-v3.md](full-video-v3.md).

## What is checked

An **error** stops a script: a cut or changed text (the lock does not fit), a fact without a source, a number that is not in the facts, digits in a spoken line, Nepali text that is not in Nepali letters, a script that was used before.
A **warning** only tells you: one source, too long or too short, the same subject in the last 45 days.

The check can not know if a fact is **true**. That is the job of the sources, the independent checker in Claude Code, and you.

The number of free photos is checked when the video starts, not when you paste: the photo keys are only on GitHub.

## Which photo stands where

The picture plan in the script decides. A line whose `show` text does not name the subject (a rice field in an elephant story) gets exactly that picture, also when moving clips of the subject carry the other lines. When no free picture fits, another view of the subject is shown. Only scripts from this page work this way: DualFlow's own AI stories keep their rule that the subject must be visible.

A script can also say how its video is made (thumbnail picture, pace, camera): [video-ideas.md](video-ideas.md).

## The GitHub key

The dashboard starts GitHub with the key `GITHUB_DISPATCH_TOKEN`. When it has expired, no button can start a video. Home, Scripts and Ideas show a red note then, and a yellow one in the last 7 days. Settings shows the end date. New key: [generate-now.md](generate-now.md).

## For developers

- Format, checks, lock: `packages/queue/src/script-format.ts`. Store and switch (`AppSetting` "scripts.store"): `script-store.ts`. Table: `StoredScript`.
- Steps: `apps/worker/src/steps/stored-script.ts`. `research` and `script` copy the script and check its lock, then the normal `voice` step follows. Retry and "Remake the Nepali video" use the same words again.
- Pictures of a locked script: `apps/worker/src/steps/plan-pictures.ts`, used in the render step.
- Night run: `addFromStore` in `apps/worker/src/auto-ideas.ts`. Routes: `apps/api/src/routes/scripts.ts`.
- The Claude Code project uses the same checks as one file: `pnpm --filter @dualflow/queue build:tool` writes `tools/script-pack/dualflow.mjs`. After a change of the format, build it again and replace the file in that project.
