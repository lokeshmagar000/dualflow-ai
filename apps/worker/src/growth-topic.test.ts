import { test } from "node:test";
import assert from "node:assert/strict";
import {
  growthSeries,
  nepaliDigits,
  nextGrowthSeries,
  pinnedComment,
  postAtFor,
  seriesFollowText,
  seriesLabel,
  seriesTitle,
  slotOfDay,
  upcomingEvents,
} from "@dualflow/shared";
import { calendarNote } from "./growth-topic";
import { seriesEpisodeOf } from "./steps/index";

/** A moment given in Nepal time (UTC+5:45). */
const nepal = (iso: string) => new Date(new Date(`${iso}Z`).getTime() - (5 * 60 + 45) * 60_000);

test("post at: the day's 1st short gets the morning slot, the 2nd the evening slot (Nepal time)", () => {
  const made = nepal("2026-11-29T01:10:00");
  assert.equal(postAtFor({ language: "ne", format: "SHORT", createdAt: made, slot: 0 }).getTime(), nepal("2026-11-29T07:30:00").getTime());
  assert.equal(postAtFor({ language: "ne", format: "SHORT", createdAt: made, slot: 1 }).getTime(), nepal("2026-11-29T20:00:00").getTime());
  assert.equal(postAtFor({ language: "en", format: "SHORT", createdAt: made, slot: 0 }).getTime(), nepal("2026-11-29T06:00:00").getTime());
  assert.equal(postAtFor({ language: "en", format: "SHORT", createdAt: made, slot: 5 }).getTime(), nepal("2026-11-29T19:30:00").getTime());
});

test("post at: a time that has passed moves to the next day", () => {
  const made = nepal("2026-11-29T10:00:00");
  assert.equal(postAtFor({ language: "ne", format: "SHORT", createdAt: made, slot: 0 }).getTime(), nepal("2026-11-30T07:30:00").getTime());
});

test("post at: full videos go to the next Friday slot", () => {
  const sunday = nepal("2026-11-29T02:00:00"); // 29 Nov 2026 is a Sunday
  assert.equal(postAtFor({ language: "ne", format: "LONG", createdAt: sunday }).getTime(), nepal("2026-12-04T19:00:00").getTime());
  assert.equal(postAtFor({ language: "en", format: "LONG", createdAt: sunday }).getTime(), nepal("2026-12-04T06:00:00").getTime());
  const fridayLate = nepal("2026-12-04T20:00:00");
  assert.equal(postAtFor({ language: "ne", format: "LONG", createdAt: fridayLate }).getTime(), nepal("2026-12-11T19:00:00").getTime());
});

test("slot of day counts earlier videos of the same Nepal day only", () => {
  const a = nepal("2026-11-29T01:05:00");
  const b = nepal("2026-11-29T01:35:00");
  const yesterday = nepal("2026-11-28T23:50:00");
  assert.equal(slotOfDay(a, [yesterday, a, b]), 0);
  assert.equal(slotOfDay(b, [yesterday, a, b]), 1);
});

test("series labels, titles and follow text", () => {
  const s = growthSeries("nepal-fact")!;
  assert.equal(seriesLabel(s, "en", 12), "Nepal Fact #12");
  assert.equal(seriesLabel(s, "ne", 12), "नेपाल फ्याक्ट #१२");
  assert.equal(nepaliDigits(2026), "२०२६");
  assert.equal(seriesTitle("Why Nepal's flag is not a rectangle", "Nepal Fact #12"), "Why Nepal's flag is not a rectangle | Nepal Fact #12");
  // A title that already has the label is not labelled twice.
  assert.equal(seriesTitle("Nepal's flag | Nepal Fact #12", "Nepal Fact #12"), "Nepal's flag | Nepal Fact #12");
  assert.ok(seriesTitle("x".repeat(150), "Nepal Fact #12").length <= 100);
  assert.equal(seriesFollowText(s, "en", 12), "Follow for Nepal Fact #13");
});

test("next series: longest unused first; festival series only near a big day", () => {
  const now = new Date("2026-12-01T00:00:00Z");
  const lastUsed = { "nepal-fact": new Date("2026-11-30"), "himalaya-files": new Date("2026-11-20") };
  const enabled = ["nepal-fact", "himalaya-files", "festival-facts"];
  assert.equal(nextGrowthSeries({ enabled, lastUsed, eventSoon: false, now }), "himalaya-files");
  assert.equal(nextGrowthSeries({ enabled, lastUsed, eventSoon: true, now }), "festival-facts");
  assert.equal(nextGrowthSeries({ enabled, lastUsed: { ...lastUsed, "festival-facts": new Date("2026-11-30") }, eventSoon: true, now }), "himalaya-files");
  assert.equal(nextGrowthSeries({ enabled: ["festival-facts"], lastUsed: {}, eventSoon: false, now }), null);
});

test("big days: International Mountain Day is found 3-7 days before", () => {
  assert.deepEqual(upcomingEvents(nepal("2026-12-06T09:00:00")).map((e) => e.inDays), [5]);
  assert.equal(upcomingEvents(nepal("2026-12-01T09:00:00")).length, 0);
  assert.match(calendarNote(nepal("2026-12-06T09:00:00")), /International Mountain Day in 5 days/);
  assert.match(calendarNote(nepal("2026-04-10T09:00:00")), /Everest climbing season/);
});

test("pinned comment: question, playlist, and the full-video link for shorts", () => {
  const c = pinnedComment({ language: "en", question: "Did you know this?", series: { label: "Nepal Fact #12", playlist: "Nepal Facts" } });
  assert.equal(c, '💬 Did you know this?\n📺 All episodes: "Nepal Facts" playlist');
  const short = pinnedComment({ language: "ne", question: "थाहा थियो?", forShortOfLong: true, longLink: "https://youtu.be/x" });
  assert.match(short, /पूरा भिडियो यहाँ हेर्नुहोस्: https:\/\/youtu\.be\/x/);
  assert.equal(pinnedComment({ language: "en" }), "");
});

test("series episode of a topic: only growth series with a number", () => {
  assert.equal(seriesEpisodeOf({ category: "politics", series: "pm-files", episode: null }, "en"), null);
  assert.equal(seriesEpisodeOf({ category: "series", series: "unknown", episode: 3 }, "en"), null);
  const ep = seriesEpisodeOf({ category: "series", series: "himalaya-files", episode: 3 }, "ne")!;
  assert.equal(ep.label, "हिमाल फाइल #३");
  assert.match(ep.playlist, /हिमाल फाइल/);
});
