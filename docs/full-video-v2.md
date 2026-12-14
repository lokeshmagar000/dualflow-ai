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

## Not done yet (next steps of the plan)

- Step 3: headline cards, timeline counter, route map, record comparison, quote card.
- Step 4: chapter visual plan + the QC rewriting numbers not in the facts.
- A spoken name line at the start of a short (the AI is asked to name the person in the hook line instead).
