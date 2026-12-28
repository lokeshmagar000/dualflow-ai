# Full videos: script, numbers, black screen (26 December 2026)

The faults found when the full video about Muktinath was reviewed. No new setting.

| Fault | Cause | Now |
| --- | --- | --- |
| The answer came after 2 minutes | The plan had no rule for it | Scene 3 or 4 answers the hook |
| Altitude 3 times, Brahma in 4 scenes | "Never repeat a fact" was one weak line | One fact, one scene; a legend at most 2 scenes; fewer scenes are better than a repeat |
| "Wikipedia says", "एउटा गाइडका अनुसार" in the voice | Nothing checked it | A rule, and a check (`packages/ai/src/spoken-sources.ts`) that sends those lines to the number fix, in the same AI request |
| "Probably gas" became "is gas" at the end | No rule | Unproven stays unproven to the end |
| 15,000 visitors on peak days told as "now" | The date was in the fact, not in the line | A one-off number is told with its time |
| 110.76 read as "सात छ छ" | The check read only 110 | Decimals in words are read, in Nepali and English (`cinema.ts`) |
| Half a second of black, twice | The stock clip itself fades in from black in two places | The clip is measured with ffmpeg and only a part without black is played (`clip-black.ts`) |
| The year 2026 counted up | The script called it a number, and years rolled too | A year stands still, also in Nepali digits |
| A yak for a minister's visit, dollars for rupees | The extra pictures ("broll") can land under any line | Extra pictures show only the subject and its place; rupees for money |
| Subtitle on the route card | Captions did not know the card was there | Already fixed by PR #99 (live since 26 December); checked again here |
| Nepali Lukla short: "the airport is at 527 m" (it is 2,860 m) | The number fix put the story's number (the runway) in the place of the height | A fix may take a number out, but never bring the story's number into a line that did not have it |
| "King Mahendra made the park in 2009" (28 Dec; 2009 is the year of a tiger count) | Only the story's main number was stopped, not the other allowed ones | No other number or year may come in (`swappedNumbers`). Only a correction of at most 10% passes, never for a year. The same AI answer also has the line without any number, and that is used instead |

The story rules are not used for news videos: there the voice must say who reported a claim.
`CHAPTER_PLAN=off` turns off the story rules and the source check, together with the other chapter rules.

## Look for this in the log of the next full video

- `[script] ne: 2 line(s) name a source in the voice (scene ...)`, then no "still names a source"
- `[clips] ne: 1 clip(s) had a black part; it is not shown`
- `[numbers] ...`

## Not tested

The new rules with a real AI, and a real full video. Rules make a good script more likely, they do not guarantee it.
