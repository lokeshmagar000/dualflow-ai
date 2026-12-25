import assert from "node:assert/strict";
import { test } from "node:test";
import { STORY_MOODS, storyMoodFor, storyMoodOn } from "@dualflow/shared";
import { moodMusic, toStereoWav } from "./mood-music";

const loud = (x: Float32Array) => Math.sqrt(x.reduce((s, v) => s + v * v, 0) / x.length);

test("every mood: right length, no clipping, same loudness, soft start and end, really stereo", () => {
  for (const mood of STORY_MOODS) {
    const { left, right } = moodMusic(mood, 6, "story");
    assert.equal(left.length, 6 * 44100);
    assert.ok(left.every((v) => Number.isFinite(v) && Math.abs(v) <= 1), mood);
    assert.ok(loud(left) > 0.09 && loud(left) < 0.16, `${mood}: ${loud(left)}`);
    assert.ok(Math.abs(left[0]!) < 0.001 && Math.abs(left.at(-1)!) < 0.001);
    assert.ok(loud(left.map((v, i) => v - right[i]!)) > 0.02, `${mood} is almost mono`);
  }
});

test("the same story always gets the same tune, another story another tune", () => {
  const a = moodMusic("pride", 4, "a").left;
  assert.deepEqual(a, moodMusic("pride", 4, "a").left);
  assert.notDeepEqual(a, moodMusic("pride", 4, "b").left);
});

test("the WAV file says stereo and has the right size", () => {
  const wav = toStereoWav(moodMusic("calm", 1, ""));
  assert.equal(wav.readUInt16LE(22), 2);
  assert.equal(wav.length, 44 + 44100 * 4);
});

test("the mood: the AI's word first, then the topic words, then wonder", () => {
  assert.equal(storyMoodFor(" Mystery ", "a lake"), "mystery");
  assert.equal(storyMoodFor("happy", "The earthquake of 2015"), "sad");
  assert.equal(storyMoodFor("", "Rara lake"), "calm");
  assert.equal(storyMoodFor(undefined, "Nepal time is 15 minutes off"), "wonder");
  assert.equal(storyMoodOn({}), true);
  assert.equal(storyMoodOn({ STORY_MOOD: "OFF" }), false);
});
