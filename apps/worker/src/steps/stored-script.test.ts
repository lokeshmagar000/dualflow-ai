/** A story from the script store: the approved words reach the database unchanged, and no AI is asked. */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { prisma, type Prisma } from "@dualflow/db";
import { setEnglishVideos, makeStoryFromScript, readScripts, type StoreScript } from "@dualflow/queue";
import { addFromStore } from "../auto-ideas";
import { StopError } from "../errors";
import { steps } from "./index";

const skip = !process.env.DATABASE_URL && "DATABASE_URL not set";
const { raw, script } = readScripts(readFileSync(new URL("../../../../packages/queue/test-data/elephants.json", import.meta.url), "utf8")).scripts[0]!;
let ws = "";
const add = (code: string, position = 0) =>
  prisma.storedScript.create({ data: { workspaceId: ws, code, topic: code, kind: "animal", data: raw as Prisma.InputJsonValue, lock: String(raw.lock), position } });

/** Any call to the internet fails the test: these steps must not need one. */
const realFetch = globalThis.fetch;
before(async () => {
  globalThis.fetch = (async (url: unknown) => { throw new Error(`no internet here: ${String(url)}`); }) as typeof fetch;
  if (!skip) ws = (await prisma.workspace.create({ data: { slug: `store-steps-${Date.now()}`, name: "test" } })).id;
});
after(async () => {
  globalThis.fetch = realFetch;
  if (!skip) {
    const stories = await prisma.story.findMany({ where: { workspaceId: ws }, select: { id: true } });
    await prisma.pipelineJob.deleteMany({ where: { storyId: { in: stories.map((s) => s.id) } } });
    await prisma.workspace.delete({ where: { id: ws } });
  }
  await prisma.$disconnect();
});

test("research and script copy the approved script, also when they run again", { skip }, async () => {
  await setEnglishVideos(ws, true); // both languages
  const row = await add("one");
  const { id: storyId } = (await makeStoryFromScript(ws, row.id))!;
  await steps.research({ storyId, run: 1 });
  const variants = await prisma.variant.findMany({ where: { storyId } });
  for (const round of [1, 2]) {
    for (const v of variants) await steps.script({ storyId, variantId: v.id, run: 1 });
    for (const v of await prisma.variant.findMany({ where: { storyId }, include: { scenes: { orderBy: { order: "asc" } } } })) {
      const s = script as StoreScript;
      assert.deepEqual(v.scenes.map((x) => x.text), s.scenes.map((x) => x[v.language as "ne" | "en"]), `round ${round}`);
      assert.equal(v.title, s[v.language as "ne" | "en"].title);
    }
  }
  assert.equal(await prisma.costEvent.count({ where: { workspaceId: ws } }), 0, "no AI request");
  assert.equal(await prisma.pipelineJob.count({ where: { storyId, step: "voice" } }), 2);
  assert.equal(await prisma.researchNote.count({ where: { topic: { stories: { some: { id: storyId } } } } }), script!.facts.length);

  // Changed after the approval: the story stops, nothing is written.
  await prisma.storedScript.update({ where: { id: row.id }, data: { data: { ...raw, topic: "changed" } as Prisma.InputJsonValue } });
  await assert.rejects(steps.script({ storyId, variantId: variants[0]!.id, run: 1 }), StopError);
});

test("the night run takes scripts only, sets one without pictures aside, and stops when the list is empty", { skip }, async () => {
  const [bad, good] = [await add("two", 1), await add("three", 2)];
  let asked = 0;
  const added = await addFromStore(ws, 2, async () => (asked++ === 0 ? 'is about "x", and the free photo sites have only 1 picture(s) of it' : ""));
  assert.equal(added, 1);
  const status = async (id: string) => prisma.storedScript.findUniqueOrThrow({ where: { id } });
  assert.equal((await status(bad.id)).status, "PROBLEM");
  assert.match((await status(bad.id)).problem!, /too few pictures/);
  assert.equal((await status(good.id)).status, "USED");
  assert.equal(await addFromStore(ws, 2, null), 0);
});
