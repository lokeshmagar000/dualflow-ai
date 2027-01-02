/** Fix a held video, through the real app and a real database: where the mistake is, and only the video step runs again. */
import { test, after, before } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { prisma } from "@dualflow/db";
import { saveFile } from "@dualflow/storage";
import { getDefaultWorkspace } from "./workspace";

const skip = !process.env.DATABASE_URL && "DATABASE_URL not set";
const TITLE = "Held video test";
const REASON = "Held back: the AI looked at the finished Nepali video and saw wrong picture at 0:05 (Shows olives.).";
const root = mkdtempSync(path.join(tmpdir(), "held-"));
let app: Awaited<ReturnType<typeof import("./app").buildApp>>;
const call = async (method: "GET" | "POST" | "DELETE", url: string, body?: object) => {
  const r = await app.inject({ method, url, headers: { "x-internal-key": "test-key" }, ...(body ? { payload: body } : {}) });
  return { status: r.statusCode, body: r.json() };
};
const clean = async () => {
  const stories = await prisma.story.findMany({ where: { topic: { title: TITLE } }, select: { id: true } });
  await prisma.pipelineJob.deleteMany({ where: { storyId: { in: stories.map((s) => s.id) } } });
  await prisma.story.deleteMany({ where: { topic: { title: TITLE } } });
  await prisma.storedScript.deleteMany({ where: { code: "held-test" } });
  await prisma.topic.deleteMany({ where: { title: TITLE } });
};

/** A story whose Nepali video was held at line 2. */
async function makeHeld() {
  const ws = await getDefaultWorkspace();
  const topic = await prisma.topic.create({ data: { workspaceId: ws.id, title: TITLE, source: "MANUAL", status: "USED" } });
  const plan = ["one", "two", "three"].map((w) => ({ purpose: "point", visualQuery: `${w} search`, altQuery: "", backupQuery: "", mustShow: `${w} picture`, named: "" }));
  const story = await prisma.story.create({
    data: {
      workspaceId: ws.id, topicId: topic.id, status: "FAILED", lastError: REASON, visualPlan: plan, research: { summary: "s", heroShot: { query: "open", mustShow: "opening" } },
      variants: { create: { language: "ne", status: "FAILED", lastError: REASON, scenes: { create: [0, 1, 2].map((i) => ({ order: i + 1, text: `line ${i + 1}`, startMs: i * 4000, endMs: (i + 1) * 4000 })) } } },
    },
    include: { variants: true },
  });
  const voice = `stories/${story.id}/ne/run-1/voice.wav`;
  await saveFile(voice, "voice");
  await prisma.voiceover.create({ data: { variantId: story.variants[0]!.id, provider: "mock", voice: "v", storageKey: voice } });
  await prisma.storedScript.create({ data: { workspaceId: ws.id, code: "held-test", topic: TITLE, kind: "animal", data: {}, lock: "x", status: "USED", usedAt: new Date(), storyId: story.id } });
  await prisma.pipelineJob.create({ data: { key: `held-test-${story.id}`, step: "render", storyId: story.id, variantId: story.variants[0]!.id, status: "FAILED" } });
  return { story, variant: story.variants[0]!, voice };
}
const mine = async () => (await call("GET", "/scripts")).body.problems.find((p: { code: string }) => p.code === "held-test");

before(async () => {
  if (skip) return;
  process.env.INTERNAL_API_KEY = "test-key";
  process.env.STORAGE = "local";
  process.env.STORAGE_DIR = root;
  delete process.env.GITHUB_DISPATCH_TOKEN; // never start a real run from a test
  app = await (await import("./app")).buildApp({ logger: false });
  await clean();
});
after(async () => {
  if (!skip) {
    await clean();
    await app.close();
  }
  rmSync(root, { recursive: true, force: true });
  await prisma.$disconnect();
});

test("the Scripts page says which line, what was wanted and what was searched", { skip }, async () => {
  const { story, voice } = await makeHeld();
  const [video] = (await mine()).held;
  assert.equal(video.kept, false);
  assert.deepEqual(video.faults, [{ kind: "wrong_picture", atMs: 5500, why: "Shows olives.", order: 2, line: "line 2", wanted: "two picture", searched: ["two search"] }]);
  await saveFile(`stories/${story.id}/ne/kept/kept.json`, JSON.stringify({ voiceKey: "another voice" }));
  assert.equal((await mine()).held[0].kept, false, "pictures of another voice do not fit");
  await saveFile(`stories/${story.id}/ne/kept/kept.json`, JSON.stringify({ voiceKey: voice }));
  assert.equal((await mine()).held[0].kept, true);
  assert.equal((await call("GET", `/stories/${story.id}`)).body.held[0].faults[0].order, 2);
  await clean();
});

