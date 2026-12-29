/** The script store in a real database (only when DATABASE_URL is set, like queue.test.ts). */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { prisma, shortStoriesMadeSince, type Prisma } from "@dualflow/db";
import { makeStoryFromScript, nextScript, readScripts, scriptProblem, scriptStoreOn, setScriptStore, waitingScripts } from "./index";

const skip = !process.env.DATABASE_URL && "DATABASE_URL not set";
const raw = readScripts(readFileSync(new URL("../test-data/elephants.json", import.meta.url), "utf8")).scripts[0]!.raw;
let ws = "";
const add = (code: string, extra: Partial<Prisma.StoredScriptUncheckedCreateInput> = {}) =>
  prisma.storedScript.create({ data: { workspaceId: ws, code, topic: code, kind: "animal", data: raw as Prisma.InputJsonValue, lock: String(raw.lock), ...extra } });

before(async () => {
  if (!skip) ws = (await prisma.workspace.create({ data: { slug: `store-test-${Date.now()}`, name: "test" } })).id;
});
after(async () => {
  if (!skip) {
    const stories = await prisma.story.findMany({ where: { workspaceId: ws }, select: { id: true } });
    await prisma.pipelineJob.deleteMany({ where: { storyId: { in: stories.map((s) => s.id) } } });
    await prisma.workspace.delete({ where: { id: ws } });
  }
  await prisma.$disconnect();
});

test("the switch is off until it is turned on", { skip }, async () => {
  assert.equal(await scriptStoreOn(ws), false);
  await setScriptStore(ws, true);
  assert.equal(await scriptStoreOn(ws), true);
  await setScriptStore(ws, false);
  assert.equal(await scriptStoreOn(ws), false);
});

test("order: 'Make next' first, then as they were added", { skip }, async () => {
  const at = new Date(Date.now() - 60_000);
  await add("b", { createdAt: at, position: 1 });
  const a = await add("a", { createdAt: at, position: 0 });
  const c = await add("c");
  assert.equal((await nextScript(ws))?.id, a.id);
  await prisma.storedScript.update({ where: { id: c.id }, data: { pinnedAt: new Date() } });
  assert.equal((await nextScript(ws))?.id, c.id);
  await scriptProblem(c.id, "too few pictures");
  assert.equal((await nextScript(ws))?.id, a.id);
  assert.equal(await waitingScripts(ws), 2);
});

test("two runs at the same moment make one story, and it counts for the day", { skip }, async () => {
  const a = (await nextScript(ws))!;
  const made = (await Promise.all([makeStoryFromScript(ws, a.id), makeStoryFromScript(ws, a.id)])).filter(Boolean);
  assert.equal(made.length, 1);
  const story = await prisma.story.findUniqueOrThrow({ where: { id: made[0]!.id }, include: { variants: true, topic: true } });
  assert.deepEqual(story.variants.map((v) => v.language).sort(), ["en", "ne"]);
  assert.equal(story.topic.category, "script-store");
  assert.equal(await prisma.pipelineJob.count({ where: { storyId: story.id, step: "research" } }), 1);
  assert.equal(await shortStoriesMadeSince(ws, new Date(Date.now() - 60_000)), 1);
  assert.equal((await prisma.storedScript.findUniqueOrThrow({ where: { id: a.id } })).status, "USED");
});

test("a script that was changed in the database makes no story", { skip }, async () => {
  const bad = await add("changed", { data: { ...raw, topic: "Another topic" } as Prisma.InputJsonValue });
  await assert.rejects(makeStoryFromScript(ws, bad.id), /lock does not fit/);
  assert.equal((await prisma.storedScript.findUniqueOrThrow({ where: { id: bad.id } })).status, "WAITING");
});
