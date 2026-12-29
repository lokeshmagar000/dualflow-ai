# Topic test: 20 shorts, two kinds of topic (2026-12-28)

**Question:** are our topics weak, or only the way we tell them?

- The automatic shorts take turns: one topic from a list of 10 (`packages/ai/src/topic-test.ts`), then one the AI picks as before.
- The list has roads, power, lakes, borders and mysteries instead of "how many species".
- Both kinds go through the same script, picture and video steps, so the comparison is fair.
- Before a list topic is taken, the free checks run (its number is on a real page, enough free pictures). A topic that fails is skipped that night.
- The Nepali and the English video of a story always share one topic, so English gets the list topics too.
- A story that fails makes no video, so it takes no turn. The next one comes from the list again.
- Your own ideas, politics videos and full videos do not take a turn. "Generate now" does.
- When the list is used up, everything is as before.

**In the night log:** `[topic test] New angle: "..."`.

**How to compare:** give each short 7 days, then compare the median views, engaged views and "Stayed to watch" of the two groups. The list titles above tell which group a video is in.

Setting (repository variable): `TOPIC_TEST=off` = stop the test.
