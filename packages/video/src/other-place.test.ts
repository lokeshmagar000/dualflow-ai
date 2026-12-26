import { test } from "node:test";
import assert from "node:assert/strict";
import { aboutSomethingElse, fromAnotherPlace } from "./freephotos";

test("a photo its own site places in another country is not used in a Nepal video", () => {
  const topic = "Why Nepal protects its wild elephants";
  assert.equal(fromAnotherPlace("african elephant bull in amboseli, kenya", topic), true);
  assert.equal(fromAnotherPlace("dolomites mountain sunset", "Why Nepal's clocks run 15 minutes ahead of India"), true);
  assert.equal(fromAnotherPlace("wild elephant in the grass", topic), false); // no place named: the picture check decides
  assert.equal(fromAnotherPlace("elephant, chitwan national park, not africa", topic), false);
  assert.equal(fromAnotherPlace("swiss alps", "Nepal's Himalaya vs the Swiss Alps"), false); // the video talks about it
  assert.equal(fromAnotherPlace("african elephant", "Why elephants never forget"), false); // not a Nepal video
});

test("a picture with somebody's own message, or of land that Nepal does not have, is not used", () => {
  const topic = "Three amazing facts about Mount Everest, climber on the summit";
  assert.equal(aboutSomethingElse("vegan climber with a flag on the summit of mount everest", topic), true);
  assert.equal(aboutSomethingElse("man walking in the desert", topic), true);
  assert.equal(aboutSomethingElse("desert landscape in upper mustang, nepal", topic), false);
  assert.equal(aboutSomethingElse("climber on a snowy ridge", topic), false);
  assert.equal(aboutSomethingElse("ocean waves", "Nepal's Kali Gandaki fossils were once under an ocean"), false); // the video says it
  assert.equal(aboutSomethingElse("sand dunes", "Why camels store fat"), false); // not a Nepal video
});
