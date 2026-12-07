import test from "node:test";
import assert from "node:assert/strict";
import {
  COMMONS_ID_OFFSET,
  commonsCandidates,
  freeForVideo,
  freePhotoSources,
  isNepalTopic,
  nepalQuery,
  searchUnsplash,
  resetUnsplashBudget,
  unsplashCandidates,
  unsplashNumber,
  UNSPLASH_ID_OFFSET,
  type CommonsPage,
  type UnsplashPhoto,
} from "./freephotos";

test("only licences that are free in a paid video without share-alike pass", () => {
  for (const ok of ["CC0", "Public domain", "PD-self", "CC BY 4.0", "CC BY 2.0", "CC-BY 3.0", "CC BY 3.0 IGO"]) assert.equal(freeForVideo(ok), true, ok);
  for (const no of ["CC BY-SA 4.0", "CC BY-SA 3.0", "CC BY-NC 2.0", "CC BY-ND 4.0", "CC BY-NC-SA 2.0", "GFDL", "", "All rights reserved"])
    assert.equal(freeForVideo(no), false, no);
});

test("Nepal videos search '<words> Nepal', other videos keep their words", () => {
  assert.equal(isNepalTopic("The Sherpas of Everest"), true);
  assert.equal(isNepalTopic("नेपालको झण्डा"), true);
  assert.equal(isNepalTopic("Why octopuses have three hearts"), false);
  assert.equal(nepalQuery("mountain guide carrying rope", "Sherpa climbers"), "mountain guide carrying rope Nepal");
  assert.equal(nepalQuery("Kathmandu Nepal temple", "Nepal temples"), "Kathmandu Nepal temple");
  assert.equal(nepalQuery("octopus swimming", "octopus facts"), "octopus swimming");
});

test("PICTURE_SOURCES=classic turns the new sites off; Unsplash needs its key", () => {
  const saved = { ...process.env };
  try {
    process.env.PICTURE_SOURCES = "classic";
    process.env.UNSPLASH_ACCESS_KEY = "x";
    assert.deepEqual(freePhotoSources(), { unsplash: false, commons: false });
    process.env.PICTURE_SOURCES = "";
    assert.deepEqual(freePhotoSources(), { unsplash: true, commons: true });
    delete process.env.UNSPLASH_ACCESS_KEY;
    assert.deepEqual(freePhotoSources(), { unsplash: false, commons: true });
  } finally {
    process.env = saved;
  }
});

test("Unsplash results: exact size from the raw file, credit, download ping, number ids", () => {
  const photo: UnsplashPhoto = {
    id: "Dwu85P9SOIk",
    width: 4000,
    height: 6000,
    alt_description: "man carrying load in mountains",
    description: null,
    urls: { raw: "https://images.unsplash.com/photo-1?ixid=abc", small: "https://images.unsplash.com/photo-1?w=400" },
    links: { html: "https://unsplash.com/photos/Dwu85P9SOIk", download_location: "https://api.unsplash.com/photos/Dwu85P9SOIk/download?ixid=abc" },
    user: { name: "Ram Kumar" },
    tags: [{ title: "nepal" }, { title: "sherpa" }],
  };
  const [c] = unsplashCandidates([photo], true);
  assert.ok(c);
  assert.equal(c.credit, "Photo by Ram Kumar on Unsplash");
  assert.equal(c.provider, "unsplash");
  assert.match(c.downloadUrl, /\?ixid=abc&w=1080&h=1920&fit=crop/);
  assert.equal(c.trackUrl, photo.links.download_location);
  assert.match(c.tags, /nepal/);
  assert.equal(c.rightShape, true);
  assert.ok(c.id > UNSPLASH_ID_OFFSET && c.id < COMMONS_ID_OFFSET);
  assert.equal(c.id, unsplashNumber("Dwu85P9SOIk"));
  assert.notEqual(unsplashNumber("Dwu85P9SOIk"), unsplashNumber("Dwu85P9SOIl"));
});

