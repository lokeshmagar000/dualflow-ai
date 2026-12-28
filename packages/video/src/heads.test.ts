import assert from "node:assert/strict";
import { test } from "node:test";
import { cropHead, headShares, matchHeads, readHead, type Head } from "./heads";

const frame = { width: 580, height: 1920 };
const share = (h: Head, c: { height: number }) => (h.y1 - h.y0) / c.height;
const inside = (h: Head, c: { x: number; y: number; width: number; height: number }) =>
  c.x >= 0 && c.y >= 0 && c.x + c.width <= h.width && c.y + c.height <= h.height && c.x <= h.x0 && c.x + c.width >= h.x1 && c.y <= h.y0 && c.y + c.height >= h.y1;

// A small, low tiger head in a wide photo and a deer portrait, as in the first sample.
const tiger: Head = { width: 3000, height: 2000, x0: 1000, y0: 1100, x1: 1300, y1: 1450 };
const deer: Head = { width: 2000, height: 3000, x0: 750, y0: 700, x1: 1250, y1: 1500 };

test("both heads get the same size and are whole", () => {
  const [a, b] = matchHeads([tiger, deer], frame)!;
  assert.ok(Math.abs(share(tiger, a) - share(deer, b)) < 0.01);
  assert.ok(inside(tiger, a) && inside(deer, b));
  // And the same height on the screen.
  const middle = (h: Head, c: { y: number; height: number }) => ((h.y0 + h.y1) / 2 - c.y) / c.height;
  assert.ok(Math.abs(middle(tiger, a) - middle(deer, b)) < 0.05);
});

test("a head that fills the photo, or is tiny in it, is not used", () => {
  assert.equal(headShares({ width: 2000, height: 1400, x0: 300, y0: 50, x1: 1500, y1: 1350 }, frame), null);
  assert.equal(headShares({ width: 3000, height: 2000, x0: 1000, y0: 1000, x1: 1040, y1: 1040 }, frame), null);
});

test("only a head that is (nearly) whole with a sensible box counts", () => {
  assert.deepEqual(readHead({ cut: "little", box_2d: [100, 200, 300, 400] }, 1000, 2000), { width: 1000, height: 2000, x0: 200, y0: 200, x1: 400, y1: 600, front: false });
  assert.equal(readHead({ cut: "much", box_2d: [100, 200, 300, 400] }, 1000, 2000), null);
  assert.equal(readHead({ cut: "little", box_2d: [300, 200, 100, 400] }, 1000, 2000), null);
  assert.equal(readHead({ cut: "little", box_2d: [1, 2] }, 1000, 2000), null);
  assert.equal(readHead(null, 10, 10), null);
});

test("one head alone stands whole near the middle of its half", () => {
  const c = cropHead(tiger, 0, frame)!;
  assert.ok(inside(tiger, c));
  const middle = ((tiger.y0 + tiger.y1) / 2 - c.y) / c.height;
  assert.ok(middle > 0.35 && middle < 0.5, String(middle));
});
