/**
 * Tests for the Postgres job queue. They need a real database, so they run
 * only when DATABASE_URL is set (CI starts a Postgres for them).
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { prisma } from "@dualflow/db";
import { claimNext, done, enqueue, fail, fullVideosInQueue, unfinishedFullVideos, nextRunAfter, postpone, queueCounts } from "./index";

const skip = !process.env.DATABASE_URL && "DATABASE_URL not set";
const story = `test-story-${Date.now()}`;

before(async () => {
  if (!skip) await prisma.pipelineJob.deleteMany({ where: { status: { in: ["QUEUED", "RUNNING"] } } });
});
after(async () => {
  if (!skip) await prisma.pipelineJob.deleteMany({ where: { storyId: story } });
  await prisma.$disconnect();
});

test("adding the same job twice keeps one job", { skip }, async () => {
  await enqueue("research", { storyId: story, run: 1 });
  await enqueue("research", { storyId: story, run: 1 });
  assert.equal(await prisma.pipelineJob.count({ where: { storyId: story } }), 1);
});

test("two workers never get the same job", { skip }, async () => {
  const [a, b] = await Promise.all([claimNext(), claimNext()]);
  assert.ok(a || b);
  assert.ok(!(a && b), "only one worker may take the single job");
  const job = (a ?? b)!;
  assert.equal(job.status, "RUNNING");
  assert.equal(job.attempts, 1);
  await done(job);
});

test("a failed job is retried later, then given up after the last attempt", { skip }, async () => {
  await enqueue("voice", { storyId: story, variantId: `${story}-ne`, run: 1 });
  let job = (await claimNext())!;
  assert.equal(await fail(job, "network hiccup"), false); // attempt 1 of 3: retry
  assert.equal((await queueCounts()).later, 1); // waiting 10 seconds
  await prisma.pipelineJob.update({ where: { id: job.id }, data: { runAfter: new Date(), attempts: 2 } });
  job = (await claimNext())!;
  assert.equal(job.attempts, 3);
  assert.equal(await fail(job, "still broken"), true); // last attempt: give up
});

test("a permanent error is not retried; postpone keeps the attempt", { skip }, async () => {
  await enqueue("script", { storyId: story, variantId: `${story}-en`, run: 1 });
  let job = (await claimNext())!;
  await postpone(job, new Date(Date.now() + 60_000), "free limit used");
  const waiting = await prisma.pipelineJob.findUniqueOrThrow({ where: { id: job.id } });
  assert.equal(waiting.attempts, 0);
  assert.equal(waiting.status, "QUEUED");
  await prisma.pipelineJob.update({ where: { id: job.id }, data: { runAfter: new Date() } });
  job = (await claimNext())!;
  assert.equal(await fail(job, "bad key", { permanent: true }), true);
});

test("a normal run leaves a full video's steps alone, its own run takes them", { skip }, async () => {
  await prisma.pipelineJob.deleteMany({ where: { storyId: story } });
  const ws = await prisma.workspace.create({ data: { slug: `test-${story}`, name: "Test" } });
  try {
    const make = async (format: "LONG" | "SHORT") => {
      const topic = await prisma.topic.create({ data: { workspaceId: ws.id, title: `${format} topic`, source: "MANUAL" } });
      return prisma.story.create({ data: { workspaceId: ws.id, topicId: topic.id, format, status: "GENERATING" } });
    };
    const [long, short] = [await make("LONG"), await make("SHORT")];
    await enqueue("render", { storyId: long.id, variantId: `${long.id}-ne`, run: 1 }); // the full video is first in line
    assert.deepEqual(await fullVideosInQueue(), [long.id]);
    // Only the full video waits: a normal run sees an empty queue and stops, it does not wait for it.
    assert.equal(await claimNext({ skipFull: true }), null);
    assert.deepEqual(await queueCounts({ skipFull: true }), { readyNow: 0, later: 0, running: 0 });
    assert.equal(await nextRunAfter({ skipFull: true }), null);
    // Only this story left alone (switched off, stopped in the middle): the same.
    assert.equal(await claimNext({ skipStories: [long.id] }), null);
    assert.deepEqual(await queueCounts({ skipStories: [long.id] }), { readyNow: 0, later: 0, running: 0 });
    const variant = await prisma.variant.create({ data: { storyId: long.id, language: "ne", status: "GENERATING" } });
    assert.deepEqual(await unfinishedFullVideos(ws.id), [long.id]);
    await prisma.variant.update({ where: { id: variant.id }, data: { outputKey: "x/video.mp4" } }); // a remake of a finished one
    assert.deepEqual(await unfinishedFullVideos(ws.id), []);
    // A short behind it is made at once.
    await enqueue("render", { storyId: short.id, variantId: `${short.id}-ne`, run: 1 });
    const first = (await claimNext({ skipFull: true }))!;
    assert.equal(first.storyId, short.id);
    await done(first);
    assert.equal((await claimNext())!.storyId, long.id); // the full video's own run
    await prisma.pipelineJob.deleteMany({ where: { storyId: { in: [long.id, short.id] } } });
  } finally {
    await prisma.workspace.delete({ where: { id: ws.id } });
  }
});
