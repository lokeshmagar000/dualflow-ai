# Full video V2: real photos of the person + hook-first shorts

Owner's request (2026-12-14): a full video about a person must SHOW that person, and a short cut
from the full video must start with a hook, not a plain chapter cut.

## Step 1: real photos of the person (switch `PERSON_RULES=off` = before)

1. **Research uses a web search.** A full video is researched with Claude's web search even when the
   dashboard says Gemini (Gemini's free key often has no Google Search). Gemini is the backup.
   No web page found = the step tries again later. Cost: about $0.10 a week.
2. **The research names the person** (`person` = their English Wikipedia title, e.g. "Kami Rita")
   and puts their name ONLY in `newsPhoto` (never in stock searches).
3. **Photo check before the script** (no money spent yet): Wikipedia's main photo + a Commons search
   for the exact name. "My pictures" on the idea count too.
   - 2+ photos: made.
   - 1 photo: made, with a warning on the Ready page.
   - 0 photos: **not made** (owner's choice). The dashboard shows why.
     `PERSON_NO_PHOTO=go` = make it anyway.
4. **In the video:** each line with the person's `newsPhoto` shows a real photo of them (up to 4
   photos, taking turns). The person's name is removed from every stock search.
5. Licences: CC BY, CC0, public domain. CC BY-SA only with `PERSON_SHARE_ALIKE=on`.

## Step 2: hook-first shorts (switch `HOOK_SHORTS=off` = whole chapters)

1. The research marks 3-5 **hook moments**: the strongest line (a number, record or comparison) and
   the scenes around it.
2. The script writes each short's hook text in its own language (`shortHooks`).
3. Each short plays the **hook line first**, then the rest of the moment in order (15-45 s).
   The voice pieces are joined with a 20 ms fade (no click).
4. The "Full video on our channel" pill comes in the last 3.5 seconds (not in the middle).
5. Older stories without hook moments still get whole-chapter shorts.

## Step 3: documentary graphics in full videos (switch `FULL_CARDS=off` = none)

Full videos about facts or a person now get the graphics fact channels use. They use the
politics news cards, but without the news look (no red news bar, no news music):

| Card | What it shows | Where the words come from |
|---|---|---|
| headline | a newspaper clipping | ONLY the title of a real news page the research's web search found (Kathmandu Post, BBC, Reuters ...). The AI must copy it exactly or the card is dropped |
| timeline | 3-4 milestones that draw themselves | years from the facts |
| compare | 2-3 bars that grow (the record first) | every bar's number must be in the facts, or that bar is dropped |
| trip | a route (Lukla -> Everest Base Camp) | the script |
| quote | real words in quotation marks | only when the facts have a quote |

4-8 cards per full video, at most one per line, never on the first line.

## Step 4: chapter picture plan + number fix (switch `CHAPTER_PLAN=off` = before)

1. The plan asks for each chapter to be shot like a documentary sequence: a wide opening shot, then
   close shots of the work, the places, and an archive or map shot. There is at least one number per chapter.
2. A named place ("Mount Everest") is the exact shot of **at most 2 scenes**. The others use
   their own picture search.
3. **Numbers not in the facts are rewritten before the voice is made.** The QC used to only report them.
   - One small AI call per language, made only when a line has such a number.
   - A new line is kept only if it passes the same check. If not, the old line stays and the QC still reports it.
   - Number cards whose number is not in the facts are dropped.
   - The log shows `[numbers] ne: 3 line(s) had a number not in the facts; fixed 3`.

## Not done yet
- A spoken name line at the start of a short (the AI is asked to name the person in the hook line instead).
