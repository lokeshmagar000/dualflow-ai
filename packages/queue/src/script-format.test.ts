import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { checkScript, lockOf, readScripts, researchFromScript, ScriptSchema, variantFromScript, type StoreScript } from "./script-format";
import { approvalPage, buildScript, spokenText } from "./script-pack";

const BLOCK = readFileSync(new URL("../test-data/elephants.json", import.meta.url), "utf8");
const script = (): StoreScript => readScripts(BLOCK).scripts[0]!.script!;
const errorsAfter = (change: (s: StoreScript) => void) => {
  const s = script();
  change(s);
  return checkScript(s).errors.join("\n");
};

test("the approved elephant script is read without an error", () => {
  const { problem, scripts } = readScripts(`Here is your block:\n\`\`\`json\n${BLOCK}\n\`\`\`\nCopy all of it.`);
  assert.equal(problem, "");
  assert.deepEqual(scripts.map((s) => [s.id, s.errors]), [["nepal-wild-elephants", []]]);
  assert.deepEqual(checkScript(scripts[0]!.script!).errors, []);
});

test("a cut, changed or foreign text is refused in plain words", () => {
  assert.match(readScripts("hello").problem, /No script was found/);
  assert.match(readScripts(BLOCK.slice(0, 3000)).problem, /not complete/);
  assert.match(readScripts('{"format":"other"}').problem, /not a DualFlow script block/);
  assert.match(readScripts(BLOCK.replace('"count": 1', '"count": 2')).problem, /not complete/);
  const changed = readScripts(BLOCK.replace("दुई सय तीस", "पाँच सय"));
  assert.match(changed.scripts[0]!.errors.join(), /lock does not fit/);
});

test("the lock does not depend on the order of the keys (the database changes it)", () => {
  const raw = readScripts(BLOCK).scripts[0]!.raw;
  const turned = Object.fromEntries(Object.entries(raw).reverse());
  assert.equal(lockOf(turned), raw.lock);
});

test("the checks stop what the voice or the viewer would get wrong", () => {
  assert.match(errorsAfter((s) => (s.scenes[1]!.en = "Surveys found 230 wild elephants.")), /write the number as words/);
  assert.match(errorsAfter((s) => (s.scenes[1]!.en = "Surveys found about five hundred wild elephants.")), /500 is not in the facts/);
  assert.match(errorsAfter((s) => (s.scenes[1]!.ne = "नेपालमा पाँच सय जंगली हात्ती छन्।")), /500 is not in the facts/);
  assert.match(errorsAfter((s) => (s.ne.title = "नेपालमा 500 हात्ती")), /Nepali title: 500/);
  assert.match(errorsAfter((s) => (s.facts[0]!.sources = [])), /fact 1 has no source/);
  assert.match(errorsAfter((s) => (s.scenes[0]!.ne = "Not every elephant is Nepali.")), /not in Nepali letters/);
  assert.match(errorsAfter((s) => (s.scenes[0]!.purpose = "point")), /scene 1 must be the "hook"/);
  assert.match(errorsAfter((s) => (s.scenes[2]!.facts = [9])), /points to fact 9/);
  assert.match(errorsAfter((s) => (s.cards = [{ scene: 2, kind: "number", big: "500", ne: "हात्ती", en: "elephants" }])), /card "500" is not in the facts/);
});

test("the story gets the approved words letter for letter", () => {
  const s = script();
  for (const language of ["ne", "en"] as const) {
    const v = variantFromScript(s, language);
    assert.deepEqual(v.scenes.map((x) => x.text), s.scenes.map((x) => x[language]));
    assert.equal(v.title, s[language].title);
    assert.ok(v.description.startsWith(s[language].description));
    assert.equal(v.thumbnailHeadline, s[language].thumbnail);
  }
  const { visualPlan, research } = researchFromScript(s);
  assert.equal(visualPlan.length, s.scenes.length);
  assert.equal(visualPlan[4]!.mustShow, s.scenes[4]!.picture.show);
  assert.equal(research.subject, "wild Asian elephants");
});

