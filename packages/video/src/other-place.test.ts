import { test } from "node:test";
import assert from "node:assert/strict";
import { fromAnotherPlace } from "./freephotos";

test("a photo its own site places in another country is not used in a Nepal video", () => {
  const topic = "Why Nepal protects its wild elephants";
  assert.equal(fromAnotherPlace("african elephant bull in amboseli, kenya", topic), true);
  assert.equal(fromAnotherPlace("dolomites mountain sunset", "Why Nepal's clocks run 15 minutes ahead of India"), true);
  assert.equal(fromAnotherPlace("wild elephant in the grass", topic), false); // no place named: the picture check decides
  assert.equal(fromAnotherPlace("elephant, chitwan national park, not africa", topic), false);
  assert.equal(fromAnotherPlace("swiss alps", "Nepal's Himalaya vs the Swiss Alps"), false); // the video talks about it
  assert.equal(fromAnotherPlace("african elephant", "Why elephants never forget"), false); // not a Nepal video
});
