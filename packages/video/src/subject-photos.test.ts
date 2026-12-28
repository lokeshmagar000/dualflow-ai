import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { aboutSomethingElse, commonsJson, commonsSubjectPhotos, CommonsBusyError, resetCommons, tagsNameSubject } from "./freephotos";
import { countSubjectPictures, findCheckedMedia, setPictureChecker } from "./stock";
import { qualityCheck, smallMeasures, unsupportedNumbers } from "./cinema";

const realFetch = globalThis.fetch;
const warn = console.warn;
test.beforeEach(() => {
  resetCommons();
  console.warn = () => {};
  delete process.env.UNSPLASH_ACCESS_KEY;
  delete process.env.PEXELS_API_KEY;
  process.env.PIXABAY_API_KEY = "test-key";
});
test.afterEach(() => {
  globalThis.fetch = realFetch;
  console.warn = warn;
  setPictureChecker(null);
});

const busy = () => new Response(JSON.stringify({ error: { code: "cirrussearch-too-busy-error", info: "Search is currently too busy." } }));
const page = (pageid: number, name: string) => ({
  pageid,
  title: `File:${name}.jpg`,
  imageinfo: [{ thumburl: `https://upload.example/1920px-${pageid}.jpg`, width: 3000, height: 4000, thumbwidth: 1920, thumbheight: 2560, extmetadata: { LicenseShortName: { value: "CC BY 4.0" }, Artist: { value: "A" } } }],
});
const pages = (...list: ReturnType<typeof page>[]) => new Response(JSON.stringify({ query: { pages: Object.fromEntries(list.map((p) => [p.pageid, p])) } }));

test("Commons 'too busy' (HTTP 200 with an error inside) is asked again, and never read as '0 photos'", async () => {
  let calls = 0;
  globalThis.fetch = (async () => (++calls === 1 ? busy() : pages(page(1, "Tahr")))) as typeof fetch;
  const data = await commonsJson<{ query: { pages: object } }>({ generator: "search" }, [0]);
  assert.equal(Object.keys(data.query.pages).length, 1);
  globalThis.fetch = (async () => busy()) as typeof fetch;
  await assert.rejects(commonsJson({ generator: "search" }, [0]), CommonsBusyError);
});

test("the subject's photos come from its category and file names when the search stays busy, but the count is not sure", async () => {
  globalThis.fetch = (async (url: string) => {
    const q = new URL(url).searchParams;
    if (q.get("generator") === "search") return new Response(JSON.stringify({ error: { code: "internal_api_error" } }));
    if (q.get("gaiprefix") === "Himalayan_Tahr") return pages(page(2, "Himalayan Tahr of Kedarnath"));
    return pages();
  }) as typeof fetch;
  const found = await commonsSubjectPhotos("the Himalayan tahr", true);
  assert.deepEqual(found.photos.map((p) => p.sourceUrl.includes("Kedarnath")), [true]);
  assert.equal(found.sure, false);
});

test("tags must name the subject itself: Himalayan hikers are not a Himalayan tahr", () => {
  assert.ok(tagsNameSubject("Himalayan Tahr of Kedarnath Wildlife Sanctuary", "Himalayan tahr"));
  assert.ok(!tagsNameSubject("hikers, himalayan, nepal, mountains", "Himalayan tahr"));
  assert.ok(tagsNameSubject("ammonite fossil on rock", "sea fossils of Mustang"));
  assert.ok(!tagsNameSubject("snail, sea, beach", "ammonite"));
  assert.ok(tagsNameSubject("yaks, snow", "yak"));
  // 2026-12-28: a Christmas calendar counted as "the Bikram Sambat calendar of Nepal".
  const calendar = "the Bikram Sambat calendar of Nepal";
  assert.ok(!tagsNameSubject("advent calendar, christmas, gifts", calendar));
  assert.ok(!tagsNameSubject("calendar, 2016, new year", "calendar"));
  assert.ok(tagsNameSubject("old nepali calendar page", calendar));
  assert.ok(tagsNameSubject("Bikram calendar 2080", calendar));
  assert.ok(aboutSomethingElse("advent calendar, gifts, winter", "Nepal's calendar"));
  assert.ok(aboutSomethingElse("clock, happy new year, 2016", "Nepal's calendar"));
  assert.ok(!aboutSomethingElse("nepali new year, bhaktapur, nepal", "Nepal's calendar"));
  assert.ok(!aboutSomethingElse("christmas lights", "Why Christmas is a holiday in Nepal"));
});

