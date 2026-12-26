# Map of Nepal, counting numbers, real sounds and looks (2026-12-25)

Part 3 of the free upgrades. Cost: $0, no extra AI request.

| What | Before | Now | Off switch (GitHub Actions variable) |
| --- | --- | --- | --- |
| Map | None | A short about ONE known place of Nepal flies from above Asia to that place (3.3-4 s, once) | `MAP_ZOOM=off` |
| Numbers | Digits roll, cut off hard | The number comes up, counts like a meter, lands left to right, then the line and label | `COUNT_UP=off` |
| Sounds | Made by code | Real recordings for whoosh, pop, riser, impact and card (cinematic look only) | `REAL_SOUNDS=off` |
| Looks | One design | Three more are ready: `magazine`, `cinema`, `pop` | `VIDEO_LOOKS` empty = only `documentary`, as before |

`VIDEO_LOOKS="documentary, cinema"` lets each story get one of the named designs. Both languages of a story get the same one.

## The map

- **Which place:** `packages/shared/src/map-places.ts` is a list with coordinates written by hand. The AI never gives a coordinate.
  The place must be the only known one in the topic title, or else the only one in the script. Two places, or an unknown one = no map.
- **When:** the pin lands as the voice says the name. Never on the hook, a card, the payoff or the last 3 seconds. No free time = no map.
- **Not in** full videos, shorts cut from them, or news.
- **New place:** add a line to the list. `looks-map.test.ts` fails when it is outside the border.

### Checked

- Each place was compared with district borders and free elevation data. Cho Oyu and Limpiyadhura stand on the border itself.
- The border (owner's choice: red) has Limpiyadhura, Kuti, Gunji and Kalapani inside, like the government map of 2020.
  Area 148,009 km2, official 147,516 (0.3% more). It was NOT compared line by line with the Survey Department's map.
- Only Nepal's own border is drawn.

### Sources

- Border and provinces: `nepalboundariespy` 0.1.0 (MIT; it does not name its own source).
- Ground: Terrain Tiles on AWS (SRTM, GMTED2010, ETOPO1), shaded by our own script.
- Sounds: SFX Kit by Wyzowl, CC0 (`packages/video/src/sounds/README.md`).

## Look in the log

`[map] ne: Machapuchare, 3.6-7.6 s`, or `no free time for the map`.