test("a person story shows the real person on the first line", () => {
  const s = script();
  s.person = "Kami Rita";
  s.scenes[2]!.picture.named = "Kami Rita";
  assert.deepEqual(researchFromScript(s).visualPlan.map((x) => x.newsPhoto), ["Kami Rita", "", "Kami Rita", "", "", ""]);
});

test("the tool writes numbers as the words the writer gave", () => {
  assert.equal(spokenText({ text: "In 2019, about 230 of 2,300 live here.", say: { "2019": "twenty nineteen", "230": "two hundred thirty", "2,300": "two thousand three hundred", Nepal: "neh-PAAL" } }),
    "In twenty nineteen, about two hundred thirty of two thousand three hundred live here.");
});

test("the tool adds the calculated numbers of a claim, so a rounded line passes", () => {
  const line = (text: string) => ({ text, claims: ["c1"] });
  const texts = { sentences: [{ id: "s1", ...line("About one in a hundred.") }], title: line("T"), description: line("D"), thumbnail: line("H"), comment: { text: "?" }, hashtags: [] };
  const built = buildScript({ id: "x", ne: texts, en: texts, extra: { scenes: {}, ne: {}, en: {} }, claims: { claims: [
    { id: "c1", claim: "63,280 were registered.", status: "passed", numbers: [{ value: 63280, unit: "vehicles" }, { value: 1, unit: "percent" }], sources: [{ url: "https://a.org" }] },
    { id: "c2", claim: "Not used.", status: "passed" },
  ] } }) as { facts: { claim: string }[] };
  assert.deepEqual(built.facts.map((f) => f.claim), ["63,280 were registered. (1 percent; 1 of 100)"]);
});

/** The elephant script with a video idea, locked again. */
const withIdea = (change: (raw: Record<string, any>) => void) => {
  const { lock: _old, ...raw } = structuredClone(readScripts(BLOCK).scripts[0]!.raw) as Record<string, any>;
  change(raw);
  return readScripts(JSON.stringify({ format: "dualflow-scripts/1", count: 1, scripts: [{ ...raw, lock: lockOf(raw) }] })).scripts[0]!;
};

test("a video idea reaches the story, and an old script has none", () => {
  const thumbnail = { show: "One wild elephant looking at the camera", search: "elephant face" };
  const read = withIdea((raw) => {
    raw.direction = { idea: "Slow and quiet.", testing: "calm pace", pace: "calm", thumbnail };
    raw.scenes[1].picture.move = "still";
    raw.scenes[1].picture.transition = "whip";
  });
  assert.deepEqual(read.errors, []);
  const { visualPlan, research } = researchFromScript(read.script!);
  assert.deepEqual(research.direction, { idea: "Slow and quiet.", testing: "calm pace", pace: "calm", thumbnail });
  assert.equal(visualPlan[1]!.move, "still");
  assert.equal(visualPlan[1]!.transition, "whip");
  assert.equal(research.heroShot.query, read.script!.opening.search, "frame 1 stays the opening");

  const old = researchFromScript(script());
  assert.equal(old.research.direction, null);
  assert.equal(old.visualPlan[1]!.move, "");
});

test("an idea DualFlow does not know is an error, not a silent loss", () => {
  assert.notDeepEqual(withIdea((raw) => (raw.direction = { musik: "sad" })).errors, []);
  assert.notDeepEqual(withIdea((raw) => (raw.direction = { pace: "very fast" })).errors, []);
  assert.notDeepEqual(withIdea((raw) => (raw.scenes[0].picture.move = "spin")).errors, []);
});

