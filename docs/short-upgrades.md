# Small upgrades for shorts, part 1 of 4 (2026-12-25)

From the owner's free-upgrade list, rows 1, 5, 7 and 12. Row 13 (separate text per platform) is **not** built:
the owner's rule of 11 December is one .txt per video, so we ask first.

| What | Before | Now |
| --- | --- | --- |
| First 8 seconds | A picture could stay for 3-4 s | A new view about every 2 s. No picture for a piece = a closer crop of the one before it. |
| Hook text | Slid in after the first frame | All of it is on frame 1, with a shade behind it (frame 1 is what people see while scrolling) |
| Last question | One kind | 4 kinds in turn: choose, dare, place, who. The title decides, so both languages get the same kind. |
| Compare / timeline graphic | Never in normal shorts | At most 1 per short, never on the first or last line. Every number must be in the checked facts. It replaces the number card of that line. |

Only V3 shorts change. Person shorts get the first two rows only.

Also fixed for every video, with no switch (found while checking the sample):
- Timeline: the last date stayed half see-through, and ०-९ was drawn as 0-9 (our English font does that).
- Captions stay low, and the payoff text waits, while a facts graphic is on screen.

Cost: $0. More views in the first 8 s can mean more picture checks per video; the amount is not measured yet.

What to look for in the night log: `[first 8 s] en: N views from M pictures` and `[cards]`.

Code: `packages/shared/src/short-upgrades.ts`, `fastStart` and `reframeHeld` (`packages/video/src/v2build.ts`).

## Off switch

`SHORT_UPGRADES=off` (GitHub Actions variable) = the table above as before. `RETENTION_RULES=off` turns it off too.