const pixabayVideos = (tags: string[]) =>
  new Response(JSON.stringify({ hits: tags.map((t, i) => ({ id: i + 1, pageURL: `https://pixabay.example/${i + 1}`, tags: t, duration: 10, videos: { medium: { url: `https://cdn.example/${i + 1}.mp4`, width: 1080, height: 1920, size: 1, thumbnail: `https://cdn.example/thumb-${i + 1}.jpg` } } })) }));

test("the picture named as the subject wins, even when the AI check also passes hikers", async () => {
  process.env.PICTURE_SOURCES = "classic";
  try {
    globalThis.fetch = (async (url: string) => {
      if (url.includes("/api/videos/")) return pixabayVideos(["himalayan, hikers, cliff, nepal", "tahr, goat"]);
      if (url.includes("/api/")) return new Response(JSON.stringify({ hits: [] }));
      return new Response("x", { headers: { "content-type": "image/jpeg" } });
    }) as typeof fetch;
    setPictureChecker(async (list) => ({ pass: list.map((_, i) => i + 1), cost: { provider: "t", units: 0, unitType: "x", usd: 0 } }), true);
    const run = (subject?: string) => findCheckedMedia(["himalayan cliff"], "a tahr", "Tahr of Nepal", "SHORT", mkdtempSync(path.join(tmpdir(), "s-")), "a", new Set(), 0, { subject });
    assert.equal((await run("Himalayan tahr"))?.id, 2);
    assert.equal((await run())?.id, 1); // without a subject: as before
  } finally {
    delete process.env.PICTURE_SOURCES;
  }
});

test("topic check: counts only pictures named as the subject; a site that fails makes the count unsure", async () => {
  globalThis.fetch = (async (url: string) => {
    if (url.includes("/api/videos/")) return pixabayVideos(["goat, hill", "tahr, goat"]);
    if (url.includes("pixabay.com")) return new Response(JSON.stringify({ hits: [] }));
    return pages(page(7, "Nilgiri tahr"), page(8, "A hill"));
  }) as typeof fetch;
  assert.deepEqual(await countSubjectPictures("Himalayan tahr", 5), { count: 2, sure: true });
  assert.equal((await countSubjectPictures("Himalayan tahr", 1)).count, 1); // stops early
  globalThis.fetch = (async () => new Response("", { status: 500 })) as typeof fetch;
  resetCommons();
  assert.deepEqual(await countSubjectPictures("Himalayan tahr", 5), { count: 0, sure: false });
});

test("quality report: a video without its subject is no longer 'all good'", () => {
  const base = {
    language: "en" as const, hookLines: ["Tahr"], shots: [1, 2, 3, 4].map((n) => ({ id: `p:${n}`, checked: true, lowRes: false, durationMs: 2000 })),
    spokenLines: ["Could you climb this?"], captionWords: [], facts: [], cards: [], lastPurpose: "loop_back", musicVolume: 0.2, logoScale: 0.7,
  };
  const bad = (subject: { name: string; shown: number; first: boolean }) => qualityCheck({ ...base, subject }).items.filter((i) => !i.ok).map((i) => i.key);
  assert.deepEqual(bad({ name: "Himalayan tahr", shown: 0, first: false }), ["subject"]);
  assert.deepEqual(bad({ name: "Himalayan tahr", shown: 3, first: false }), ["subject"]);
  assert.deepEqual(bad({ name: "Himalayan tahr", shown: 2, first: true }), []);
});

test("small numbers are checked when they measure something, in both languages", () => {
  assert.deepEqual(smallMeasures("It jumps eight meters"), ["8 meters"]);
  assert.deepEqual(smallMeasures("यो आठ मिटर अग्लो छ। वर्षमा ३ महिना हिउँ पर्छ"), ["8 meters", "3 months"]);
  assert.deepEqual(smallMeasures("lives 3-5 years, 9% of birds, 4.5 m"), ["3 years", "5 years", "9 percent", "4.5 meters"]);
  // Words, not claims, or a part of a bigger number.
  for (const t of ["two brothers climbed it three times", "twenty-five years", "a hundred and five years", "5,000 meters", "5 million years", "one day", "एक सय पाँच वर्ष", "पाँच हजार मिटर", "दुई पटक"]) assert.deepEqual(smallMeasures(t), [], t);
  const facts = ["The horn grows to 8 m", "Nepal Time is UTC+5:45"];
  assert.deepEqual(unsupportedNumbers(["आठ मिटर लामो", "5 hours and 45 minutes ahead"], facts), []);
  assert.deepEqual(unsupportedNumbers(["नौ मिटर लामो", "eight years old"], facts), ["9 meters", "8 years"]);
});
