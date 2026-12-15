import assert from "node:assert/strict";
import { test } from "node:test";
import { isBusyError, ConfigError } from "@dualflow/ai";
import { countMadeToday, failedReplacedPerDay } from "@dualflow/db";
import { planRest, resumeSettings } from "./resume";

const created = new Date("2026-12-14T19:49:37Z"); // night 14-15 Dec, story 2
const at = new Date("2026-12-14T19:52:34Z"); // its 3rd research try failed (Gemini 503)
const base = { busy: true, permanent: false, final: true, storyCreatedAt: created, now: at, restMinutes: 30, maxHours: 12 };

test("busy errors: the night 14-15 Dec messages count as busy", () => {
  assert.equal(isBusyError(new Error("Gemini is busy right now (HTTP 503). Will retry.")), true);
  assert.equal(isBusyError(new Error("Gemini did not answer in time. Will retry.")), true);
  assert.equal(isBusyError(new Error("Gemini free limit per minute reached. Will retry in about 40 s.")), true);
  assert.equal(isBusyError(new Error("Gemini error 500: internal")), true);
  assert.equal(isBusyError(new TypeError("fetch failed")), true);
});

test("busy errors: setup problems and real failures are not busy", () => {
  assert.equal(isBusyError(new ConfigError("Gemini error 400: API key not valid")), false);
  assert.equal(isBusyError(new Error("The Nepali script came back in English twice. Will retry later.")), false);
  assert.equal(isBusyError(new Error("No pictures found for this person")), false);
});

test("rest: busy after the last quick try -> rest 30 minutes, then continue", () => {
  const plan = planRest(base);
  assert.equal(plan.rest, true);
  assert.equal(plan.rest && plan.until.toISOString(), "2026-12-14T20:22:34.000Z"); // 2:07 AM Nepal
});

test("rest: quick tries left, not busy, or permanent -> no rest (normal retry / fail)", () => {
  assert.equal(planRest({ ...base, final: false }).rest, false);
  assert.equal(planRest({ ...base, busy: false }).rest, false);
  assert.equal(planRest({ ...base, permanent: true }).rest, false);
});

test("rest: gives up after RESUME_FOR_HOURS", () => {
  const late = new Date(created.getTime() + 11.8 * 3_600_000);
  assert.equal(planRest({ ...base, now: late }).rest, false); // 11.8 h + 30 min > 12 h
  assert.equal(planRest({ ...base, now: new Date(created.getTime() + 11 * 3_600_000) }).rest, true);
});

test("rest settings: unset GitHub variables ('') use the defaults, 0 turns resting off", () => {
  assert.deepEqual(resumeSettings({ RESUME_AFTER_MINUTES: "", RESUME_FOR_HOURS: "" }), { restMinutes: 30, maxHours: 12 });
  assert.deepEqual(resumeSettings({}), { restMinutes: 30, maxHours: 12 });
  assert.equal(resumeSettings({ RESUME_AFTER_MINUTES: "60" }).restMinutes, 60);
  assert.equal(resumeSettings({ RESUME_AFTER_MINUTES: "0" }).restMinutes, 0);
  assert.equal(planRest({ ...base, restMinutes: 0 }).rest, false);
});

test("daily count: a failed story gives its place back (night 14-15 Dec: 1 made + 1 failed = 1)", () => {
  assert.equal(countMadeToday({ alive: 1, logged: 2, failed: 1, replaceable: 2 }), 1);
});

test("daily count: deleted stories still count, failed ones only up to the daily give-back", () => {
  assert.equal(countMadeToday({ alive: 0, logged: 2, failed: 0, replaceable: 2 }), 2); // both deleted
  assert.equal(countMadeToday({ alive: 2, logged: 5, failed: 3, replaceable: 2 }), 3); // 3 failed, only 2 given back
  assert.equal(countMadeToday({ alive: 1, logged: 2, failed: 1, replaceable: 0 }), 2); // give-back off = like before
});

test("daily count setting: '' = default 2, '0' = off", () => {
  assert.equal(failedReplacedPerDay({ FAILED_REPLACED_PER_DAY: "" }), 2);
  assert.equal(failedReplacedPerDay({}), 2);
  assert.equal(failedReplacedPerDay({ FAILED_REPLACED_PER_DAY: "0" }), 0);
});
