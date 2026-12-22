# Friday full video fix + person photo check first (2026-12-21)

## 1. The weekly full video no longer stops when web search fails

**What went wrong on Friday 18 Dec:** the weekly job started (2:12 AM Nepal), but a full video's
research must stand on real web pages. The Claude key was invalid, and Gemini's Google Search took
longer than 60 seconds, so the research had no web pages and the video stopped after 6 tries.

**Now:**
- Gemini may take **150 seconds** for a Google Search answer (setting `GEMINI_SEARCH_TIMEOUT_SECONDS`).
- If no web search works, the research is planned again with a **free fact pack**: the topic's
  Wikipedia article + the newest Google News headlines (no AI key needed, 1 extra AI request).
  Those pages become the video's sources. Log line: `[facts] No web search: using the free fact pack`.
- If Wikipedia has no article for the topic, the video stops with a clear reason on the Content page.
- A weekly full video that **failed** gets **one more try** with a new topic: the dashboard's Friday
  backup timer (2-6 AM Nepal) starts it. At most 2 tries a week.

Old way: repository variable `FULL_RESEARCH=strict`.

## 2. Person photo check BEFORE any writing

When the AI picks a topic about one real person (automatic videos and the weekly full video), it now
says the person's exact Wikipedia name. Right away, before any research or script, we look for a free
real photo of them (Wikipedia main photo, then Wikimedia Commons on their exact name).

- **Photo found:** the topic is used, and the research uses the same name.
- **No photo:** the topic is dropped and the AI picks another one (log: `[person-first]`).
- **Every other path** (your own ideas, waiting ideas, full videos you start, Retry), since 2026-12-22:
  the research step first finds out if the title names one real person, then looks for the photo, and only
  then uses AI requests. Names in English titles are looked up free on Wikipedia + Wikidata. A title in
  Nepali costs one small AI request. No photo = the video stops with the reason, and you can add "My pictures".

Old way: repository variable `PERSON_FIRST=off`.

Also inside this change: person rules for **shorts** (`PERSON_SHORTS`, see docs/person-shorts.md).
