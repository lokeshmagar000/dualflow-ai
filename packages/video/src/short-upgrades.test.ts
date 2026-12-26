import assert from "node:assert/strict";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { asShortGraphic, endingRule, ENDINGS, pickEnding, sameUnit, shortGraphics, shortUpgradesOn, unitOfValue } from "@dualflow/shared";
import { fastStart, prepareV2, reframeHeld } from "./v2build";
import { bigTextTimes, type V2Shot } from "./v2types";

const shot = (startMs: number, endMs: number) => ({ startMs, endMs, extra: false });

test("switch: on by default, off with SHORT_UPGRADES or RETENTION_RULES", () => {
  assert.equal(shortUpgradesOn({}), true);
  assert.equal(shortUpgradesOn({ SHORT_UPGRADES: "OFF" }), false);
  assert.equal(shortUpgradesOn({ RETENTION_RULES: "off" }), false);
});

test("first 8 seconds: at least 4 views, none over about 2 s, nothing lost, the rest untouched", () => {
  const before = [shot(0, 3100), shot(3100, 4000), shot(4000, 7100), shot(7100, 10200), shot(10200, 13300)];
  const after = fastStart(before);
  const early = after.filter((s) => s.startMs < 8000);
  assert.ok(early.length >= 4);
  for (const s of early) assert.ok(Math.min(s.endMs, 8000) - s.startMs <= 2200, JSON.stringify(s));
  assert.equal(after[0]!.startMs, 0);
  after.slice(1).forEach((s, i) => assert.equal(s.startMs, after[i]!.endMs));
  assert.equal(after.at(-1)!.endMs, 13300);
  assert.deepEqual(after.slice(-2), before.slice(-2)); // 7.1-10.2 s has only 0.9 s before second 8
  assert.deepEqual(after.map((s) => s.extra), [false, true, false, false, true, false, false]);
});

test("a photo that stays is shown closer; a clip and later photos are left alone", () => {
  const photo = { src: "a.jpg", kind: "image" as const };
  const clip = { src: "b.mp4", kind: "video" as const };
  const shots: V2Shot[] = [{ startMs: 0, endMs: 5000, media: photo, transition: "flash" }, { startMs: 5000, endMs: 9000, media: clip }, { startMs: 9000, endMs: 14000, media: photo }];
  const out = reframeHeld(shots);
  assert.deepEqual(out.slice(0, 3).map((s) => [s.crop, s.transition]), [[undefined, "flash"], [1.35, "cut"], [undefined, "cut"]]);
  assert.deepEqual(out.slice(3), shots.slice(1));
});

test("graphics: true numbers, one unit, never on the first or last line, at most one", () => {
  const card = (order: number, kind: string, whens: string[]) => ({ order, kind, title: "t", points: whens.map((when) => ({ when, label: "x" })) });
  const yes = () => true;
  const orders = [1, 2, 3, 4, 5];
  const ok = card(3, "compare", ["8,849 m", "8,611 m"]);
  assert.deepEqual(shortGraphics([card(1, "compare", ["9 m", "8 m"]), card(5, "timeline", ["1990", "2000"]), card(2, "quote", ["1", "2"]), ok, card(4, "timeline", ["1990", "2000"])], orders, yes), [ok]);
  assert.deepEqual(shortGraphics([card(3, "compare", ["3,000 m", "5 km"])], orders, yes), []);
  assert.deepEqual(shortGraphics([ok], orders, (v) => v !== "8,611 m"), []);
  assert.equal(unitOfValue("५ करोड"), "करोड");
  assert.equal(unitOfValue("9%"), "%");
  assert.equal(sameUnit([{ when: "32" }, { when: "30" }]), true);
});

test("a Nepali graphic shows Nepali digits and its unit", () => {
  const g = asShortGraphic({ order: 2, kind: "compare", title: "उचाइ", points: [{ when: "8,849 मिटर", label: "सगरमाथा" }, { when: "8,611 मिटर", label: "के 2" }] }, "ne");
  assert.deepEqual([g.unit, g.points[0]!.when, g.points[1]!.label], ["मिटर", "८,८४९ मिटर", "के २"]);
});

test("the last question: same kind for the same title, every kind is used", () => {
  assert.equal(pickEnding("Red panda").id, pickEnding("Red panda").id);
  const ids = new Set(Array.from({ length: 60 }, (_, i) => pickEnding(`Topic ${i}`).id));
  assert.equal(ids.size, ENDINGS.length);
  assert.match(endingRule("Red panda"), /KIND OF LAST QUESTION/);
});

test("on a line with a graphic the number card, pop text and captions make room", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "up-"));
  const props = await prepareV2({
    job: { dir, url: (n) => `http://x/${n}` },
    language: "en",
    audioFile: "a.wav",
    durationMs: 20000,
    words: [],
    lines: [{ order: 1, purpose: "hook", startMs: 0, endMs: 2500 }, { order: 2, purpose: "point", startMs: 2600, endMs: 9000 }, { order: 3, purpose: "payoff", startMs: 9100, endMs: 15000 }, { order: 4, purpose: "loop_back", startMs: 15100, endMs: 20000 }],
    shots: [{ startMs: 0, endMs: 20000, media: null }],
    text: { hookLines: ["a"], cards: [{ order: 3, big: "8,849 m", small: "" }], payoffText: "Higher than K2" },
    fallbackHook: "",
    brand: "b",
    brandTag: "",
    beat: true,
    hookFirstFrame: true,
    news: { label: "", date: "", plain: true, overNumbers: true, cards: [{ order: 3, kind: "compare", title: "Height", by: "", date: "", from: "", to: "", flags: [], points: [{ when: "8,849 m", label: "Everest" }, { when: "8,611 m", label: "K2" }], unit: "m" }] },
  });
  assert.equal(props.cards.length, 0);
  assert.equal(props.news?.cards.length, 1);
  assert.equal(props.payoffPop, null);
  assert.equal(props.hookFirstFrame, true);
  assert.equal(bigTextTimes(props).length, 1);
});
