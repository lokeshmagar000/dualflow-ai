import { test } from "node:test";
import assert from "node:assert/strict";
import { countTopics, filterTopics, pageOfTopic, readFilter, type IndexTopic } from "./ready-filter";

const v = (language: string, title: string, uploaded = false, file = true) => ({ language, title, outputKey: file ? "k" : null, manualUploadedAt: uploaded ? new Date() : null });
const topics: IndexTopic[] = [
  // 25 Dec 23:27 UTC is already 26 Dec 5:12 AM in Nepal.
  { id: "lukla", createdAt: new Date("2026-12-25T23:27:00Z"), format: "SHORT", topic: { title: "Lukla Airport runway" }, variants: [v("en", "527 Metres Of Danger"), v("ne", "नेपालको लुक्ला विमानस्थल")] },
  { id: "everest", createdAt: new Date("2026-12-25T07:01:00Z"), format: "SHORT", topic: { title: "Mount Everest" }, variants: [v("en", "Everest grows"), v("ne", "सगरमाथा", true)] },
  { id: "mukti", createdAt: new Date("2026-12-24T20:53:00Z"), format: "LONG", topic: { title: "Muktinath Temple" }, variants: [v("en", "The eternal flame"), v("ne", "मुक्तिनाथ #२१")] },
];
const ids = (list: IndexTopic[]) => list.map((t) => t.id);

test("no filter keeps every topic", () => {
  assert.deepEqual(ids(filterTopics(topics, {})), ["lukla", "everest", "mukti"]);
});

test("a day is the day in Nepal, not in UTC", () => {
  assert.deepEqual(ids(filterTopics(topics, { day: "2026-12-26" })), ["lukla"]);
  assert.deepEqual(ids(filterTopics(topics, { day: "2026-12-25" })), ["everest", "mukti"]);
});

test("short / full, language still to post, and all of them together", () => {
  assert.deepEqual(ids(filterTopics(topics, { kind: "full" })), ["mukti"]);
  assert.deepEqual(ids(filterTopics(topics, { left: "ne" })), ["lukla", "mukti"]); // Everest's Nepali video is uploaded
  assert.deepEqual(ids(filterTopics(topics, { day: "2026-12-25", kind: "short", left: "en" })), ["everest"]);
});

test("a language whose file was deleted does not wait for upload", () => {
  const gone: IndexTopic = { ...topics[0]!, variants: [v("ne", "x", false, false), v("en", "y")] };
  assert.deepEqual(filterTopics([gone], { left: "ne" }), []);
});

test("search looks in the topic, the English title and the Nepali title", () => {
  assert.deepEqual(ids(filterTopics(topics, { q: "EVEREST" })), ["everest"]);
  assert.deepEqual(ids(filterTopics(topics, { q: "सगरमाथा" })), ["everest"]);
  assert.deepEqual(ids(filterTopics(topics, { q: "danger lukla" })), ["lukla"]);
  assert.deepEqual(ids(filterTopics(topics, { q: "#21" })), ["mukti"]); // Nepali digits are found too
  assert.deepEqual(filterTopics(topics, { q: "tiger" }), []);
});

test("the numbers cover every topic of the tab", () => {
  const c = countTopics(topics);
  assert.deepEqual(c.days, [{ day: "2026-12-26", count: 1 }, { day: "2026-12-25", count: 2 }]);
  assert.equal(c.days.reduce((n, d) => n + d.count, 0), c.total);
  assert.equal(c.full + c.short, c.total);
  assert.deepEqual(c.left, { ne: 2, en: 3 });
});

test("unknown values in the address are ignored", () => {
  assert.deepEqual(readFilter({ day: "tomorrow", kind: "x", left: ["ne"], q: "  " }), {});
  assert.deepEqual(readFilter({ day: "2026-12-26", kind: "full", left: "en", q: " a " }), { day: "2026-12-26", kind: "full", left: "en", q: "a" });
});

test("the page that holds a topic", () => {
  assert.equal(pageOfTopic(topics, "mukti", 2), 2);
  assert.equal(pageOfTopic(topics, "lukla", 2), 1);
  assert.equal(pageOfTopic(topics, "none", 2), null);
  assert.equal(pageOfTopic(topics, undefined, 2), null);
});
