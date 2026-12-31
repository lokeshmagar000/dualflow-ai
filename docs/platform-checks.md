# Facebook check, YouTube check, and learning (2026-12-31)

## Why

The old Facebook check wanted a **number or a comparison** on frame 1 and in the title. The approved scripts say one clear
surprise instead ("Yaks give no milk"), so 16 of the 20 texts of the first 10 locked scripts got 3/5 with nothing wrong.

## What the two checks look at

They read the text and the length of a finished short. **5/5 means "no fault found", not "many views".** They can not see the
picture: that is [video-check.md](video-check.md).

| Point | Facebook | YouTube | Where it comes from |
| --- | --- | --- | --- |
| Hook tells or asks something | frame 1 text, up to 8 words | first spoken sentence, up to 12 words | our choice. Our Facebook numbers of Nov-Dec 2026: about 24% of views lasted 3 seconds |
| Title | up to 100 characters, a hook | up to 60 characters, a hook, no hashtag in it | YouTube takes up to 100 characters. The rest is our choice |
| Text and hashtags | no labels, file names or "watch till the end"; 3-5 hashtags | text adds something; first hashtag names the subject | Meta warns against "watch till the end" without a real payoff. YouTube shows up to 3 hashtags above the title and can remove videos with misleading ones. "3-5" is our choice |
| Language | right page | right channel | our own old mistake |
| Length | 10-60 s | 10-60 s | Facebook pays nothing under 10 s. YouTube allows up to 3 minutes; 60 is our choice |

Read on 2026-12-31: [Reels ranking](https://transparency.meta.com/features/explaining-ranking/fb-reels/),
[Facebook monetization tips](https://creators.facebook.com/blog/new-tips-to-help-you-earn-on-facebook-content-monetization),
[YouTube search and discovery](https://support.google.com/youtube/answer/11914225),
[YouTube hashtags](https://support.google.com/youtube/answer/6390658),
[YouTube Shorts](https://support.google.com/youtube/answer/10059070).
Neither platform publishes a rule for the first seconds or for text on the screen. Both say that **how long people watch** counts.

## How it learns

1. **Mistakes, by itself.** When the video check finds a fault, it is saved. A picture that was taken out as wrong is never
   picked again (before: it could come back after 30 days).
2. **Numbers, with your help.** About 7 days after posting: **Ready to upload**, tab **Uploaded**, open the topic,
   **Numbers after 7 days**. YouTube: views and "Stayed to watch" %. Facebook: views and the average watch time in seconds
   (DualFlow turns it into % of the length).
3. **What is done with them.** From 10 videos per platform, with at least 5 on each side, DualFlow compares videos with and
   without something (a question on frame 1, a number, "not", under 30 seconds, each check point). A Nepali video is only
   compared with the middle of the Nepali ones. Under 5 points = "no clear difference".
4. **The check changes itself.** A point of our own choice that goes with clearly *fewer* viewers stops counting, and counts
   again when the numbers turn. Wrong language and leaked labels always count.
5. **The scripts hear it.** Lessons and mistakes stand at the end of the topic list, which the Claude Code script project
   fetches before every batch.

These are hints, not proof: with few videos, luck and the topic play a big part.

## For developers

`packages/shared/src/platform-check.ts`, `packages/shared/src/learning.ts`. Saved as `AppSetting` rows `result.<platform>.<variant>` and
`mistake.<variant>.<time>` (no database change; one row each, so two videos can save at once).
Written in `POST /variants/:id/result` (`apps/api/src/routes/ready.ts`) and in the render step; `wrongPictureIds` in
`apps/worker/src/steps/recent-pictures.ts` reads the pictures.
