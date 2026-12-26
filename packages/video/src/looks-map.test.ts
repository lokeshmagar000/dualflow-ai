import assert from "node:assert/strict";
import { mkdtemp, readdir, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { mapZoomOn, NEPAL_PLACES, placeLabel, placesIn, storyPlace } from "@dualflow/shared";
import { countUpOn, lookFor, planMap, prepareV2, realSoundsOn, type V2Input } from "./v2build";
import { bigTextTimes } from "./v2types";
import { landsAt, rollAt } from "./remotion/count-roll";
import { mapPoint } from "./remotion/map-point";
import type { VideoWord } from "./types";

const names = (text: string) => placesIn(text.split(" ")).map((f) => f.place.en[0]);
const place = (name: string) => NEPAL_PLACES.find((p) => p.en[0] === name)!;
const say = (text: string, everyMs = 400): VideoWord[] => text.split(" ").map((w, i) => ({ text: w, startMs: i * everyMs, endMs: (i + 1) * everyMs - 20 }));

test("switches: on by default, off by hand; looks stay as before until they are chosen", () => {
  for (const on of [(v?: string) => mapZoomOn({ MAP_ZOOM: v }), (v?: string) => countUpOn({ COUNT_UP: v }), (v?: string) => realSoundsOn({ REAL_SOUNDS: v })]) {
    assert.equal(on(undefined), true);
    assert.equal(on(""), true);
    assert.equal(on("OFF"), false);
  }
  assert.equal(lookFor("story1", {}), "documentary");
  assert.equal(lookFor("story1", { VIDEO_LOOKS: "nonsense" }), "documentary");
  const many = new Set(Array.from({ length: 40 }, (_, i) => lookFor(`s${i}`, { VIDEO_LOOKS: "documentary, cinema,pop" })));
  assert.deepEqual([...many].sort(), ["cinema", "documentary", "pop"]);
});

test("places: whole names only, with Nepali endings, the longest name first", () => {
  assert.deepEqual(names("At Rara Lake, near Everest's shadow"), ["Rara Lake", "Mount Everest"]);
  assert.deepEqual(names("सगरमाथाको टुप्पो र पोखरामा पानी"), ["Mount Everest", "Pokhara"]);
  assert.deepEqual(names("रारा तालको पानी"), ["Rara Lake"]);
  assert.deepEqual(names("मुस्ताङ्गी टोपी पोखरेल थर neverest mustangs"), []);
});

test("a story has a map only when it is about one place", () => {
  assert.equal(storyPlace("Why nobody climbed Machapuchare", ["Everest is higher."])?.en[0], "Machapuchare");
  assert.equal(storyPlace("The deepest lake of Nepal", ["फोक्सुन्डो ताल १४५ मिटर गहिरो छ।"])?.en[0], "Phoksundo Lake");
  assert.equal(storyPlace("A lake of Nepal", ["From Pokhara to Jomsom"]), null);
  assert.equal(storyPlace("Everest or Kanchenjunga?", []), null);
  assert.equal(storyPlace("The one-horned rhino", ["It eats grass."]), null);
});

test("every place is inside the border on the map, or on it", async () => {
  const { border } = JSON.parse(await readFile(new URL("./remotion/map/nepal.json", import.meta.url), "utf8")) as { border: string };
  const rings = border.split(/[Mm]/).filter(Boolean).length;
  assert.ok(rings >= 1);
  const line = absolute(border);
  for (const p of NEPAL_PLACES) {
    const at = mapPoint(p.lat, p.lon);
    const near = Math.min(...line.map((q) => Math.hypot(q.x - at.x, q.y - at.y)));
    // 1 map pixel is about 130 m here: a mountain on the border may be a little outside the simplified line.
    assert.ok(inside(line, at) || near < 12, `${p.en[0]} is ${Math.round(near)} px outside`);
  }
  assert.equal(new Set(NEPAL_PLACES.flatMap((p) => [...p.en, ...p.ne])).size, NEPAL_PLACES.flatMap((p) => [...p.en, ...p.ne]).length);
  assert.deepEqual(placeLabel(place("Machapuchare"), "ne"), { name: "माछापुच्छ्रे", area: "कास्की जिल्ला" });
  assert.deepEqual(placeLabel(place("Manang"), "en"), { name: "Manang", area: "Nepal" });
});

test("map time: the pin lands on the spoken name, after the hook, never on a card or in the last 3 s", () => {
  const words = say("one two three four five six seven eight nine ten eleven twelve thirteen fourteen Lukla is here today and more words follow now until the very end of this short video ok", 600);
  const lukla = place("Lukla");
  const at = planMap({ place: lukla, words, durationMs: 20000, busy: [] })!;
  assert.equal(at.startMs + 0.7 * 4000, words[14]!.startMs);
  assert.equal(planMap({ place: lukla, words, durationMs: 20000, busy: [{ startMs: 9400, endMs: 12000 }] }), null);
  assert.equal(planMap({ place: lukla, words, durationMs: 11000, busy: [] }), null);
  assert.equal(planMap({ place: place("Pokhara"), words, durationMs: 20000, busy: [] }), null);
  const early = planMap({ place: lukla, words: say("Lukla has a runway"), durationMs: 20000, busy: [] })!;
  assert.ok(early.startMs >= 2850 && early.startMs < 3100);
});

async function build(extra: Partial<V2Input>) {
  const dir = await mkdtemp(path.join(tmpdir(), "map-"));
  const words = say("Nobody has stood on this top yet because Machapuchare is a holy mountain and the law says no since 1964 when two men stopped fifty metres below it ok then why do you think", 600);
  const props = await prepareV2({
    job: { dir, url: (n) => `http://x/${n}` },
    language: "en",
    audioFile: "a.wav",
    durationMs: 21000,
    words,
    lines: [{ order: 1, purpose: "hook", startMs: 0, endMs: 4000 }, { order: 2, purpose: null, startMs: 4000, endMs: 13000 }, { order: 3, purpose: "payoff", startMs: 13000, endMs: 17000 }, { order: 4, purpose: "loop_back", startMs: 17000, endMs: 21000 }],
    shots: [0, 3000, 5000, 7000, 9000, 13000].map((startMs, i, all) => ({ startMs, endMs: all[i + 1] ?? 21000, media: null, transition: i ? ("whip" as const) : undefined })),
    text: { popText: "holy mountain" },
    fallbackHook: "Never climbed",
    brand: "b",
    brandTag: "",
    cinema: { grade: "mountain" },
    beat: true,
    place: place("Machapuchare"),
    ...extra,
  });
  return { props, files: await readdir(dir) };
}

test("video: the map keeps pop texts, hidden whooshes and high captions away", async () => {
  const { props, files } = await build({});
  const map = props.map!;
  assert.equal(map.place.name, "Machapuchare");
  assert.ok(files.includes("map-pin.wav"));
  assert.ok(bigTextTimes(props).some((b) => b.startMs === map.startMs));
  assert.ok(props.beat && (!props.beat.text || props.beat.textAtMs! >= map.endMs || props.beat.textAtMs! + 1700 <= map.startMs));
  assert.equal(props.sfx.filter((s) => s.src.endsWith("/whoosh.wav") && s.atMs > map.startMs && s.atMs < map.endMs - 200).length, 0);
  assert.ok(props.sfx.every((s) => s.atMs >= -200));
  assert.equal(props.countUp, true);
});

test("video: no place, a full video or the old look = exactly no map", async () => {
  for (const extra of [{ place: null }, { wide: true }, { cinema: null }] as Partial<V2Input>[]) {
    const { props, files } = await build(extra);
    assert.equal(props.map, null);
    assert.ok(!files.includes("map-pin.wav"));
  }
});

test("counting number: stands exactly on its digits, first digit first", () => {
  assert.equal(landsAt("no number"), 6);
  assert.ok(landsAt("8,849 m") > landsAt("50"));
  for (const [order, digit] of [[0, 8], [1, 8], [3, 9]] as const) assert.ok(Math.abs((rollAt(90, order, digit) % 10) - digit) < 0.01);
});

/** The points of an SVG path with M/m, L/l and Z. */
function absolute(d: string) {
  const out: { x: number; y: number }[] = [];
  let x = 0;
  let y = 0;
  for (const [, cmd, rest] of d.matchAll(/([MmLlZz])([^MmLlZz]*)/g)) {
    const n = (rest!.match(/-?\d*\.?\d+/g) ?? []).map(Number);
    for (let i = 0; i + 1 < n.length; i += 2) {
      const rel = cmd === cmd!.toLowerCase();
      x = rel ? x + n[i]! : n[i]!;
      y = rel ? y + n[i + 1]! : n[i + 1]!;
      out.push({ x, y });
    }
  }
  return out;
}
function inside(line: { x: number; y: number }[], p: { x: number; y: number }) {
  let hit = false;
  for (let i = 0, j = line.length - 1; i < line.length; j = i++) {
    const [a, b] = [line[i]!, line[j]!];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) hit = !hit;
  }
  return hit;
}
