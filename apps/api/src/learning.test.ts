/** LEARNING through the real routes: numbers are saved, replaced and read again; mistakes reach the topic list. */
import { after, test } from "node:test";
import assert from "node:assert/strict";
import { prisma } from "@dualflow/db";
import { MISTAKE_KEY, resultKey } from "@dualflow/shared";
import { numberOf } from "./routes/ready";

test("numbers as people type them", () => {
  assert.deepEqual(["1,234", "१२३४", " 71.5 % ", "abc", "", "-5", null].map(numberOf), [1234, 1234, 71.5, null, null, null, null]);
});

const skip = !process.env.DATABASE_URL && "DATABASE_URL not set";
const made: { story?: string; topic?: string; keys: string[] } = { keys: [] };

after(async () => {
  if (skip) return;
  await prisma.appSetting.deleteMany({ where: { key: { in: made.keys } } });
  if (made.story) await prisma.story.deleteMany({ where: { id: made.story } });
  if (made.topic) await prisma.topic.deleteMany({ where: { id: made.topic } });
  await prisma.$disconnect();
});

test("save, replace, refuse, and show on the Ready page and in the topic list", { skip }, async () => {
  const { buildApp } = await import("./app");
  const { getDefaultWorkspace } = await import("./workspace");
  process.env.INTERNAL_API_KEY = "test-key";
  const app = await buildApp({ logger: false });
  await app.ready();
  const ws = await getDefaultWorkspace();
  const topic = await prisma.topic.create({ data: { workspaceId: ws.id, title: "Learning test yaks", source: "MANUAL", status: "USED" } });
  made.topic = topic.id;
  const story = await prisma.story.create({
    data: {
      workspaceId: ws.id, topicId: topic.id, format: "SHORT", status: "READY",
      variants: { create: { language: "en", status: "READY", title: "Whose Milk Is in Yak Cheese?", description: "Yak cheese is made from the milk of the nak.", hashtags: ["Yak", "Nepal", "NamasteFacts"], durationSec: 28, outputKey: "x.mp4", manualUploadedAt: new Date(), style: { hookLines: ["Yaks give", "no milk"] }, scenes: { create: { order: 1, text: "Yaks give no milk." } } } },
    },
    include: { variants: true },
  });
  made.story = story.id;
  const id = story.variants[0]!.id;
  made.keys.push(resultKey("youtube", id), resultKey("facebook", id), `${MISTAKE_KEY}${id}.1`);
  const headers = { "x-internal-key": "test-key" };
  const post = async (body: object) => (await app.inject({ method: "POST", url: `/variants/${id}/result`, payload: body, headers })).statusCode;
  assert.equal(await post({ platform: "tiktok", views: 5, typed: 5 }), 400);
  assert.equal(await post({ platform: "youtube", views: "many", typed: 5 }), 400);
  assert.equal(await post({ platform: "youtube", views: 10, typed: 101 }), 400);
  assert.equal(await post({ platform: "facebook", views: 10, typed: 9000 }), 400);
  assert.equal(await post({ platform: "youtube", views: 10, typed: 50 }), 200);
  assert.equal(await post({ platform: "youtube", views: "1,200", typed: "71%" }), 200);
  assert.equal(await post({ platform: "facebook", views: 300, typed: 14 }), 200);
  assert.equal(JSON.parse((await prisma.appSetting.findFirstOrThrow({ where: { key: resultKey("facebook", id) } })).value).held, 50);
  await prisma.appSetting.create({ data: { workspaceId: ws.id, key: `${MISTAKE_KEY}${id}.1`, value: JSON.stringify({ at: "2026-12-31T00:00:00Z", topic: "Learning test yaks", language: "en", state: "fixed", note: "wrong picture (Highland cattle)", pictures: [] }) } });

  const page = (await app.inject({ url: `/ready?show=uploaded&open=${story.id}`, headers })).json();
  const v = page.stories.find((s: { id: string }) => s.id === story.id).variants[0];
  assert.deepEqual([...v.results].sort((a, b) => b.views - a.views), [{ platform: "youtube", views: 1200, typed: 71 }, { platform: "facebook", views: 300, typed: 14 }]);
  assert.deepEqual([v.facebook.score, v.youtube.score, v.youtube.total], [5, 5, 5]);
  assert.equal(v.scenes, undefined);
  assert.match((await app.inject({ url: "/scripts", headers })).json().copyList, /Learning test yaks \(en\): wrong picture \(Highland cattle\)/);
  await app.close();
});
