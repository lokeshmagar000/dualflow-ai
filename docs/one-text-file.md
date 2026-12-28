# One text file per video

Since 2026-12-11 every video in the zip (and the **Text file (.txt)** button on the Ready page) has
**one** text file next to it, named like the video (`NEPALI-2026-12-11-ne-<name>.txt`).
The subtitles stay in their own `.srt` file.

Inside, from top to bottom, with **no headings** (since 2026-12-12), just one blank line between parts:

```
Nepal had 100 rhinos left. Now 752.

In 1965 only 100 rhinos lived in Chitwan.

Would you visit Chitwan?

📲 Follow us: YouTube @namastefacts.official · Instagram @namastefacts.official · TikTok @namaste.facts · Facebook @namastefactsofficial

#rhino #nepal #NamasteFacts #NamasteFactsOfficial #chitwan

Sources: DNPWC rhino count 2021, wwfnepal · Photos (edited): Hari B (CC BY 4.0), Wikimedia Commons

💬 Which animal next?
```

1. **Title** (first line): paste in the Title box.
2. **Description**: paste in the Description box. Its last line names our own accounts, this language only (see [social-tags.md](social-tags.md)).
3. **Hashtags** (the line starting with `#`): always 5 (since 2026-12-23).
4. **Sources** (since 2026-12-13): ONE line, names only, separated by commas, with every credit in this
   one place (`स्रोत: ...` in Nepali). **Short since 2026-12-28:** at most 2 fact sources, and only the photographers whose
   licence asks for a credit (Wikimedia CC BY). Unsplash, Pexels, Pixabay, CC0 and public domain photos are not named here;
   the full list stays on the video's page in the dashboard. An upload from the dashboard posts the same short photo credit. **No links**, because Facebook's free plan refuses text with a URL.
   A web address becomes its name (`wwfnepal.org` -> `wwfnepal`). Wikimedia Commons CC BY photos keep
   the author, the licence and "edited": `Photos (edited): Hari B, Gita T (CC BY 4.0), Wikimedia Commons`. (CC BY also asks for a
   link to the licence where that is practical; we leave links out because of Facebook.)
5. **Pinned comment**: only when the video has one, the last line.

An empty part is simply left out. On the Ready page the **Description + hashtags** Copy box has the
same sources line (between the description and the hashtags) instead of the old `📷 Credit:` line.

## Old behaviour

| Setting (Render / Vercel env) | Text files |
| --- | --- |
| nothing (default) | one `.txt` per video, no headings |
| `SOURCE_LINKS=on` | the old sources: the `📷 Credit:` line inside the description, and every source line with its link (Ready Copy box too) |
| `TEXT_HEADINGS=on` | one `.txt` with the 2026-12-11 headings (`TITLE`, `DESCRIPTION`, `HASHTAGS`, `SOURCES`, `PINNED COMMENT`) |
| `TEXT_FILES=split` | the 2026-12-10 files: `-title.txt`, `-description.txt`, `-caption.txt`, `-pinned-comment.txt` |
| `CONTENT_RULES=v2` | the very old `-text.txt` with `TITLE:` labels |
