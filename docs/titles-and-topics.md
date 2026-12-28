# Better titles and topics (2026-12-22)

**Titles** (`packages/shared/src/title-rules.ts`), for shorts and full videos (not news):
- At most 50 characters before "| Nepal Fact #12", the exact number and the subject first.
- No "Why", "How" or "Did you know" at the start, no hashtags, no emojis.
- A year does not count as the number, and a title has at least 4 words (added 2026-12-23).
- The AI writes 4 titles in the same answer (no extra request). Plain code gives points and picks the best one.
  A title with a number that is not in the researched facts loses points.
- If all 4 break a rule, the best of them is still used. The log says `[title] "..." (still: ...)`.

Since 2026-12-28 (owner's OK):
- **Normal word order.** The number is one of the first 5 words (it was 4). A sentence that is turned around ("57 years ahead lives
  Nepal's calendar") loses points, so one of the other 3 titles wins.
- **Description:** a first line that only repeats the title is swapped for the next line of the story (plain code, no AI request).
- **Nepali spelling** (`packages/ai/src/spellfix.ts`): before the voice is made, one free Flash-Lite request lists misspelled words
  ("बाच्छ" -> "बाँच्छ"). Code puts in only small changes that leave the numbers alone. No answer = nothing changes.
  Log: `[spelling] ne: "..." -> "..."`.

**Topics** (`packages/ai/src/topic-focus.ts`), for the night videos, "Generate now" and the weekly full video:
- First choice: one animal, place or custom of Nepal with one big number.
- An idea with no big number, record or comparison is asked again once (a year does not count).
- A topic with no Nepal link: at most one in 7 days. A second one is rejected and the AI is asked again (3 asks at most).
- The "World Mystery" series waits when a world topic was already made this week.
- Festival Facts is not limited, and your own ideas are never blocked.

Settings (repository variables): `TITLE_RULES=v1` = titles as before, `TOPIC_FOCUS=off` = no weekly limit.
