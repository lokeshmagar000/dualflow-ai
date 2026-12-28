/** The backup voice never reads a Nepali video (owner, 28 Dec 2026). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { voiceFallback } from "./budget";

test("no free Gemini voice left: English gets the backup voice, Nepali waits", () => {
  const before = process.env.VOICE_FALLBACK;
  try {
    for (const choice of [undefined, "edge"]) {
      if (choice === undefined) delete process.env.VOICE_FALLBACK;
      else process.env.VOICE_FALLBACK = choice;
      assert.equal(voiceFallback("ne"), null);
      assert.equal(voiceFallback("en")?.name, "edge");
    }
    process.env.VOICE_FALLBACK = "none";
    assert.equal(voiceFallback("en"), null);
  } finally {
    if (before === undefined) delete process.env.VOICE_FALLBACK;
    else process.env.VOICE_FALLBACK = before;
  }
});
