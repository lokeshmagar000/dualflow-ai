/** The script store in a real database (only when DATABASE_URL is set, like queue.test.ts). */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { prisma, shortStoriesMadeSince, type Prisma } from "@dualflow/db";
import { fullVideosOn, inUse, makeStoryFromScript, nextScript, readLanguages, readScripts, scriptProblem, scriptStoreOn, setEnglishVideos, setFullVideos, setScriptStore, videoLanguages, waitingScripts } from "./index";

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
  assert.deepEqual(story.variants.map((v) => v.language), ["ne"], "nothing chosen = Nepali only");
  assert.equal(story.topic.category, "script-store");
  assert.equal(await prisma.pipelineJob.count({ where: { storyId: story.id, step: "research" } }), 1);
  assert.equal(await shortStoriesMadeSince(ws, new Date(Date.now() - 60_000)), 1);
  assert.equal((await prisma.storedScript.findUniqueOrThrow({ where: { id: a.id } })).status, "USED");
});

test("English on: the next story has both videos again; on hold: only Nepali", { skip }, async () => {
  assert.deepEqual(await videoLanguages(ws), ["ne"]);
  for (const [on, expected] of [[true, ["en", "ne"]], [false, ["ne"]]] as const) {
    await setEnglishVideos(ws, on);
    const story = (await makeStoryFromScript(ws, (await add(`english-${on}`)).id))!;
    const variants = await prisma.variant.findMany({ where: { storyId: story.id } });
    assert.deepEqual(variants.map((v) => v.language).sort(), expected);
  }
});

test("languages: reading the setting, and which videos a remake makes", () => {
  assert.deepEqual(readLanguages("en, ne"), ["ne", "en"]);
  assert.equal(readLanguages("xx"), null);
  assert.equal(readLanguages(undefined), null);
  const [ne, en] = [{ language: "ne" }, { language: "en" }];
  assert.deepEqual(inUse([ne, en], ["ne"]), [ne]);
  assert.deepEqual(inUse([ne, en], ["ne", "en"]), [ne, en]);
  assert.deepEqual(inUse([en], ["ne"]), [en], "an English-only story can still be made again");
});

test("a script that was changed in the database makes no story", { skip }, async () => {
  const bad = await add("changed", { data: { ...raw, topic: "Another topic" } as Prisma.InputJsonValue });
  await assert.rejects(makeStoryFromScript(ws, bad.id), /lock does not fit/);
  assert.equal((await prisma.storedScript.findUniqueOrThrow({ where: { id: bad.id } })).status, "WAITING");
});

/** Another connection holds the script's row, so taking the script has to wait: a slow database. */
async function whileRowIsHeld<T>(id: string, ms: number, work: () => Promise<T>): Promise<T> {
  let held!: () => void;
  const isHeld = new Promise<void>((r) => (held = r));
  const holder = prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "StoredScript" WHERE id = ${id} FOR UPDATE`;
    held();
    await new Promise((r) => setTimeout(r, ms));
  }, { timeout: ms + 5_000 });
  await isHeld;
  const [result] = await Promise.all([work(), holder]);
  return result;
}

test("a database that needs more than 5 seconds still makes the story", { skip }, async () => {
  const slow = await add("slow");
  assert.ok(await whileRowIsHeld(slow.id, 5_500, () => makeStoryFromScript(ws, slow.id)));
  assert.equal((await prisma.storedScript.findUniqueOrThrow({ where: { id: slow.id } })).status, "USED");
});

test("a database that is far too slow leaves the script waiting, says so in plain words, and the next try makes one story", { skip }, async () => {
  const row = await add("too-slow");
  const stories = () => prisma.story.count({ where: { workspaceId: ws } });
  const before = await stories();
  await whileRowIsHeld(row.id, 900, () =>
    assert.rejects(makeStoryFromScript(ws, row.id, "owner", { maxWait: 2_000, timeout: 300 }), (err: Error) => /too slow to start this script/.test(err.message) && !/invocation/.test(err.message)),
  );
  const after = await prisma.storedScript.findUniqueOrThrow({ where: { id: row.id } });
  assert.deepEqual([after.status, after.storyId, await stories()], ["WAITING", null, before]);
  assert.ok(await makeStoryFromScript(ws, row.id));
  assert.equal(await makeStoryFromScript(ws, row.id), null);
  assert.equal(await stories(), before + 1);
});

test("full videos are off until they are turned on", { skip }, async () => {
  assert.equal(await fullVideosOn(ws), false);
  await setFullVideos(ws, true);
  assert.equal(await fullVideosOn(ws), true);
  await setFullVideos(ws, false);
  assert.equal(await fullVideosOn(ws), false);
});

test("a full video script never takes the place of a short, and the other way round", { skip }, async () => {
  await prisma.storedScript.deleteMany({ where: { workspaceId: ws, status: "WAITING" } });
  const full = await add("full-one", { kind: "full-history", pinnedAt: new Date() });
  assert.equal(await nextScript(ws), null);
  assert.equal(await waitingScripts(ws), 0);
  const short = await add("short-one");
  assert.equal((await nextScript(ws))?.id, short.id);
  assert.equal((await nextScript(ws, "full"))?.id, full.id);
  assert.deepEqual([await waitingScripts(ws), await waitingScripts(ws, "full")], [1, 1]);
  await prisma.storedScript.deleteMany({ where: { workspaceId: ws, status: "WAITING" } });
});
