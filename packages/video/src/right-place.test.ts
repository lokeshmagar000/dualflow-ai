import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { foreignUniform, namesPlace, placeRule, placesOfStory, wrongPlace } from "./right-place";
import { resetCommons } from "./freephotos";
import { findCheckedMedia, findPhoto, setPictureChecker } from "./stock";

const names = (subject: string, title: string) => placesOfStory(subject, title).map((p) => p.en[0]);
const muktinath = placesOfStory("the Jwala Mai flame at Muktinath temple", "");

test("the story's place comes from its subject; an animal or a person of a place is not a place", () => {
  assert.deepEqual(names("Muktinath Temple", "x"), ["Muktinath"]);
  assert.deepEqual(names("", "Why Nepal's Lukla Airport runway terrifies pilots"), ["Lukla"]);
  assert.deepEqual(names("one-horned rhino", "Why the rhinos of Chitwan came back"), []);
});

test("a picture of another place is never used, a picture of the place or its area is", () => {
  const right = { places: muktinath };
  assert.equal(wrongPlace("namche bazaar village, nepal, everest region", "temple in the mountains", right), true);
  assert.equal(wrongPlace("muktinath temple, mustang, nepal", "temple", right), false);
  assert.equal(wrongPlace("dry valley in mustang, nepal", "valley", right), false);
  assert.equal(wrongPlace("butter lamps in a temple", "butter lamps", right), false); // no place named: the picture check decides
  assert.equal(wrongPlace("phewa lake, pokhara", "plane from Pokhara to Jomsom", right), false); // the line names it
  assert.equal(wrongPlace("jomsom airport", "Mustang from above", { places: placesOfStory("Mustang", "") }), false); // Jomsom lies in Mustang
  assert.equal(wrongPlace("kathmandu street", "a lake in Pokhara", undefined), true); // no story place, but the line names one
  assert.equal(wrongPlace("kathmandu street", "a busy street", undefined), false);
});

test("a building or landscape from somewhere else never stands for Lumbini (full video of 2026-12-26)", () => {
  const right = { places: placesOfStory("Lumbini monasteries", "") };
  const line = "buddhist monastery lumbini nepal. monasteries of many countries in Lumbini";
  for (const no of ["temple, gate, china, guizhou", "whitby abbey, ruins, england", "meteora, monastery, greece", "monastery, cliff, aerial", "palace, architecture, mysore, india", "countryside, field, sky", "alps, mountains, path, meadow", "mountain peak, clouds"])
    assert.equal(wrongPlace(no, line, right), true, no);
  for (const yes of ["world peace pagoda lumbini", "monastery, nepal", "monk, monastery, prayer", "butter lamps, temple", "prayer flags, sky", "bamboo scaffolding", "himalaya mountain, snow", "hikers, people, mountain"])
    assert.equal(wrongPlace(yes, line, right), false, yes);
  // The Chinese monastery IN Lumbini is not a temple in China; a line about China itself may show China.
  assert.equal(wrongPlace("chinese temple, china", "chinese monastery lumbini nepal", right), true);
  assert.equal(wrongPlace("great wall, china, architecture", "the great wall of china", right), false);
  // A story without a known place: as before.
  assert.equal(wrongPlace("temple, gate, china", "a temple", undefined), false);
});

test("frame 1 and the thumbnail: the picture's own words must name the place", () => {
  const strict = { places: muktinath, strict: true };
  for (const no of ["village in the mountains, nepal", "dry valley in mustang", "namche bazaar"]) assert.equal(wrongPlace(no, "Muktinath temple", strict), true, no);
  assert.equal(wrongPlace("Muktinath-temple-108-spouts", "Muktinath temple", strict), false);
  assert.ok(namesPlace("Tenzing-Hillary Airport, Nepal", placesOfStory("Lukla Airport", "")));
});

test("the picture check hears which place it is, and nothing when the story has none", () => {
  assert.match(placeRule({ places: muktinath }), /Muktinath \(Mustang district\)/);
  assert.equal(placeRule(undefined), "");
});

test("scene and thumbnail searches: Namche Bazaar is not Muktinath, even when the picture check passes everything", async () => {
  const realFetch = globalThis.fetch;
  const warn = console.warn;
  console.warn = () => {};
  process.env.PIXABAY_API_KEY = "test-key";
  process.env.PICTURE_SOURCES = "classic"; // only Pixabay
  resetCommons();
  const tags = ["namche bazaar, nepal, temple", "temple, nepal", "muktinath, temple, nepal"];
  const hits = tags.map((t, i) => ({ id: i + 1, pageURL: `https://pixabay.example/${i + 1}`, tags: t, largeImageURL: `https://cdn.example/${i + 1}.jpg`, webformatURL: `https://cdn.example/s-${i + 1}.jpg`, imageWidth: 2000, imageHeight: 3000 }));
  globalThis.fetch = (async (url: string) => {
    if (url.includes("/api/videos/")) return new Response(JSON.stringify({ hits: [] }));
    if (url.includes("/api/")) return new Response(JSON.stringify({ hits }));
    return new Response("x", { headers: { "content-type": "image/jpeg" } });
  }) as typeof fetch;
  const asked: string[] = [];
  setPictureChecker(async (list, instructions) => {
    asked.push(instructions);
    return { pass: list.map((_, i) => i + 1), cost: { provider: "t", units: 0, unitType: "x", usd: 0 } };
  }, true);
  const dir = () => mkdtempSync(path.join(tmpdir(), "place-"));
  const scene = (place?: { places: typeof muktinath; strict?: boolean }, used = new Set<number>()) => findCheckedMedia(["temple nepal"], "a temple", "Nepal's temple", "SHORT", dir(), "a", used, 0, { place });
  const thumb = (used: Set<number>) => findPhoto("temple nepal", true, dir(), "t", used, { mustShow: "the temple", topic: "Nepal's temple", place: { places: muktinath, strict: true } });
  try {
    assert.equal((await scene())?.id, 1); // no known place in the story: as before
    assert.equal((await scene({ places: muktinath }, new Set([3])))?.id, 2);
    assert.match(asked.at(-1)!, /THE PLACE of this video is Muktinath/);
    assert.equal((await scene({ places: muktinath, strict: true }))?.id, 3);
    assert.equal(await scene({ places: muktinath, strict: true }, new Set([3])), null);
    assert.equal((await thumb(new Set()))?.id, 3);
    assert.equal(await thumb(new Set([3])), null); // no photo is better than the wrong place
  } finally {
    globalThis.fetch = realFetch;
    console.warn = warn;
    setPictureChecker(null);
    delete process.env.PICTURE_SOURCES;
  }
});

test("a Nepali soldier is never a soldier of another army (owner, 2026-12-29)", () => {
  const topic = "Why Nepal's army guards its national parks";
  const say = "nepali soldier. a Nepali soldier on patrol";
  for (const no of ["soldier, army, rifle", "us army, soldiers, usa", "indian army, parade, india", "police officer, street", "british army, marching"]) assert.equal(foreignUniform(no, say, topic), true, no);
  for (const yes of ["nepal army, soldier", "soldiers in kathmandu", "gurkha soldiers, british army", "tiger, india, wildlife", "ant, macro", "marine fossil, ammonite", "farmer, rice field"]) assert.equal(foreignUniform(yes, say, topic), false, yes);
  assert.equal(foreignUniform("british army, soldiers", "soldiers of the british army", topic), false); // the line speaks of them
  assert.equal(foreignUniform("soldier, army, rifle", "a soldier", "The history of Rome"), false); // not a Nepal story
});
