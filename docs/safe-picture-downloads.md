# Safe picture downloads

**On by default since 16 Dec 2026.** Switch: GitHub repository variable `PICTURE_DOWNLOAD`.

| `PICTURE_DOWNLOAD` | What happens when a picture will not download |
| --- | --- |
| *(empty, default)* | Wait and try again (2 more tries). If it still fails, use the next picture that passed the picture check. If none of them downloads, the scene gets a backup picture. The video always continues. |
| `strict` | Old way: one try, and the error stops the whole video (the story fails). |

## Why

On the night of 15-16 Dec, two stories ("national flower" and "one-horned rhinos") failed at the
**render** step with `Download failed (429)`. 429 means the picture site said "too many requests".
One picture would not download, and that single picture stopped the whole video. The next
tries picked the same picture again, so they failed too.

## Details

- Busy answers (429 or 5xx) and network errors are tried again after 3 s, then 10 s. A
  `Retry-After` header from the site wins, up to 20 s.
- Downloads from Wikimedia (`upload.wikimedia.org`) go one at a time, so we don't flood it.
- The error now names the site, for example `Download failed (429 from upload.wikimedia.org)`,
  so the log shows which site refused.