test("Commons results: free licence, real photo, big enough; credit with author and licence", () => {
  const page = (pageid: number, title: string, licence: string, width = 4000, height = 3000): CommonsPage => ({
    pageid,
    title,
    imageinfo: [
      {
        thumburl: `https://thumb.wikimedia.org/wikipedia/commons/thumb/a/ab/${title.slice(5)}/1920px-${title.slice(5)}?utm_source=commons.wikimedia.org&utm_content=thumbnail`,
        thumbwidth: 1920,
        thumbheight: 1440,
        descriptionurl: `https://commons.wikimedia.org/wiki/${title}`,
        width,
        height,
        extmetadata: { LicenseShortName: { value: licence }, Artist: { value: '<a href="x">Hari Bahadur</a>' }, Categories: { value: "Sherpa people|Nepal" } },
      },
    ],
  });
  const list = commonsCandidates(
    [
      page(1, "File:Sherpa guide Khumbu.jpg", "CC BY 4.0"),
      page(2, "File:Sherpa share.jpg", "CC BY-SA 4.0"),
      page(3, "File:Sherpa map.svg", "CC0"),
      page(4, "File:Sherpa tiny.jpg", "CC0", 600, 400),
      page(5, "File:Namche Bazaar.jpg", "Public domain"),
    ],
    false,
  );
  assert.deepEqual(list.map((c) => c.id - COMMONS_ID_OFFSET), [1, 5]);
  assert.equal(list[0]!.credit, "Photo: Hari Bahadur, CC BY 4.0, Wikimedia Commons");
  assert.match(list[0]!.tags, /Sherpa guide Khumbu .*Nepal/);
  assert.match(list[0]!.preview!, /\/500px-Sherpa guide Khumbu\.jpg$/);
  // A photo smaller than asked: Commons sends the original but says the asked size.
  const small = commonsCandidates([{ ...page(9, "File:Small Nepal.jpg", "CC0", 1230, 1244), imageinfo: [{ ...page(9, "File:Small Nepal.jpg", "CC0", 1230, 1244).imageinfo![0]!, thumbwidth: 1920, thumbheight: 1942 }] }], true);
  assert.equal(small[0]!.width, 1230);
  assert.equal(list[0]!.width, 1920);
});

test("no Unsplash key: no request is made", async () => {
  const saved = process.env.UNSPLASH_ACCESS_KEY;
  delete process.env.UNSPLASH_ACCESS_KEY;
  const realFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = (async () => {
    calls++;
    throw new Error("should not be called");
  }) as typeof fetch;
  try {
    resetUnsplashBudget();
    assert.deepEqual(await searchUnsplash("everest", true), []);
    assert.equal(calls, 0);
  } finally {
    globalThis.fetch = realFetch;
    if (saved !== undefined) process.env.UNSPLASH_ACCESS_KEY = saved;
  }
});

test("Unsplash budget: stops after UNSPLASH_MAX_REQUESTS and when the hourly limit is nearly used", async () => {
  const saved = { ...process.env };
  const realFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = (async () => {
    calls++;
    return new Response(JSON.stringify({ results: [] }), { status: 200, headers: { "x-ratelimit-remaining": "40" } });
  }) as typeof fetch;
  try {
    process.env.UNSPLASH_ACCESS_KEY = "k";
    process.env.PICTURE_SOURCES = "";
    process.env.UNSPLASH_MAX_REQUESTS = "3";
    resetUnsplashBudget();
    for (let i = 0; i < 5; i++) await searchUnsplash("everest", true);
    assert.equal(calls, 2); // the last request is kept for the download ping
    calls = 0;
    process.env.UNSPLASH_MAX_REQUESTS = "50";
    resetUnsplashBudget();
    globalThis.fetch = (async () => {
      calls++;
      return new Response(JSON.stringify({ results: [] }), { status: 200, headers: { "x-ratelimit-remaining": "1" } });
    }) as typeof fetch;
    for (let i = 0; i < 5; i++) await searchUnsplash("everest", true);
    assert.equal(calls, 1);
  } finally {
    globalThis.fetch = realFetch;
    process.env = saved;
    resetUnsplashBudget();
  }
});
