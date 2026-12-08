import test from "node:test";
import assert from "node:assert/strict";
import { licenceOf, noRepeatDays, pictureIdOf, withPhotoCredits } from "./recent-pictures";

test("picture ids come back from the saved asset keys", () => {
  assert.equal(pictureIdOf("pixabay:123"), 123);
  assert.equal(pictureIdOf("unsplash:20000012345"), 20000012345);
  assert.equal(pictureIdOf("commons:0"), null); // news photos have no id
  assert.equal(pictureIdOf("mine:0"), null);
  assert.equal(pictureIdOf("pexels:abc"), null);
});

test("NO_REPEAT_DAYS: empty = 30, 0 = off", () => {
  const saved = process.env.NO_REPEAT_DAYS;
  try {
    process.env.NO_REPEAT_DAYS = "";
    assert.equal(noRepeatDays(), 30);
    process.env.NO_REPEAT_DAYS = "0";
    assert.equal(noRepeatDays(), 0);
    process.env.NO_REPEAT_DAYS = "14";
    assert.equal(noRepeatDays(), 14);
  } finally {
    if (saved === undefined) delete process.env.NO_REPEAT_DAYS;
    else process.env.NO_REPEAT_DAYS = saved;
  }
});

test("licence names", () => {
  assert.equal(licenceOf("pixabay"), "Pixabay Content License");
  assert.equal(licenceOf("unsplash"), "Unsplash License");
});

test("photo credits: one grouped line, replaced (not doubled) on a remake", () => {
  const credits = ["Photo by Ram K on Unsplash", "Photo by Ram K on Unsplash", "Photo: Hari B, CC BY 4.0, Wikimedia Commons"];
  const once = withPhotoCredits("Great facts.\n#nepal", credits, "en");
  assert.equal(once, "Great facts.\n#nepal\n\n📷 Photos: Unsplash: Ram K · Wikimedia Commons: Hari B (CC BY 4.0)");
  assert.equal(withPhotoCredits(once, credits, "en"), once);
  assert.equal(withPhotoCredits(once, [], "en"), "Great facts.\n#nepal");
  assert.match(withPhotoCredits("नमस्ते", credits, "ne"), /📷 फोटो: Unsplash: Ram K/);
  assert.equal(withPhotoCredits("Plain", [], "en"), "Plain");
});

test("Wikimedia Commons VIDEO clips get a credit too", () => {
  const out = withPhotoCredits("Facts.", ["Video: Hari B, CC BY 4.0, Wikimedia Commons"], "en");
  assert.match(out, /📷 Photos: Wikimedia Commons: Hari B \(CC BY 4\.0\)/);
});
