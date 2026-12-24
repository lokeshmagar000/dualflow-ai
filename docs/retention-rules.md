# Retention fix list (2026-12-10)

The owner's fix list from the channel analytics. Biggest drop: 0:04 to 0:06.
It changes **V3 shorts only** (not news videos, not the weekly 4-5 minute full video).

| # | Fix | Where in the code |
|---|-----|-------------------|
| 1 | **Hook in the first 2 seconds**: the surprise first ("9% of Earth's birds live here"), never "Discover how...". Checked in code; one retry if it fails. | `hookSaysSurpriseFirst` (packages/shared/src/content-rules.ts), `RETENTION_SCRIPT_RULES` (packages/ai/src/script.ts) |
| 2 | **One fact, one payoff, 25-30 s** (was 38-40). Hook > Why > Payoff > a question people answer in about 3 words. Max 66 English / 62 Nepali words, at least 53 / 49 (2026-12-24), then the voice pace, see [night-fixes-2026-12-24.md](night-fixes-2026-12-24.md). | `RETENTION_PLAN_RULES` (research.ts), `retentionProblems`, `RETENTION_MAX_WORDS` |
| 3 | **Visual change at 4 s**: the camera zooms in and a short text pops (the "why" word). A number card near 4 s is used as the pop instead. | `planBeat` (packages/video/src/v2build.ts), `BeatPop` (VideoV2.tsx) |
| 4 | **Caption**: title + one fact line, the question, max 3 hashtags (`#subject #nepal #NamasteFacts`). Old videos also get 3 tags in Copy caption / zip. Full videos keep the old caption. **Since 2026-12-23: 5 hashtags + our handles, see [social-tags.md](social-tags.md).** | `captionTextShort`, `limitHashtags` |
| 5 | **Topics**: more Nepal vs World (45% share) and record facts. Date-history topics ("first climbed in 1953") are rejected. | `RETENTION_WINNERS`, `isDateHistoryTopic`, `RETENTION_SERIES_SHARE` (topic.ts, growth-topic.ts) |

## Owner's Sherpa sample (added 2026-12-10, before merge)

- **Hero / legend stories**: a new topic idea beside map and animal facts. ONE real person from Nepal, told through ONE
  verified record (Who > What makes them a legend > Payoff line > question). Every claim about the person needs a source;
  counts that no source gives ("40+ climbs") are not allowed. The "who" scene looks for a REAL photo of the person (newsPhoto).
- **Everyday-life hook**: "He has stood on top of the world more times than most people have flown in a plane." passes
  the hook check (comparison in the first 10 words, at most 18 words).
- **Picture cut at 4 s**: the shot changes exactly at 4.0 s, together with the zoom + text pop (`cutAtBeat`).
- **Payoff text**: a second big text pops when the payoff line starts ("Carried by Sherpas"; `payoffText`, `planPayoffPop`).
  With the hook text at 0 s and the pop at 4 s, that makes 3 on-screen texts like the sample.

The script retry is still ONE extra AI call at most (all problems go in one note), so the free Gemini limit is safe.
A script that is ONLY too short is asked again only when enough free requests are left (at least 5 before the script);
when Gemini is busy, the first script is kept.
V3 shorts now skip the trending-hashtag search (only 3 tags are kept), which saves 1 Gemini request per video.

## Off switch

Set `RETENTION_RULES=off` (GitHub Actions variable / worker env, and on the dashboard server for the caption)
to go back to the V3 rules. `CONTENT_RULES=v2` also turns this off.

## What to check on the first night video

- It is about 25-30 seconds long.
- The first spoken sentence says the number or record.
- At about 4 seconds the picture zooms and a word pops.
- The last line is a short question; the pinned comment asks the same question.
- Copy caption: 2 lines + the question + our handles + 5 hashtags (3 and no handles with `SOCIAL_TAGS=off`).
