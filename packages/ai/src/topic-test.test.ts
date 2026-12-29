/** TOPIC TEST: the list and the AI take turns, each test topic is used once, and the checks can skip one. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { hasNepalLink } from "@dualflow/shared";
import { firstUsable, isTestTopic, TEST_TOPICS, testTopicsForTurn, turnTitles } from "./topic-test";
import { topicProblem } from "./topic";
import { repeatedTopic } from "./topic-repeat";

const env = {};
const at = (title: string) => ({ title, createdAt: new Date() });

test("10 topics about Nepal, no two about the same subject", () => {
  assert.equal(TEST_TOPICS.length, 10);
  TEST_TOPICS.forEach((t, i) => {
    assert.ok(hasNepalLink(t.title), t.title);
    assert.equal(topicProblem(t), "", t.title);
    assert.ok(t.hook.split(/\s+/).length <= 10, t.hook);
    assert.equal(repeatedTopic(t.title, TEST_TOPICS.slice(0, i).map((o) => at(o.title)), { hook: t.hook }), null, t.title);
  });
});

test("20 videos: 10 from the list and 10 from the AI, in turns, then only the AI", () => {
  const made: string[] = [];
  for (let n = 0; n < 24; n++) {
    const next = testTopicsForTurn(made, made.map(at), { env })[0];
    made.unshift(next ? next.title : `Zebra${n} quagga${n}`);
  }
  const order = made.reverse().map(isTestTopic);
  assert.deepEqual(order.slice(0, 20), Array.from({ length: 20 }, (_, i) => i % 2 === 0));
  assert.deepEqual(order.slice(20), [false, false, false, false]);
});

test("off switch, and a subject we made lately waits", () => {
  assert.deepEqual(testTopicsForTurn([], [], { env: { TOPIC_TEST: "off" } }), []);
  const left = testTopicsForTurn([], [at("Mustang's forbidden kingdom")], { env }).map((t) => t.title);
  assert.equal(left.length, 9);
  assert.ok(!left.some((t) => /Mustang/.test(t)));
});

test("a topic that fails a check is skipped; none left = null, so the AI picks", async () => {
  const noMustang = async (t: { title: string }) => (/Mustang/.test(t.title) ? "has only 0 picture(s)" : "");
  assert.equal((await firstUsable(TEST_TOPICS, [undefined, noMustang]))?.title, TEST_TOPICS[1]!.title);
  assert.equal(await firstUsable(TEST_TOPICS, [async () => "is wrong"]), null);
});

test("a failed video takes no turn: the next one is a list topic again, but not the same one", () => {
  const made = (title: string, status = "READY", format = "SHORT", source = "DIRECTOR", category: string | null = null) => ({ title, source, category, createdAt: new Date(), stories: [{ format, status }] });
  const failed = made(TEST_TOPICS[0]!.title, "FAILED");
  const next = testTopicsForTurn(turnTitles([failed]), [failed], { env });
  assert.equal(next[0]?.title, TEST_TOPICS[1]!.title);
  assert.deepEqual(turnTitles([made("a"), made("b", "READY", "LONG"), made("c", "READY", "SHORT", "USER"), made("d", "READY", "SHORT", "DIRECTOR", "politics")]), ["a"]);
});
