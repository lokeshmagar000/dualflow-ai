# Real Nepal photos (Unsplash + Wikimedia Commons)

Added 2026-12-07. Pexels and Pixabay often return few, repeated pictures, and foreign people for
Nepal topics (for example foreign climbers in a Sherpa story). The video maker now also searches:

| Site | Key | What it adds | Credit |
| --- | --- | --- | --- |
| **Unsplash** | GitHub Secret `UNSPLASH_ACCESS_KEY` | Good-looking real photos, many from Nepal | "Photo by NAME on Unsplash" |
| **Wikimedia Commons** | none | Real photos of Nepali places, people and festivals | "Photo: NAME, LICENCE, Wikimedia Commons" |

Both give **photos only**. Moving clips still come from Pexels / Pixabay.

## How it works

1. For a Nepal video the new sites search "scene words + Nepal" (for example "porter carrying load Nepal").
2. Pictures from any site whose tags say Nepal (or a Nepali place) are checked first, and after the
   picture check they win over clips that are not tagged Nepal.
3. The Gemini picture check is unchanged and still decides. It now also fails foreign tourists or foreign
   climbers shown as Nepali people.
4. Credits go in the video description as one line: `📷 Photos: Unsplash: ... · Wikimedia Commons: ... (CC BY 4.0)`.
   Pexels and Pixabay need no credit, so they are not listed.
5. **No repeats:** a picture used by another video in the last 30 days is skipped. The Nepali and English
   videos of the same story can still share pictures.

## Licences

- Unsplash License: free in videos that earn money.
- Wikimedia: only **CC0, public domain and CC BY**. **CC BY-SA is skipped** (share-alike can require the whole
  video to use the same licence), and NC (non-commercial) / ND (no changes) are never used.

## Limits

- A new Unsplash key ("demo") allows **50 API requests an hour**. Each run uses at most 15 (searches +
  the "photo was used" ping Unsplash asks for), and stops early when Unsplash says few are left.
  Picture file downloads do not count. You can apply for "production" (5,000 an hour) on your
  Unsplash app page later.
- Wikimedia has no key. We send a clear user agent, as Wikimedia asks.

## Switches (GitHub → Settings → Secrets and variables → Actions → Variables)

| Variable | Default | Meaning |
| --- | --- | --- |
| `PICTURE_SOURCES` | (empty) | `classic` = only Pexels + Pixabay, exactly like before |
| `NO_REPEAT_DAYS` | 30 | days before a picture may be used again; `0` = off |
| `UNSPLASH_MAX_REQUESTS` | 15 | Unsplash requests per run |
