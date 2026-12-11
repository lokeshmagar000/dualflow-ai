import assert from "node:assert/strict";
import { test } from "node:test";
import { retryTemporary } from "./retry";

const noWait = async () => {};
class Permanent extends Error {}

test("retry: a busy service that answers on the 2nd try gives the answer", async () => {
  let calls = 0;
  const waited: number[] = [];
  const value = await retryTemporary(
    async () => {
      calls++;
      if (calls === 1) throw new Error("Gemini is busy right now (HTTP 503). Will retry.");
      return "topic";
    },
    { waitsMs: [30_000, 90_000], sleep: async (ms) => void waited.push(ms) },
  );
  assert.equal(value, "topic");
  assert.equal(calls, 2);
  assert.deepEqual(waited, [30_000]);
});

test("retry: still busy after every try gives back the last error", async () => {
  let calls = 0;
  await assert.rejects(
    retryTemporary(async () => {
      calls++;
      throw new Error(`busy ${calls}`);
    }, { waitsMs: [1, 1], sleep: noWait }),
    /busy 3/,
  );
  assert.equal(calls, 3);
});

test("retry: a permanent error (wrong key, daily limit) is not tried again", async () => {
  let calls = 0;
  await assert.rejects(
    retryTemporary(async () => {
      calls++;
      throw new Permanent("wrong key");
    }, { waitsMs: [1, 1], sleep: noWait, isPermanent: (e) => e instanceof Permanent }),
    Permanent,
  );
  assert.equal(calls, 1);
});

test("retry: no waits means one try only", async () => {
  let calls = 0;
  await assert.rejects(retryTemporary(async () => { calls++; throw new Error("x"); }, { waitsMs: [], sleep: noWait }));
  assert.equal(calls, 1);
});
