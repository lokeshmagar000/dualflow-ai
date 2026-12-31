import { test } from "node:test";
import assert from "node:assert/strict";
import { fullVideoWaits } from "./full-schedule";

const d = (text: string) => new Date(text);

test("automatic full video: two weeks apart, at most 2 a month (Nepal time)", () => {
  // Thursdays at 9:50 PM Nepal, January 2027: 7, 14, 21, 28.
  const thursday = (day: string) => d(`2027-01-${day}T16:05:00Z`);
  assert.equal(fullVideoWaits([], thursday("07")), null);
  assert.match(fullVideoWaits([thursday("07")], thursday("14"))!, /less than two weeks/);
  assert.equal(fullVideoWaits([d("2027-01-07T17:30:00Z")], thursday("21")), null, "a late start does not move the next one");
  assert.match(fullVideoWaits([d("2027-01-01T06:00:00Z"), d("2027-01-14T06:00:00Z")], thursday("28"))!, /already has 2/);
  // 31 December 18:30 UTC is already January in Nepal.
  assert.match(fullVideoWaits([d("2026-12-31T18:30:00Z"), thursday("14")], thursday("28"))!, /already has 2/);
  assert.equal(fullVideoWaits([d("2026-12-31T16:05:00Z"), thursday("14")], thursday("28")), null);
});
