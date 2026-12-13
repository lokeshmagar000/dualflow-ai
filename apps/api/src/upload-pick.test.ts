import { test } from "node:test";
import assert from "node:assert/strict";
import { pickChannels } from "./upload-pick";

const chans = [
  { platform: "YOUTUBE", language: "ne" },
  { platform: "FACEBOOK", language: "ne" },
  { platform: "TIKTOK", language: "ne" },
];

test("no choice = every channel (the old behaviour)", () => {
  assert.equal(pickChannels(chans).length, 3);
});

test("only the ticked platforms", () => {
  assert.deepEqual(pickChannels(chans, ["FACEBOOK"]).map((c) => c.platform), ["FACEBOOK"]);
  assert.deepEqual(pickChannels(chans, ["YOUTUBE", "TIKTOK"]).map((c) => c.platform), ["YOUTUBE", "TIKTOK"]);
});

test("a platform with no channel gives nothing", () => {
  assert.equal(pickChannels(chans, ["INSTAGRAM"]).length, 0);
});
