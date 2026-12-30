/** The check of the GitHub key, with a pretend GitHub. */
import { test, beforeEach, afterEach, mock } from "node:test";
import assert from "node:assert/strict";
import { githubKey, triggerQuietly } from "./github";

const saved = { ...process.env };
let answer: () => Response | Promise<Response>;
let calls = 0;
let n = 0;
beforeEach(() => {
  process.env.GITHUB_REPO = "someone/repo";
  process.env.GITHUB_DISPATCH_TOKEN = `key-${n++}`; // a new key each time: the answer is remembered per key
  calls = 0;
  mock.method(globalThis, "fetch", async () => (calls++, answer()));
});
afterEach(() => { mock.restoreAll(); process.env = { ...saved }; });

test("a good key: works until the date GitHub gives, and is asked once in 10 minutes", async () => {
  answer = () => new Response("{}", { headers: { "github-authentication-token-expiration": "2027-01-05 19:56:13 UTC" } });
  const now = Date.now();
  assert.deepEqual(await githubKey(now), { state: "ok", expiresAt: "2027-01-05T19:56:13.000Z" });
  await githubKey(now + 9 * 60_000);
  assert.equal(calls, 1);
  await githubKey(now + 11 * 60_000);
  assert.equal(calls, 2);
});
test("no end date, refused, no answer, and no key", async () => {
  answer = () => new Response("{}");
  assert.deepEqual(await githubKey(), { state: "ok", expiresAt: null });
  process.env.GITHUB_DISPATCH_TOKEN = "old";
  answer = () => new Response("{}", { status: 401 });
  assert.equal((await githubKey()).state, "refused");
  process.env.GITHUB_DISPATCH_TOKEN = "busy";
  answer = () => { throw new Error("timeout"); };
  assert.equal((await githubKey()).state, "unknown", "GitHub being down does not mean that the key is bad");
  delete process.env.GITHUB_DISPATCH_TOKEN;
  assert.equal((await githubKey()).state, "missing");
});
test("an expired key: the page gets plain words, not GitHub's raw answer", async () => {
  delete process.env.AUTO_RUN_ON_NEW_STORY;
  answer = () => new Response('{"message":"Bad credentials"}', { status: 401 });
  const r = await triggerQuietly({ warn: () => {} });
  assert.equal(r.started, false);
  assert.match(r.message, /key is wrong or has expired/);
  assert.doesNotMatch(r.message, /Bad credentials|\{/);
});
