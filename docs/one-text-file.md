# One text file per video

Since 2026-12-11 every video in the zip (and the **Text file (.txt)** button on the Ready page) has
**one** text file next to it, named like the video (`NEPALI-2026-12-11-ne-<name>.txt`).
The subtitles stay in their own `.srt` file.

Inside, from top to bottom:

```
TITLE
Nepal had 100 rhinos left. Now 752.

DESCRIPTION
In 1965 only 100 rhinos lived in Chitwan.

Would you visit Chitwan?

📷 Credit: Hari B (CC BY 4.0), Wikimedia Commons

HASHTAGS
#rhino #nepal #NamasteFacts

SOURCES
📷 Photos: Unsplash: Ram K · Wikimedia Commons: Hari B (CC BY 4.0)
Source: DNPWC rhino count 2021
wwfnepal.org: https://www.wwfnepal.org/rhino

PINNED COMMENT (post it, then pin it)
💬 Which animal next?
```

- **Title**: paste in the Title box.
- **Description**: paste in the Description box. The one credit line stays only when a picture's
  licence needs it (Wikimedia Commons CC BY), as before.
- **Hashtags**: shorts get at most 3, as before.
- **Sources**: where the facts and pictures came from. For checking; you do not need to paste it.
- **Pinned comment**: only when the video has one, at the very end.
- An empty part shows `-`.

Copy one part at a time. On the Ready page the Copy buttons (title, description, hashtags,
caption for Instagram, sources) give the same text without the headings.

## Old behaviour

| Setting (Render / Vercel env) | Text files |
| --- | --- |
| nothing (default) | one `.txt` per video |
| `TEXT_FILES=split` | the 2026-12-10 files: `-title.txt`, `-description.txt`, `-caption.txt`, `-pinned-comment.txt` |
| `CONTENT_RULES=v2` | the very old `-text.txt` with `TITLE:` labels |
