# Real facts for every short (2026-12-22)

**Why:** Google Search did not work in any research run we checked (28 Nov - 21 Dec), so normal shorts were written from
the AI's memory. Two wrong numbers were posted: "27,000 glaciers" (ICIMOD counted 3,808) and "800+ butterflies" (about 660-676).

| Step | Before | Now |
| --- | --- | --- |
| Research (normal short) | AI memory only | Up to 2 Wikipedia articles + up to 5 Google News headlines about the subject are read first (free, no key) |
| Facts | Any number the AI wrote | A fact whose number is in none of those pages is removed |
| Script | Could repeat the topic title's number | Is told which numbers no page confirms, and must not use them |
| After the script | Nothing (only person shorts and full videos had a fix) | A wrong number in the narration, title, headline, hook or description is rewritten |
| Source links | The AI could make up a link | Only links of pages we really read |
| Picture check | Flash first, Flash-Lite as backup | Flash-Lite first, Flash as backup |
| Log | Backup model used silently | "Script (ne): written by gemini:..." and why the main model did not answer |

**AI requests:** the pages cost none. The number fix costs 1 request per language, only when a wrong number is still in
the script, and it is skipped when fewer than 4 free requests are left.

**Limits:** Wikipedia can be old or wrong too. A number passes when it is anywhere in the pages, also when it counts something
else. Small numbers (0-12) are not checked.

## Fixed after the first night (2026-12-23)

- "shelter", "royal", "wild" and "stare" are no longer read as a topic's subject. They sent the tiger video to pages about
  ShelterBox and a queen, and blocked good topics as "repeated".
- The Wikipedia page whose title fits the subject best is read first (Swayambhunath, not Boudha Stupa).
- The topic title's number must be in the facts, not only somewhere on a page. If not, the script is told not to say it.
- When Gemini is busy and the research step runs again, the notes already written are used again (no second request).

## Fixed after the second night (2026-12-24)

"500+ wild elephants" (about 230 is the real estimate) became two videos, and "355 tigers" was the 2022 count (429 since July 2026).

- **Topic:** an automatic idea's number must be on a real page before a video is made. If not, the AI hears what the pages say and
  is asked again; after a second wrong number a spare topic is used. Rounding is fine ("over 200" for 230). "22 times" is not checked.
- **Facts:** nothing is kept unchecked any more. When fewer than 3 facts pass, true sentences from the pages fill the gap.
- **Pages:** a Wikipedia page is used only when its title or first lines name the subject (no more "Wolf" for elephants),
  and a Nepal topic needs a page that mentions Nepal.
- **Newest count:** Google News is also searched for a census of the subject. A newer count there wins over the old one.
- **Short script:** when Gemini is busy during the one request for a longer version, it is asked once more after 30 seconds.

Log: `Topic: "..." says 500, which no real page confirms`, `[facts] Added from a real page`, `[facts] Removed`.

AI requests: at most 3 for a topic, as before; an unconfirmed number uses at most 2 of them. Still not checked: a wrong number in a
"22 times" comparison, and small numbers (0-12). Your own ideas are never rejected, but their number is checked before the script.

Person shorts, full videos and news keep their own research. Code: `packages/ai/src/short-facts.ts`,
`checkShortFacts` (apps/worker/src/steps/numbers.ts), `visionModels` (packages/video/src/stock.ts).

## One number per story, the same in both languages (2026-12-25)

The tahr video said 3,000 m in English and 4,500 m in Nepali. The fossil video said "50 million years" in English and no number in Nepali.

| Cause | Fix |
| --- | --- |
| Each script was checked against the facts, never against the other language. "3,000-4,500 m" let each pick its own end | Code picks ONE number from the checked facts (`story-number.ts`): the topic's own number, else the newest count, else the first fact with a number; the high end of a range. Both scripts are told to say it and no other number above 12 |
| "५ करोड" was read as 10,000,000 and "50 million" as 50, so the RIGHT number was removed from the Nepali script | Digits with a scale word are read as one number: 50 million = ५ करोड = पाँच करोड |
| "500" passed when a fact had "5,000" | The number must be the same (8849 for 8,849.86 is fine) |
| Wikipedia found only "Snow leopard" for the tahr, and its height was added as a fact about the tahr | One more search for the subject alone; code adds sentences only from a page about the subject |
| The Nepali fix was skipped to keep requests for an English script that was already written | Nothing is kept back once the other script is written |
| No request left = the wrong lines stayed | Free code: another hook or title of the writer is used, or the sentence with the wrong number is taken out |

Log: `[numbers] ne: the story's number is 4500 ("...")`, the same line for `en`. The quality report counts any other number as wrong.
Not covered: numbers 0-12, and a line that is only one sentence with a wrong number when no AI request is left (the log and the quality report
say so). Code cannot read meaning: "50 million years" is when the continents met, not the age of the fossils. The writer is told that, not checked.
Normal shorts only; person shorts, full videos and news work as before (they do get the better number reading).

## Off switches (GitHub Actions variables)

- `SHORT_FACTS=off` = research and scripts as before (`RETENTION_RULES=off` turns it off too).
- `GEMINI_VISION_MODEL=gemini-flash-latest` = Flash checks the pictures first, as before.

## Correct scripts stay correct (2026-12-29)

- **The opening is about the topic.** Before, the first number of the facts was forced into the hook, the title and the thumbnail, so
  "Why Kangchenjunga belongs to both Nepal and India" opened with "8,586 meters high". Now a number is forced only when it stands in the
  topic's own title and a fact confirms it ("57 years ahead"). Any other topic opens with its surprise in words.
- **Both languages still agree.** The hook, title and thumbnail may only use the one number both scripts share. A range still has one value.
- **True lines are not cut.** The other lines may say the number of any checked fact (Lukla's 2,860 m height was cut out before).
- **More true facts are kept.** A fact is compared with the whole article about the subject, not only with its shortened text.
  One sentence of the article must have all numbers of the fact.
- **Descriptions** of full videos and person shorts lose a sentence whose number is not in the facts. Normal shorts already did.
