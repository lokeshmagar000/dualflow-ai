/** FIRST PICTURE: of the right pictures the one that makes people curious wins, and the strict rules stay. No network. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { bestFirstPicture, checkPictures, setPictureChecker } from "./stock";

test("the picture check gets the spoken hook only for the first picture", async () => {
  const realFetch = globalThis.fetch;
  const asked: string[] = [];
  globalThis.fetch = (async () => new Response(new Uint8Array([1]), { headers: { "content-type": "image/jpeg" } })) as typeof fetch;
  setPictureChecker(async (_p, instructions) => (asked.push(instructions), { pass: [2, 1], cost: { provider: "test", units: 1, unitType: "requests", usd: 0 } }), true);
  try {
    const list = [1, 2].map((id) => ({ id, kind: "video", preview: `https://x.test/${id}.jpg`, tags: "cobra" })) as unknown as Parameters<typeof checkPictures>[0];
    const passed = await checkPictures(list, "a raised cobra", "cobras", { hook: "यो गोमन नाचिरहेको होइन।" });
    assert.deepEqual(passed.map((c) => c.id), [2, 1], "the checker's order is kept");
    await checkPictures(list, "a raised cobra", "cobras");
  } finally {
    setPictureChecker(null);
    globalThis.fetch = realFetch;
  }
  assert.ok(asked[0]!.includes("यो गोमन नाचिरहेको होइन।") && asked[0]!.includes("Be STRICT"));
  assert.ok(!asked[1]!.includes("FIRST thing a viewer sees") && asked[1]!.includes("wildlife-documentary quality"));
});

test("a surprising picture never beats a right one", () => {
  assert.match(bestFirstPicture("x"), /Never pass a picture only because it is surprising/);
});
