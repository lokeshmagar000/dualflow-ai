# Full photo thumbnails (2026-12-22)

**The problem:** the sharp photo was only in the middle of a tall thumbnail. The top and bottom were a blurred, dark
copy of the same photo, with sun rays and a red glow on top.

**Now:** one sharp photo fills the whole frame, as in the most-viewed YouTube Shorts.
- Few words: a number is the biggest and yellow; without a number the last word is yellow.
- Behind the words: a light blur that fades out softly, and a light dark shade. Nothing else covers the photo.
- The picture check (same Gemini request as before) also says where the subject is from left to right, so a wide photo
  is cropped around the animal, face or peak.
- The words go to the top when the subject is at the bottom (tall), or to the right when it is on the left (wide).
- No sun rays, coloured frame, sparks or series ribbon. The series number stays in the title.
- No photo and no video frame: the older styles are used.

Settings (repository variables): `THUMB_LOOK=old` = the look before. Code: `packages/video/src/remotion/ThumbnailFull.tsx`.
