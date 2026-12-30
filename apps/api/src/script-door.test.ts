/** The script door: who may come in, and what is added. (Through the real routes: scripts.test.ts.) */
import { test } from "node:test";
import assert from "node:assert/strict";
import { doorClosed, useDoor as openDoor, type DoorCall } from "./script-door";

const KEY = "k".repeat(40);

test("no key on the server, a short key, or a wrong key: closed", () => {
  assert.equal(doorClosed(`Bearer ${KEY}`, undefined)?.status, 503);
  assert.equal(doorClosed("Bearer ", "")?.status, 503);
  assert.equal(doorClosed("Bearer short", "short")?.status, 503);
  for (const wrong of [null, "", KEY, "Bearer ", `Bearer ${KEY}x`, `Bearer ${KEY.slice(1)}`, `Basic ${KEY}`]) assert.equal(doorClosed(wrong, KEY)?.status, 401);
  assert.equal(doorClosed(`Bearer ${KEY}`, `${KEY}\n`), null);
});

/** A pretend API that remembers what was asked. */
function pretend(scripts: object[]) {
  const asked: string[] = [];
  const call = (async (path: string) => {
    asked.push(path);
    return path === "/scripts/check" ? { problem: "", scripts } : { added: scripts.length };
  }) as DoorCall;
  return { asked, call };
}
const good = { id: "a", topic: "A", errors: [], warnings: [], clash: false, script: {} };

test("one script with an error: nothing is added", async () => {
  const p = pretend([good, { ...good, id: "b", errors: ["the text was changed"] }]);
  assert.equal((await openDoor({ text: "x", add: true, evenIfClash: true }, p.call)).status, 422);
  assert.deepEqual(p.asked, ["/scripts/check"]);
});

test("a clash needs an extra yes, and add must be exactly true", async () => {
  const p = pretend([{ ...good, clash: true }]);
  assert.equal((await openDoor({ text: "x", add: true }, p.call)).status, 409);
  assert.equal((await openDoor({ text: "x", add: "true" }, p.call)).status, 200);
  assert.deepEqual(p.asked, ["/scripts/check", "/scripts/check"]);
  assert.equal((await openDoor({ text: "x", add: true, evenIfClash: true }, p.call)).status, 201);
});

test("bad input never reaches the API", async () => {
  const p = pretend([]);
  assert.equal((await openDoor(null, p.call)).status, 400);
  assert.equal((await openDoor({ text: 5 }, p.call)).status, 400);
  assert.equal((await openDoor({ text: "x".repeat(500_001) }, p.call)).status, 413);
  assert.deepEqual(p.asked, []);
});
