# Content rules V3 (views report, December 2026)

The views check of 4 December 2026 ("Namaste Facts: what is working") found that our winners were
**Nepal stories with one big number or comparison** (rhino 100 → 752: 5,539 TikTok views, 61% stayed;
"Nepal fits inside Chile": 967 YouTube views in 4 hours, 63% stayed). Space and weather facts were the
weakest everywhere, 61% of viewers swiped away in the first second, and captions started with "TITLE:".

Every new **short** (not news / politics videos, not full videos) now follows these rules.
The rules live in `packages/shared/src/content-rules.ts` (plain code, no AI calls, all tested).

| Part | What changed | Where |
|---|---|---|
| **Topics** | About 70% Nepal Fact + Nepal vs World (the series furthest below its share in the last 20 videos goes next). Every topic needs a big number or comparison in its hook. No space or weather topics unless they are about Nepal. A topic that breaks a rule gets one more try. | `growth-topic.ts`, `packages/ai/src/topic.ts` |
| **Hook** | Scene 1 says the big number or comparison in its first 4 words ("100 rhinos left. Now 752."). The script writes 3 hook options and our code picks the best (number first, under 8 words, names the subject, no "namaste" / "did you know"). No hook with a number at all = the script is written once more. The big hook text on frame 1 shows the number in digits. | `packages/ai/src/script.ts` (`applyV3`) |
| **Hero shot** | Research picks the most striking real picture of the subject. It plays on frame 1 under the hook (your own picture for that line still wins) and is the thumbnail photo. | `research.ts`, `steps/index.ts` |
| **Pictures follow the subject** | Research names the filmable **subject** and makes shots of the subject itself (herd, walking, calf, horn, rangers...). A side word ("bigger than a football field") never gets its own picture: our code swaps an off-subject line piece for the scene's own planned view of the subject. The picture check also fails a picture where the subject is not clearly visible. Every fact gets a "proof" picture. | `research.ts`, `script.ts`, `steps/index.ts` |
| **Title and description** | Title = the hook's promise with the number and the subject. The description's first line repeats the hook. "TITLE:" labels and hashtags inside the title/description are removed by code. | `script.ts` |
| **Hashtags** | 5 tags: 2 about the subject (only tags whose word is really in the video, so no "#banana" on a wombat video), 1 for Nepal, 1 for the format, 1 brand. Instagram now allows 5 hashtags; guides say 3-5 works best everywhere. | `pickV3Hashtags`, `hashtags.ts` |
| **Captions** | The zip has `<video>-caption.txt` (paste it whole in TikTok, Facebook, Instagram; for YouTube line 1 is the title) and `<video>-pinned-comment.txt`. No labels inside. The Ready page has a **Copy caption** button. File names start with `NEPALI-` or `ENGLISH-`. | `apps/api/src/routes/ready.ts`, Ready page |
| **Thumbnail** | The thumbnail words repeat the title's number ("100 → 752 rhinos"); code fixes them when they don't. A headline with a number gets the "number" style. Photo = the hero subject. | `script.ts`, `steps/index.ts` |
| **QC report** | 2 more checks: "Hook says the big number or comparison at once" and "Frame 1 shows the strongest picture of the subject" (QC is now out of 14). | `packages/video/src/cinema.ts` |

## Script polish (2026-12-06, from YouTube Studio's review of all 22 videos)

The review found one copy-paste skeleton in every script. The cause was our own prompt: it gave
"But that's not even the strangest part." as THE example for the middle scene, and an old ending example
("That's why ...") taught the AI to end by repeating the title.

| Part | What changed | Where |
|---|---|---|
| **Middle line** | The fixed sentence is gone. Each topic gets 1 of 6 middle-line styles (contrast, flip, stakes, hidden detail, "how?", a turn in time), picked from the topic title, so Nepali and English match. A ban list catches "strangest part", "but that's not all", "but wait" and the Nepali versions. | `pickPivotStyle`, `pivotAndEndingRules`, `bannedPhrasesIn` |
| **Ending** | The last line is one new detail or a short question that flows back into the hook. A line that starts with "That's why" or shares 60%+ of the title's words counts as a repeat. | `endingRepeatsTitle` |
| **One retry** | A weak hook, a worn-out line or a title-repeat ending: the script is written ONCE more with every reason in one note; the answer with fewer problems is kept. Still at most 1 extra request. | `script.ts` (`v3Problems`, `retryNote`) |
| **Numbers** | Prompt: at most 3 numbers per short (the "before", the "after", maybe the payoff). Code: at most 2 number cards. QC counts the spoken numbers. | `countNumbers`, `applyV3` |
| **Plain words** | Prompt: explain science with an everyday picture ("floats up like a boat"), not a term. QC flags hard words (English only). | `hardWordsIn` |
| **Previous episode** | Series shorts get "⏮ Previous: Nepal Fact #5 – <title>" in the description and the pinned comment. Text only: the video itself still opens on the shock number. | `previousEpisodeLine`, `steps/index.ts` |
| **QC report** | Up to 4 more checks for new shorts: fresh lines, ending, numbers, plain words (QC out of 18; 17 for Nepali). | `packages/video/src/cinema.ts` |

Limits: the number count and the hard-word list are rough rules (they only flag in the QC report, they never block a
video). The Nepali hard-word check is not done; the writer rule covers it.

## Switch back

Set `CONTENT_RULES=v2` (GitHub Actions variable for the worker, and on the dashboard host for the zip/file names)
to go back to the rules before this change. Nothing else changes.

## Cost

No extra AI request per video in the normal case (the 3 hooks come in the same script request).
Extra requests only when something is wrong: a weak topic (1 more topic request) or no hook with a number (1 more script request).
The picture check may look at a few more pictures (free Gemini requests).

## Honest limits

- Free stock sites have many clips of rhinos, Everest or Kathmandu, but few of rare things (a real poaching scene, the Kumari).
  Then the closest real picture of the subject is used, or the picture before stays on screen longer, never an unrelated one.
- The hook score is a rule of thumb from our own best videos, not a guarantee of views. Check the numbers again in 2 weeks.