test("the approval page shows the video idea and the hashtags that are really posted", () => {
  const { script: s, raw } = withIdea((r) => (r.direction = { idea: "Slow and quiet.", pace: "calm" }));
  const page = approvalPage([{ id: "x", script: s, built: raw, errors: [], warnings: [] }]);
  assert.match(page, /\*\*Video idea\*\*[\s\S]*Slow and quiet[\s\S]*Pace after 8 seconds: calm/);
  assert.match(page, /Hashtags as posted: #/);
  assert.doesNotMatch(approvalPage([{ id: "x", script: script(), built: {}, errors: [], warnings: [] }]), /Video idea/);
});

/** A full video made from the elephant script: its lines again and again, only the length and the parts matter here. */
function fullScript(change: (s: Record<string, any>) => void = () => {}): StoreScript {
  const s = structuredClone(script()) as Record<string, any>;
  const middle = s.scenes.slice(1, -1);
  s.video = "full";
  s.scenes = [s.scenes[0], ...Array.from({ length: 40 }, (_, i) => ({ ...middle[i % middle.length], purpose: "point", picture: { ...middle[i % middle.length].picture, search: `elephant view ${i}` } })), { ...s.scenes.at(-1), purpose: "call_to_action" }];
  s.cards = [];
  s.mentions = [];
  s.choices = [];
  s.chapters = [
    { scene: 3, ne: "कति छन्", en: "How many" },
    { scene: 15, ne: "कहाँ छन्", en: "Where they live" },
    { scene: 30, ne: "किन आउँछन्", en: "Why they come" },
  ];
  s.graphics = [{ scene: 5, kind: "trip", ne: { title: "यात्रा", labels: ["भारत", "नेपाल"] }, en: { title: "The trip", labels: ["India", "Nepal"] } }];
  change(s);
  return ScriptSchema.parse(s);
}

test("full video: chapters, graphics and its own length; a short stays as it was", () => {
  const s = fullScript();
  assert.deepEqual(checkScript(s).errors, []);
  assert.ok(!checkScript(s).warnings.some((w) => /too long|too short/.test(w)), checkScript(s).warnings.join("\n"));
  const { research, visualPlan } = researchFromScript(s);
  assert.equal(visualPlan.length, 42);
  assert.deepEqual((research as { chapters: unknown[] }).chapters.at(-1), { title: "Why they come", firstScene: 30, lastScene: 42 });
  const v = variantFromScript(s, "ne");
  const style = v.style as { chapterTitles: string[]; newsCards: { kind: string; from: string; to: string }[]; followText: string };
  assert.deepEqual(style.chapterTitles, ["कति छन्", "कहाँ छन्", "किन आउँछन्"]);
  assert.deepEqual([style.newsCards[0]!.from, style.newsCards[0]!.to], ["भारत", "नेपाल"]);
  assert.match(style.followText, /सब्स्क्राइब/);
  assert.equal(script().video, undefined);
});

test("full video: what is refused", () => {
  const errors = (change: (s: Record<string, any>) => void) => checkScript(fullScript(change)).errors.join("\n");
  assert.match(errors((s) => s.chapters.pop()), /at least 3 chapters/);
  assert.match(errors((s) => (s.chapters[1].scene = 4)), /fewer than 3 scenes/);
  assert.match(errors((s) => (s.chapters[2].scene = 80)), /scene 80, which is not there/);
  const bars = (value: string) => (s: Record<string, any>) => (s.graphics = [{ scene: 6, kind: "compare", values: [value, value], ne: { title: "तुलना", labels: ["क", "ख"] }, en: { title: "Compare", labels: ["A", "B"] } }]);
  assert.match(errors(bars("987654")), /987654 is not in the facts/);
  assert.match(errors((s) => { bars("1")(s); s.graphics[0].values = ["900 m", "2 km"]; }), /the same unit/);
  // The chapter title would cover it: only a warning.
  assert.match(checkScript(fullScript((s) => (s.graphics[0].scene = 15))).warnings.join("\n"), /scene 15 opens a chapter/);
  assert.match(errors((s) => (s.graphics.push(s.graphics[0]))), /already has a card or a graphic/);
  // Too few scenes for a full video, or the parts of a full video in a short: not read at all.
  assert.throws(() => fullScript((s) => (s.scenes = s.scenes.slice(0, 12))), /24 to 80 scenes/);
  assert.throws(() => fullScript((s) => delete s.video), /at most 10/);
});
