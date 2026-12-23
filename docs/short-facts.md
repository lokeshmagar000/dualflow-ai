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
else. Small numbers (0-12) are not checked. If fewer than 3 facts pass, all are kept and the log says NOT CHECKED.

## Fixed after the first night (2026-12-23)

- "shelter", "royal", "wild" and "stare" are no longer read as a topic's subject. They sent the tiger video to pages about
  ShelterBox and a queen, and blocked good topics as "repeated".
- The Wikipedia page whose title fits the subject best is read first (Swayambhunath, not Boudha Stupa).
- The topic title's number must be in the facts, not only somewhere on a page. If not, the script is told not to say it.
- When Gemini is busy and the research step runs again, the notes already written are used again (no second request).

Person shorts, full videos and news keep their own research. Code: `packages/ai/src/short-facts.ts`,
`checkShortFacts` (apps/worker/src/steps/numbers.ts), `visionModels` (packages/video/src/stock.ts).

## Off switches (GitHub Actions variables)

- `SHORT_FACTS=off` = research and scripts as before (`RETENTION_RULES=off` turns it off too).
- `GEMINI_VISION_MODEL=gemini-flash-latest` = Flash checks the pictures first, as before.
