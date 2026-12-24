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

## Off switches (GitHub Actions variables)

- `SHORT_FACTS=off` = research and scripts as before (`RETENTION_RULES=off` turns it off too).
- `GEMINI_VISION_MODEL=gemini-flash-latest` = Flash checks the pictures first, as before.
