# Person shorts: a short about one person works like a full video

Owner's request (2026-12-16): the night short about Kami Rita Sherpa had no photo of him, and its
facts were not checked on the web. Every person rule from [full-video-v2.md](full-video-v2.md) only
worked for **full** videos. Now a **short** about one real person gets them too.

Switch: `PERSON_SHORTS=off` (GitHub Actions variable) = shorts work as before.

## What a person short does now

1. **The plan names the person** (`person` = their English Wikipedia title, e.g. "Kami Rita"). Their
   name goes only in `newsPhoto` on the hook and the "who" line, never in a stock search.
2. **Free fact pack, no AI key needed:** the person's Wikipedia article plus the newest Google News
   headlines with their name. The plan is made again with this pack on top of the notes, so the
   latest record (for example the 32nd summit on 17 May 2026) wins over an old count.
   - It costs **one more AI request**, and only for person shorts.
   - If no free Gemini request is left today, or the sites do not answer, the first plan is kept.
3. **Photo check before the script** (same as full videos): Wikipedia's main photo, a Commons search
   and "My pictures". **0 photos means the video stops** (owner's rule). `PERSON_NO_PHOTO=go` makes it anyway.
4. **Frame 1 and the thumbnail** show a real photo of the person.
5. **Numbers that are not in the facts are rewritten** before the voice is made (`[numbers]` in the log).
6. **1-3 documentary cards** (plain look): a real headline from the fact pack, a timeline, a compare
   bar chart. Never on the first or last line.

## Log lines to look for

- `[person] Fact pack for "Kami Rita": Wikipedia yes, 6 headline(s), newest: ...`
- `[person] "Kami Rita": 2 free photo(s) + 0 of yours -> go`
- `[render] ne frame 1: real photo of Kami Rita`
- `[cards] ne: headline, compare`

## Your own idea with notes

"Run workflow" > `topic` now accepts `Topic || notes`. The notes (for example the exact lines you
approved) go to the research, which plans the scenes from them.
