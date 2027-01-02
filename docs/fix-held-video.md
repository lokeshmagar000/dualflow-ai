# Fix a held video: see the mistake, change one picture, or remove it

Scripts page, **Needs a look**. Since 2027-01-02.

The video check looks at every finished video. When a wrong picture is still there after one repair, the video is held back.
Before, the page only showed the reason as one line of text, and the only way on was to make the whole video again.

## What you see

For each fault: the time, the line of the script, what the AI saw, what the picture had to show, and what was searched for.

## What you can do

| Button | What happens |
|---|---|
| **Remove** | The failed video and its files go. The script moves to **Used**, so the topic is not written twice |
| **Fix this picture**, then **Fix and retry** | You change what the picture must show and the search words (English), or add your own photo. Only the wrong pictures are new: the voice, the words and the good pictures stay |
| **Open and retry**, then **Try again** | Everything again with the same script: new voice, all pictures searched again. Pictures you changed before stay changed |

The **spoken words can not be changed here**. They were checked and locked; other words need a new script.

## Good to know

- Videos held before this was live have no saved pictures. Fix and retry then searches the other lines again too, and the page says so.
- A picture that was called wrong is never used again, in any video.
- The new video is checked again. It can be held again, for example when the search finds nothing better: then use your own photo.
- Your own photo stays on for the whole line.
- A fault in the text on the screen (not a picture) can only be tried again.
- The good pictures are saved for shorts from the Scripts page. Full videos search all pictures again.

## Where the code is

| | |
|---|---|
| Reading the reason, finding the line, changing the plan | `packages/shared/src/held.ts` |
| `POST /stories/:id/fix-pictures`, the faults in `GET /scripts` and `GET /stories/:id` | `apps/api/src/held.ts` |
| The page | `apps/web/src/components/HeldFix.tsx` |
| Saving the good pictures and joining them with the new ones | `apps/worker/src/steps/kept-pictures.ts` (files in `stories/<id>/<language>/kept/`, deleted when the video is good) |

No database change. The exact times are in `Variant.style.held`, the owner's change is marked with `fixedAt` in `Story.visualPlan`.
Only the render step is queued, with the same run number, because the voice file belongs to that run.
