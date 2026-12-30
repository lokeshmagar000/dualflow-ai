/** The video idea of a locked script: what it changes, and that nothing changes without it. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { splitLongShots } from "@dualflow/video";
import { directCamera, directionOf, inBothShapes, paceTimes } from "./direction";

const auto = { move: "pull", transition: "blur", focusPull: true } as const;

test("no idea: camera and pace stay as they were", () => {
  assert.equal(directionOf(null), null);
  assert.equal(directionOf({ subject: "yak" }), null);
  const camera = [auto, auto];
  assert.deepEqual(directCamera(camera, [{ order: 1 }, { order: 2 }], [{ move: "", transition: "" }, {}]), camera);
  assert.deepEqual(directCamera(camera, [{ order: 1 }, { order: 2 }], []), camera);
  const line = [{ startMs: 9000, endMs: 16000 }];
  assert.deepEqual(splitLongShots(line, ...paceTimes("")), splitLongShots(line));
  assert.deepEqual(splitLongShots(line, ...paceTimes("normal")), splitLongShots(line));
});

test("calm has fewer pictures than normal, fast has more", () => {
  const count = (pace: string) => splitLongShots([{ startMs: 9000, endMs: 16000 }], ...paceTimes(pace)).length;
  assert.deepEqual([count("calm"), count("normal"), count("fast")], [2, 3, 4]);
});

test("the planned camera is on the first picture of its line only, and the video starts with a hard cut", () => {
  const first = { ...auto, transition: "cut" } as const;
  const got = directCamera([first, auto, auto, auto], [{ order: 1 }, { order: 2 }, { order: 2 }, { order: 3 }], [{ move: "push", transition: "flash" }, { move: "still", transition: "whip" }, { move: "rise" }]);
  assert.deepEqual(got, [
    { move: "push", transition: "cut", focusPull: true },
    { move: "still", transition: "whip", focusPull: false },
    auto,
    { ...auto, move: "rise" },
  ]);
});

test("the thumbnail's own shape is searched first", async () => {
  const asked: boolean[] = [];
  assert.equal(await inBothShapes(true, async (upright) => { asked.push(upright); return upright ? null : "wide photo"; }), "wide photo");
  assert.deepEqual(asked, [true, false]);
  assert.equal(await inBothShapes(false, async () => null), null);
});
