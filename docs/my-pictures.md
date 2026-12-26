# My pictures: your own photos and clips

Ideas page (under a waiting idea) and Ready page (under a finished topic).

| | |
|---|---|
| Photos | .jpg, .png, .webp, .heic (iPhone, turned into .jpg in the browser), up to 60 MB |
| Clips | .mp4, .mov, up to 200 MB. The first 30 seconds are used, without sound |
| How many | 15 for one topic |

## How a file travels

1. The browser sends it straight to Cloudflare R2. R2 only allows this when the bucket's **CORS rule** names the
   dashboard's address (see bulk-upload.md). After a move to a new address the old rule does not fit any more.
2. When R2 says no, the file goes through the dashboard in pieces of 4 MB (Vercel takes at most 4.5 MB per request),
   and the API joins them. So no Cloudflare setting is needed.

Code: `apps/web/src/lib/send-file.ts`, `apps/api/src/routes/mypictures.ts`, `r2Join` in `packages/storage/src/r2.ts`,
`easyClip` in `apps/worker/src/steps/mypictures.ts`. Pieces of a file that never finished are deleted after a day.
