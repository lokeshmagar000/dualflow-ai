# Growth plan in the dashboard

The research "Namaste Facts growth plan: best times and ideas" (2026-11-29) is now part of the robot and the dashboard.
The rules live in one file: `packages/shared/src/growth.ts`.

**2026-12-26:** the separate Growth plan page was removed from the dashboard (owner's wish). Nothing changed in the videos:
the series switch and the series to use are now on **Ideas & auto mode**, under **Numbered series**, and each video on
**Ready to upload** still shows its own **Post at** time, pinned comment and playlist. `/growth` opens Ideas & auto mode.

## What changed

| Where | What |
|---|---|
| **Growth plan page** (removed 2026-12-26, see above) | Best posting times (Nepal time) for Nepali and English channels, per app, weekly full video; series switch and series to use; playlist names to copy; the rules every video follows; big days in the next 30 days; the weekly check. |
| **Ready to upload** | Each video shows **Post at** (the day's 1st video gets the morning time, the 2nd the evening time; full videos the next Friday). A **Pinned comment** box with Copy. Series videos show their badge and playlist. Full videos get a pinned comment for their shorts, with a box to paste the full video link. |
| **Zip download** | The text file of each video also holds the pinned comment. |
| **Topic picker** | Most topics are about Nepal or have a Nepal link; every topic must have a surprising-fact hook; big days 3-7 days away are mentioned. |
| **Series** | Every AI-picked video is the next episode of a series: Nepal Fact, Himalaya Files, Nepal vs World, World Mystery, Festival Facts (only near big days). The episode number goes at the end of the title, as a pill in the video, as a coloured badge on the thumbnail, and the "Follow for <series> #next" pill. |
| **Scripts** | Hook under 8 words (first 2 seconds), loop ending kept, and one easy comment question per video. |
| **Ideas page** | The old "Series is on" switch was only for news videos: it is now called "News videos are on", and a note points to the Growth plan page. |

Your own ideas and news / politics videos are not part of a growth series.
Voice: AI voice only for now (owner decision 2026-11-29).

## Settings

AppSetting rows `growth.enabled` (default on) and `growth.series` (default all). Database: new column `Topic.episode` (migration `20261129090000_topic_episode`).
