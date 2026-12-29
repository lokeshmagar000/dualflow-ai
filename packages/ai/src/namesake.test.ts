/** A car called "Dolphin" is not a page about the river dolphins (night of 2026-12-29). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { aboutTopic, isNamesake } from "./short-facts";

const DOLPHINS = "Why Nepal's dolphins are among Earth's rarest";
const MUSTANG = "Who dug the 10,000 Mustang caves in Nepal?";

test("products with the subject's name are refused", () => {
  assert.ok(!aboutTopic({ title: "BYD Dolphin", text: "The BYD Dolphin is a battery electric hatchback. It was launched in Nepal in 2023." }, DOLPHINS));
  assert.ok(isNamesake({ title: "Ford Mustang", text: "The Ford Mustang is a series of American automobiles. Sold in Nepal." }, MUSTANG));
  assert.ok(isNamesake({ title: "New version of BYD Dolphin in the Nepali market" }, DOLPHINS));
});

test("the real pages stay", () => {
  assert.ok(aboutTopic({ title: "South Asian river dolphin", text: "South Asian river dolphins are toothed whales found in Nepal, India and Bangladesh. The band of water they use is small." }, DOLPHINS));
  assert.ok(aboutTopic({ title: "Mustang Caves", text: "The Mustang Caves are a collection of some 10,000 man-made caves in Nepal." }, MUSTANG));
  assert.ok(!isNamesake({ title: "Dolphin census in Nepal's Karnali" }, DOLPHINS));
});

test("a topic about cars or films may use such pages", () => {
  assert.ok(!isNamesake({ title: "Kagbeni", text: "Kagbeni is a 2008 Nepali film." }, "Why Nepal's first digital film was shot in Kagbeni"));
});
