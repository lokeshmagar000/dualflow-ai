# The first picture (2027-01-01)

Owner's rule: the first scene and the spoken hook are one idea. The picture must make people curious.

- A locked script's `opening` is looked for FIRST. Before, a moving clip of the subject took over line 1, so the opening was never used.
- Of the pictures that pass the strict check, the one that makes a person stop and wonder wins (`bestFirstPicture` in
  `packages/video/src/stock.ts`). It is the same single request, only the order changes.
- Nothing found: the video starts as before. The log says `[opening]` with what was found.
- The big answer text (`payoffText`) now waits until the voice says it (`planPayoffPop` in `packages/video/src/v2build.ts`).
