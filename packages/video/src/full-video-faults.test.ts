/** The faults of the Muktinath full video (26 Dec 2026): black clips, decimals, years that count. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { clearPart, skipBlack } from "./clip-black";
import { nepaliSpokenNumbers, smallMeasures, spokenNumbers, unsupportedNumbers } from "./cinema";
import { cardKindAuto } from "./v2build";
import type { FoundMedia } from "./stock";

const seconds = (value: number, s: number) => Array.from({ length: Math.round(s * 10) }, () => value);

test("a clip that fades in from black, twice, is played from its good part", () => {
  const fade = [0, 0, 0, 0, 15, 35, 55];
  const light = [...fade, ...seconds(80, 1.3), 50, 20, 0, 0, 10, 40, ...seconds(82, 6)];
  assert.deepEqual(clearPart(light, 3), { fromSec: 2.6, toSec: 8.6 });
  assert.deepEqual(clearPart(light, 1), { fromSec: 0.7, toSec: 2 }); // the first part is long enough for a short line
});

test("clips without black, night clips and passing shadows stay as they are", () => {
  assert.equal(clearPart(seconds(90, 8), 3), null);
  assert.equal(clearPart([...seconds(2, 3), ...seconds(12, 5)], 3), null); // stars
  assert.deepEqual(clearPart([0, 0, ...seconds(80, 2), 40, 40, ...seconds(80, 2)], 3), { fromSec: 0.2, toSec: 4.4 });
  assert.equal(clearPart([0, 80, 80, 0, 80, 80, 0], 3), null); // nothing better in it
});

const noFfmpeg = spawnSync("ffmpeg", ["-version"]).error ? "ffmpeg is not installed here" : false;
test("skipBlack reads a real file", { skip: noFfmpeg }, async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "black-"));
  try {
    const make = (name: string, filter: string) =>
      execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "testsrc2=s=320x180:r=25:d=6", "-vf", filter, "-pix_fmt", "yuv420p", path.join(dir, name)]);
    make("fade.mp4", "fade=t=in:st=0.5:d=0.6");
    make("plain.mp4", "null");
    const media = (file: string): FoundMedia => ({ file, kind: "video", sourceUrl: "", provider: "pixabay", id: 1, durationSec: 6 });
    const [fade, plain, missing] = [media("fade.mp4"), media("plain.mp4"), media("no.mp4")];
    assert.equal(await skipBlack([fade, plain, missing].map((m) => ({ media: m, needSec: 3 })), dir), 1);
    assert.ok(fade.atSec! >= 0.8 && fade.atSec! <= 1.2, String(fade.atSec));
    assert.equal(plain.atSec, undefined);
    assert.equal(missing.atSec, undefined);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("decimals said in words are checked", () => {
  const facts = ["Funds in the temple's five bank accounts reached Rs 110.76 million by mid-July."];
  assert.deepEqual(nepaliSpokenNumbers("एक सय दस दशमलव सात छ मिलियन"), ["110.76"]);
  assert.deepEqual(nepaliSpokenNumbers("आठ दशमलव पाँच किलोमिटर"), ["8.5"]);
  assert.deepEqual(nepaliSpokenNumbers("एक सय दस दशमलव छयहत्तर"), ["110.76"]);
  assert.deepEqual(nepaliSpokenNumbers("उचाइ एक सय दस दशमलव सात छ छ।"), ["110.76"]); // the last "छ" is the word "is"
  assert.deepEqual(nepaliSpokenNumbers("शून्य दशमलव पाँच प्रतिशत"), ["0.5"]);
  assert.deepEqual(unsupportedNumbers(["खातामा एक सय दस दशमलव सात छ छ मिलियन रुपैयाँ पुग्यो।"], facts), ["110.766"]);
  assert.deepEqual(unsupportedNumbers(["खातामा एक सय दस दशमलव सात छ मिलियन रुपैयाँ पुग्यो।"], facts), []);
  assert.deepEqual(spokenNumbers("one hundred ten point seven six million"), ["110.76"]);
  assert.deepEqual(smallMeasures("It is seven point five kilometers long"), []);
  assert.deepEqual(smallMeasures("सात दशमलव पाँच किलोमिटर"), []);
});

test("2026 is a year in both languages, also when the script called it a number", () => {
  assert.equal(cardKindAuto("2026", "number"), "year");
  assert.equal(cardKindAuto("२०२६", "number"), "year");
  assert.equal(cardKindAuto("२०२६"), "year");
  assert.equal(cardKindAuto("2,026", "number"), "number");
  assert.equal(cardKindAuto("3,710 m", "number"), "number");
});
