/** The Scripts page's routes, through the real app and a real database. */
import { test, after, before } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { prisma } from "@dualflow/db";
import { readDoor, useDoor as openDoor, type DoorCall } from "./script-door";

const skip = !process.env.DATABASE_URL && "DATABASE_URL not set";
const text = readFileSync(new URL("../../../packages/queue/test-data/elephants.json", import.meta.url), "utf8");
const code = "nepal-wild-elephants";
let app: Awaited<ReturnType<typeof import("./app").buildApp>>;
const call = async (method: "GET" | "POST" | "DELETE", url: string, body?: object) => {
  const r = await app.inject({ method, url, headers: { "x-internal-key": "test-key" }, ...(body ? { payload: body } : {}) });
  return { status: r.statusCode, body: r.json() };
};
const clean = async () => {
  await prisma.storedScript.deleteMany({ where: { code } });
  await prisma.appSetting.deleteMany({ where: { key: "scripts.store" } });
};

before(async () => {
  if (skip) return;
  process.env.INTERNAL_API_KEY = "test-key";
  delete process.env.GITHUB_DISPATCH_TOKEN; // never start a real run from a test
  app = await (await import("./app")).buildApp({ logger: false });
  await clean();
});
after(async () => {
  if (!skip) {
    await clean();
    await app.close();
  }
  await prisma.$disconnect();
});

test("check saves nothing, add saves, and the same block can be replaced but not used twice", { skip }, async () => {
  const checked = await call("POST", "/scripts/check", { text });
  assert.deepEqual(checked.body.scripts[0].errors, []);
  assert.equal(await prisma.storedScript.count({ where: { code } }), 0);

  assert.equal((await call("POST", "/scripts", { text, ids: [] })).status, 400);
  assert.equal((await call("POST", "/scripts", { text: text.replace("guests", "visitors"), ids: [code] })).status, 400, "a changed script is refused by the server too");
  assert.deepEqual((await call("POST", "/scripts", { text, ids: [code] })).body, { added: 1 });

  const page = (await call("GET", "/scripts")).body;
  assert.equal(page.on, false);
  const row = page.waiting.find((w: { code: string }) => w.code === code);
  assert.match(page.copyList, /guests from India/);
  assert.match((await call("POST", "/scripts/check", { text })).body.scripts[0].warnings.join(), /replaces the old text/);

  // Make now works with the switch off; without a GitHub key it says that nothing was started.
  const made = await call("POST", `/scripts/${row.id}/make`, {});
  assert.equal(made.status, 200);
  assert.equal(made.body.github.started, false);
  assert.equal((await call("POST", `/scripts/${row.id}/make`, {})).status, 409);
  // It stands under "Being made", not picked up yet, until a step has run. Without a key, Start says why it can not.
  const mine = async () => (await call("GET", "/scripts")).body.making.find((m: { code: string }) => m.code === code);
  assert.equal((await mine()).started, false);
  assert.match((await call("POST", "/scripts/start", {})).body.error, /key does not work/);
  await prisma.pipelineJob.updateMany({ where: { storyId: made.body.storyId }, data: { status: "RUNNING" } });
  assert.equal((await mine()).started, true);
  assert.equal((await call("DELETE", `/scripts/${row.id}`)).status, 409, "a used script stays on the list");
  assert.match((await call("POST", "/scripts/check", { text })).body.scripts[0].errors.join(), /already made/);

  await prisma.pipelineJob.deleteMany({ where: { storyId: made.body.storyId } });
  const story = await prisma.story.delete({ where: { id: made.body.storyId } });
  await prisma.topic.delete({ where: { id: story.topicId } });
  await prisma.auditLog.deleteMany({ where: { target: story.id } });
});

test("Generate now says it when the store is on and empty", { skip }, async () => {
  await call("POST", "/scripts/switch", { on: true });
  assert.deepEqual((await call("GET", "/auto")).body.scripts, { on: true, waiting: 0, next: [] });
  const r = await call("POST", "/auto/generate-now", {});
  assert.equal(r.status, 409);
  assert.match(r.body.message, /script list is empty/);
  await call("POST", "/scripts/switch", { on: false });
  assert.equal((await call("GET", "/auto")).body.scripts.on, false);
});

test("full videos: off by default, and off means nothing starts", { skip }, async () => {
  await prisma.appSetting.deleteMany({ where: { key: "video.full" } });
  assert.equal((await call("GET", "/auto")).body.full.on, false);
  assert.equal((await call("POST", "/auto/full", {})).status, 400);
  await prisma.storedScript.updateMany({ where: { code }, data: { status: "WAITING" } });
  const ws = await prisma.workspace.findFirstOrThrow({ where: { slug: "default" } });
  const raw = JSON.parse(text).scripts[0];
  const row = await prisma.storedScript.create({ data: { workspaceId: ws.id, code: "full-test", topic: "Full test", kind: "full-animal", data: raw, lock: raw.lock } });
  const page = (await call("GET", "/scripts")).body;
  assert.equal(page.fullOn, false);
  const shown = page.waiting.find((w: { code: string }) => w.code === "full-test");
  assert.deepEqual([shown.video, shown.kind], ["full", "animal"]);
  assert.match(page.copyList, /\(full video\) Full test/);
  const r = await call("POST", `/scripts/${row.id}/make`, {});
  assert.equal(r.status, 409);
  assert.match(r.body.error, /switched off/);
  assert.equal((await prisma.storedScript.findUniqueOrThrow({ where: { id: row.id } })).status, "WAITING");
  assert.deepEqual((await call("POST", "/auto/full", { on: true })).body, { on: true });
  assert.equal((await call("GET", "/auto")).body.full.on, true);
  await prisma.storedScript.delete({ where: { id: row.id } });
  await prisma.appSetting.deleteMany({ where: { key: "video.full" } });
});

test("the script door: check saves nothing, add saves, a second add stops", { skip }, async () => {
  await clean();
  const door = (async (path: string, body?: object) => (await call(body ? "POST" : "GET", path, body)).body) as DoorCall;
  assert.equal((await openDoor({ text }, door)).status, 200);
  assert.equal(await prisma.storedScript.count({ where: { code } }), 0);
  assert.equal((await openDoor({ text: text.replace("guests", "visitors"), add: true }, door)).status, 422, "a changed script is refused");
  assert.equal((await openDoor({ text, add: true, evenIfClash: true }, door)).body.added, 1);
  assert.equal((await prisma.auditLog.findFirst({ where: { target: code }, orderBy: { createdAt: "desc" } }))?.actor, "script-door");
  assert.equal((await openDoor({ text, add: true }, door)).status, 409, "the same id waits already");
  const list = await readDoor(door);
  assert.deepEqual(Object.keys(list.body).sort(), ["auto", "copyList", "full", "on", "waiting"]);
  await call("POST", "/auto", { enabled: false });
  assert.equal((await readDoor(door)).body.auto, false, "Auto mode off is told, because then no night video is made");
  await call("POST", "/auto", { enabled: true });
  assert.equal((await readDoor(door)).body.auto, true);
  assert.deepEqual(list.body.full, { on: false, waiting: 0 }, "nothing saved = full videos are off; a Short is not counted as a full script");
  assert.match(String(list.body.copyList), /guests from India/);
});
