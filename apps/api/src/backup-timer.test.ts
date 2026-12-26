import { test } from "node:test";
import assert from "node:assert/strict";
import { fullResumeWindow, inNightWindow, localWeekday, startOfLocalDay, videosDueNow, weeklyFullWindow } from "./backup-timer";

test("Nepal midnight", () => {
  assert.equal(startOfLocalDay("Asia/Kathmandu", new Date("2026-11-23T20:30:00Z")).toISOString(), "2026-11-23T18:15:00.000Z");
});

test("videos due by Nepal time", () => {
  const tz = "Asia/Kathmandu";
  assert.equal(videosDueNow(tz, 2, new Date("2026-11-23T19:40:00Z")), 0); // 1:25 AM
  assert.equal(videosDueNow(tz, 2, new Date("2026-11-23T19:45:00Z")), 1); // 1:30 AM
  assert.equal(videosDueNow(tz, 2, new Date("2026-11-23T20:14:00Z")), 1); // 1:59 AM
  assert.equal(videosDueNow(tz, 2, new Date("2026-11-23T20:15:00Z")), 2); // 2:00 AM
  assert.equal(videosDueNow(tz, 2, new Date("2026-11-24T02:32:00Z")), 2); // 8:17 AM
  assert.equal(videosDueNow(tz, 1, new Date("2026-11-24T02:32:00Z")), 1); // only 1 a day
  assert.equal(videosDueNow(tz, 0, new Date("2026-11-24T02:32:00Z")), 0); // automatic videos off
  assert.equal(videosDueNow(tz, 2, new Date("2026-11-24T17:00:00Z")), 2); // 10:45 PM same day
  assert.equal(videosDueNow(tz, 2, new Date("2026-11-24T18:20:00Z")), 0); // 12:05 AM next day
});

test("backup timer works only at night (until 6:00 AM Nepal)", () => {
  const tz = "Asia/Kathmandu";
  assert.equal(inNightWindow(tz, new Date("2026-12-06T20:50:00Z")), true); // 2:35 AM
  assert.equal(inNightWindow(tz, new Date("2026-12-07T00:14:00Z")), true); // 5:59 AM
  assert.equal(inNightWindow(tz, new Date("2026-12-07T00:15:00Z")), false); // 6:00 AM
  assert.equal(inNightWindow(tz, new Date("2026-12-07T05:06:00Z")), false); // 10:51 AM (made a 3rd video on Dec 6)
  assert.equal(inNightWindow(tz, new Date("2026-12-07T11:36:00Z")), false); // 5:21 PM (made a 4th video on Dec 6)
});

test("weekly full video backup only on Friday 2:00-6:00 AM Nepal", () => {
  const tz = "Asia/Kathmandu";
  // 2026-12-11 is a Friday. 2:30 AM Friday Nepal = 2026-12-10 20:45 UTC.
  assert.equal(localWeekday(tz, new Date("2026-12-10T20:45:00Z")), 5);
  assert.equal(weeklyFullWindow(tz, new Date("2026-12-10T20:45:00Z")), true);
  assert.equal(weeklyFullWindow(tz, new Date("2026-12-10T19:50:00Z")), false); // 1:35 AM: short videos first
  assert.equal(weeklyFullWindow(tz, new Date("2026-12-11T00:20:00Z")), false); // 6:05 AM: too late
  assert.equal(weeklyFullWindow(tz, new Date("2026-12-09T20:45:00Z")), false); // Thursday 2:30 AM
});

test("a stopped full video starts again only from 2 AM to 8 PM Nepal", () => {
  const tz = "Asia/Kathmandu";
  assert.equal(fullResumeWindow(tz, new Date("2026-12-25T19:20:00Z")), false); // 1:05 AM: the shorts go first
  assert.equal(fullResumeWindow(tz, new Date("2026-12-25T20:20:00Z")), true); // 2:05 AM
  assert.equal(fullResumeWindow(tz, new Date("2026-12-25T14:00:00Z")), true); // 7:45 PM
  assert.equal(fullResumeWindow(tz, new Date("2026-12-25T14:20:00Z")), false); // 8:05 PM
});
