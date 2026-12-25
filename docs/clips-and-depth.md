# More moving clips, photo depth and the new thumbnail (part 4)

Free upgrades, part 4 of 4 (25 Dec 2026). Everything runs on our own machine: no new AI requests and no cost.

## What changes

1. **Our own list of clips.** `packages/video/src/nepal-clips.json` holds 99 free Pixabay clips: 76 filmed in Nepal and 23 of animals
   and things (red panda, tiger, oil lamps). Each one was looked at (its preview picture and its page's words) before it went in. The file has only the clip's number
   and our own words for it, never the clip itself.
   When a line of a Nepal story needs a picture, clips from this list that match the search words join the candidates.
   They still go through the picture check and the 30-day no-repeat.
2. **Photo depth.** In a short, the camera moves *through* a photo: near things move more than far things.
   `packages/video/python/photo_depth.py` makes a small clip from each photo with the free model Depth Anything V2 Small (Apache-2.0).
3. **Number behind the subject.** When a thumbnail headline has a number and the photo has space above the subject
   (sky above a peak, space above an animal), the number stands behind the subject. When there is no good place, or a digit would be covered too much, the thumbnail looks as before.

## Switches (GitHub repository variables)

| Variable | Value | Effect |
| --- | --- | --- |
| `CLIP_LIBRARY` | `off` | Only the normal search, as before |
| `PHOTO_DEPTH` | `off` | Photos move flat, as before |
| `THUMB_DEPTH` | `off` | Thumbnails as before |

If the model download, Python or one photo fails, the photo or thumbnail is made as before. The video is never stopped.

## What to look for in the night log

- `[depth] ne: 9 of 9 photos move with depth (47 s)`
- `[depth] en thumbnail: 8,849 stands behind the subject (16% covered)` or `no good place behind the subject, design as before`
- `[render] ne moving clips: N% of shots` should go up over some days.

## Adding a clip to the list

Add one line with the number from the clip's Pixabay page and 2 or more true words. Write `nepal` only when its page says it was filmed in Nepal.
Watch out for look-alikes: the free rhino clips are all white rhinos from Africa (two horns), so there is no rhino in the list.
The one-horned rhino of Chitwan is a different animal.

## Not in full videos

Full videos (4-5 min) keep flat photos: 60 or more photos would take many extra minutes. They do use the clip list. The shorts cut from them keep today's thumbnail.

## Fixed after the test video of 25 Dec

- Pictures with somebody's own message (a climber with a "VEGAN" flag) and land that Nepal does not have (desert, beach) are left out: first by the photo site's own words (`aboutSomethingElse` in `freephotos.ts`), then by the picture check. `ON_SUBJECT=off` = the word filter is off.
- The pill says "Follow for more facts" instead of "Follow for Part 2". A series still names its next number ("Follow for Nepal Fact #13").
