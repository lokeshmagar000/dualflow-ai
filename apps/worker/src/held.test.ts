/** VIDEO CHECK: a held video never hides the other language, and never makes a story ready alone. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { HELD_MARK } from "@dualflow/shared";
import { storyOutcome } from "./held";

const ready = { status: "READY", lastError: null };
const held = { status: "FAILED", lastError: `${HELD_MARK} the AI saw text over text at 0:03.` };

test("the story's state from its two videos", () => {
  assert.deepEqual(storyOutcome([ready, ready]), { status: "READY", lastError: null });
  assert.deepEqual(storyOutcome([ready, held]), { status: "READY", lastError: held.lastError });
  assert.equal(storyOutcome([held, held])?.status, "FAILED");
});

test("nothing is decided while one is being made, or when it failed for another reason", () => {
  assert.equal(storyOutcome([ready, { status: "GENERATING", lastError: null }]), null);
  assert.equal(storyOutcome([held, { status: "DRAFT", lastError: null }]), null);
  assert.equal(storyOutcome([ready, { status: "FAILED", lastError: "render: no disk space" }]), null);
  assert.equal(storyOutcome([]), null);
});