test("fix: bad input changes nothing; a good one changes one picture and queues only the video step", { skip }, async () => {
  const { story, variant } = await makeHeld();
  const fix = (lines: unknown) => call("POST", `/stories/${story.id}/fix-pictures`, { lines });
  for (const [lines, reason] of [
    [[], /at least one/],
    [[{ order: 2, show: "नुन खानी", search: ["salt"] }], /English/],
    [[{ order: 2, show: "a salt mine" }], /both/],
    [[{ order: 9, show: "a salt mine", search: ["salt"] }], /no such line/],
    [[{ order: 2 }], /own photo/],
    [[{ order: 2, show: "aaa", search: ["salt"] }, { order: 2, show: "bbb", search: ["salt"] }], /twice/],
  ] as const) {
    const r = await fix(lines);
    assert.equal(r.status, 400);
    assert.match(r.body.error, reason);
  }
  assert.equal((await prisma.story.findUniqueOrThrow({ where: { id: story.id } })).status, "FAILED");
  assert.equal((await call("POST", "/stories/nothere/fix-pictures", { lines: [{ order: 1, show: "aaa", search: ["salt"] }] })).status, 404);

  const answers = await Promise.all([fix([{ order: 2, show: "a salt mine", search: ["salt mine", "salt cave"] }]), fix([{ order: 2, show: "a salt mine", search: ["salt mine", "salt cave"] }])]);
  assert.deepEqual(answers.map((a) => a.status).sort(), [200, 409], "pressed twice: one video");
  assert.equal(answers.find((a) => a.status === 200)!.body.github.started, false);
  const now = await prisma.story.findUniqueOrThrow({ where: { id: story.id }, include: { variants: { include: { scenes: { orderBy: { order: "asc" } } } } } });
  const plan = now.visualPlan as { mustShow: string; visualQuery: string; altQuery: string; fixedAt?: string }[];
  assert.deepEqual(plan.map((p) => p.mustShow), ["one picture", "a salt mine", "three picture"]);
  assert.deepEqual([plan[1]!.visualQuery, plan[1]!.altQuery, Boolean(plan[1]!.fixedAt), plan[0]!.fixedAt], ["salt mine", "salt cave", true, undefined]);
  assert.deepEqual([now.status, now.run, now.variants[0]!.status], ["GENERATING", 1, "GENERATING"]);
  assert.deepEqual(now.variants[0]!.scenes.map((s) => s.text), ["line 1", "line 2", "line 3"]);
  const jobs = await prisma.pipelineJob.findMany({ where: { storyId: story.id } });
  assert.deepEqual(jobs.map((j) => [j.step, j.variantId, j.status]), [["render", variant.id, "QUEUED"]]);
  await clean();
});

test("an own photo is enough for its own line; without the voice nothing starts", { skip }, async () => {
  const { story, voice } = await makeHeld();
  await prisma.story.update({ where: { id: story.id }, data: { myPictures: [{ key: "mypictures/x/1.jpg", kind: "image", line: 2 }] } });
  const { deleteFile } = await import("@dualflow/storage");
  await deleteFile(voice);
  const gone = await call("POST", `/stories/${story.id}/fix-pictures`, { lines: [{ order: 2 }] });
  assert.equal(gone.status, 409);
  assert.match(gone.body.error, /voice/);
  await saveFile(voice, "voice");
  assert.equal((await call("POST", `/stories/${story.id}/fix-pictures`, { lines: [{ order: 2 }] })).status, 200);
  await clean();
});

test("Remove: the failed video goes, the topic stays under Used", { skip }, async () => {
  const { story } = await makeHeld();
  assert.equal((await call("DELETE", `/stories/${story.id}`, {})).status, 200);
  assert.equal(await mine(), undefined);
  const page = (await call("GET", "/scripts")).body;
  assert.ok(page.used.some((u: { code: string; storyId: string | null }) => u.code === "held-test" && u.storyId === null));
  assert.match(page.copyList, new RegExp(TITLE));
  await prisma.auditLog.deleteMany({ where: { target: { contains: story.id } } });
  await clean();
});
