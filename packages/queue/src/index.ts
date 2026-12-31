/**
 * The job queue, stored in Postgres (free plan: no Redis needed).
 *
 * How it works:
 *  - enqueue() adds a row to the PipelineJob table with status QUEUED.
 *  - claimNext() takes the oldest waiting job and marks it RUNNING.
 *    "FOR UPDATE SKIP LOCKED" means two workers never take the same job.
 *  - When the step finishes we call done(); when it breaks we call fail(),
 *    which either schedules a retry (waiting longer each time) or gives up.
 *
 * The same queue works for a worker that runs all day on your computer
 * and for a GitHub Actions run that empties the queue and then stops.
 */
import { prisma, Prisma, type PipelineJob } from "@dualflow/db";
import type { JobName, PipelineJobData } from "@dualflow/shared";

export type { PipelineJob };

/** If a worker crashes mid-step, the job is given out again after this long. */
// A full 4-5 minute video renders for an hour or more: its runs set QUEUE_LOCK_MINUTES higher,
// so a job that is still working is never taken for a crashed one and started twice.
const LOCK_MS = Number(process.env.QUEUE_LOCK_MINUTES ?? 20) * 60 * 1000;
/** Retry waits: 10 s, 20 s, 40 s ... */
const RETRY_BASE_MS = 10_000;

/** `skipFull` = leave the steps of FULL VIDEOS (story format LONG) alone. */
export interface QueueScope {
  skipFull?: boolean;
  /** Leave the steps of these stories alone. */
  skipStories?: string[];
}

/** Story ids of full videos that still have steps in the queue (almost always 0 or 1). */
export async function fullVideosInQueue(): Promise<string[]> {
  const jobs = await prisma.pipelineJob.findMany({
    where: { status: { in: ["QUEUED", "RUNNING"] } },
    distinct: ["storyId"],
    select: { storyId: true },
  });
  if (!jobs.length) return [];
  const full = await prisma.story.findMany({ where: { id: { in: jobs.map((j) => j.storyId) }, format: "LONG" }, select: { id: true } });
  return full.map((s) => s.id);
}

/** Full videos that were stopped before their first video was ready. They wait while full videos are switched off. */
export async function unfinishedFullVideos(workspaceId: string): Promise<string[]> {
  const stories = await prisma.story.findMany({
    where: { workspaceId, format: "LONG", variants: { some: { status: "GENERATING", outputKey: null } } },
    select: { id: true },
  });
  return stories.map((s) => s.id);
}

/** The filter for one scope: nothing, or "not a step of these full videos". */
async function scopeFilter(scope: QueueScope): Promise<{ storyId?: { notIn: string[] } }> {
  const ids = [...(scope.skipStories ?? []), ...(scope.skipFull ? await fullVideosInQueue() : [])];
  return ids.length ? { storyId: { notIn: ids } } : {};
}

/** A unique key per step, variant and run, so the same job is never added twice. */
export function jobKey(step: JobName, data: PipelineJobData): string {
  return `${step}-${data.variantId ?? data.storyId}-${data.run ?? 1}`;
}

/** Add a job. Adding the same key again does nothing (safe on retries). */
export async function enqueue(step: JobName, data: PipelineJobData, opts: { runAfter?: Date } = {}) {
  const key = jobKey(step, data);
  try {
    await addJob(key, step, data, opts);
  } catch (err) {
    // Two steps finishing at the same moment can both add the same job (e.g. "publish" when the
    // Nepali and English videos are ready together). The job is there: that is all we wanted.
    // (2026-11-26: this error made the English video render a second time.)
    if ((err as { code?: string }).code === "P2002") return;
    throw err;
  }
}

async function addJob(key: string, step: JobName, data: PipelineJobData, opts: { runAfter?: Date }) {
  await prisma.pipelineJob.upsert({
    where: { key },
    update: {}, // already queued: leave it alone
    create: {
      key,
      step,
      storyId: data.storyId,
      variantId: data.variantId ?? null,
      run: data.run ?? 1,
      runAfter: opts.runAfter ?? new Date(),
    },
  });
}

/** Take the next job that is ready, or null when nothing is ready. */
export async function claimNext(scope: QueueScope = {}): Promise<PipelineJob | null> {
  // 1) Jobs stuck in RUNNING after a crash become QUEUED again.
  await prisma.pipelineJob.updateMany({
    where: { status: "RUNNING", lockedUntil: { lt: new Date() } },
    data: { status: "QUEUED", lockedUntil: null },
  });
  const notFull = scope.skipFull
    ? Prisma.sql`AND NOT EXISTS (SELECT 1 FROM "Story" s WHERE s."id" = "PipelineJob"."storyId" AND s."format" = 'LONG')`
    : Prisma.empty;
  const notThese = scope.skipStories?.length ? Prisma.sql`AND "storyId" NOT IN (${Prisma.join(scope.skipStories)})` : Prisma.empty;
  // 2) Take one ready job in a single SQL statement, so it is safe with many workers.
  const rows = await prisma.$queryRaw<PipelineJob[]>`
    UPDATE "PipelineJob"
       SET "status" = 'RUNNING',
           "attempts" = "attempts" + 1,
           "lockedUntil" = ${new Date(Date.now() + LOCK_MS)},
           "updatedAt" = now()
     WHERE "id" = (
       SELECT "id" FROM "PipelineJob"
        WHERE "status" = 'QUEUED' AND "runAfter" <= now() ${notFull} ${notThese}
        ORDER BY "runAfter" ASC, "createdAt" ASC
        LIMIT 1
        FOR UPDATE SKIP LOCKED
     )
    RETURNING *`;
  return rows[0] ?? null;
}

export async function done(job: PipelineJob) {
  await prisma.pipelineJob.update({
    where: { id: job.id },
    data: { status: "DONE", lockedUntil: null, lastError: null },
  });
}

/**
 * The step failed. Returns true when this was the final attempt
 * (or the error can never be fixed by retrying), so the caller can mark
 * the story as FAILED and show the reason in the dashboard.
 */
export async function fail(job: PipelineJob, error: string, opts: { permanent?: boolean } = {}): Promise<boolean> {
  const final = opts.permanent || job.attempts >= job.maxAttempts;
  await prisma.pipelineJob.update({
    where: { id: job.id },
    data: final
      ? { status: "FAILED", lockedUntil: null, lastError: error.slice(0, 1000) }
      : {
          status: "QUEUED",
          lockedUntil: null,
          lastError: error.slice(0, 1000),
          runAfter: new Date(Date.now() + RETRY_BASE_MS * 2 ** (job.attempts - 1)),
        },
  });
  return final;
}

/**
 * Put the job back to wait until a later time WITHOUT using up an attempt.
 * Used when a free daily quota (like Gemini's) is used up: we try again tomorrow.
 */
export async function postpone(job: PipelineJob, until: Date, reason: string) {
  await prisma.pipelineJob.update({
    where: { id: job.id },
    data: { status: "QUEUED", lockedUntil: null, attempts: { decrement: 1 }, runAfter: until, lastError: reason },
  });
}

/**
 * Start of `lastError` on a job that is RESTING: the AI service was busy, so the job waits
 * (usually 30 minutes) and then continues from this same step. auto-ideas.ts reads it so a
 * resting story does not block the night's other video.
 */
export const RESTING_MARK = "Resting:";

/** True when this job's last error says it is resting (see rest()). */
export function isResting(lastError: string | null | undefined): boolean {
  return Boolean(lastError?.startsWith(RESTING_MARK));
}

/**
 * The service was busy for all quick tries: put the job back until `until`, with fresh tries.
 * Every step already finished stays finished, so the story continues from this step.
 */
export async function rest(job: PipelineJob, until: Date, reason: string) {
  await prisma.pipelineJob.update({
    where: { id: job.id },
    data: {
      status: "QUEUED",
      lockedUntil: null,
      attempts: 0, // 3 new quick tries after the rest
      runAfter: until,
      lastError: `${RESTING_MARK} ${reason}`.slice(0, 1000),
    },
  });
}

/** How many jobs are ready to run now, waiting for later, and running. */
export async function queueCounts(scope: QueueScope = {}) {
  const now = new Date();
  const only = await scopeFilter(scope);
  const [readyNow, later, running] = await Promise.all([
    prisma.pipelineJob.count({ where: { ...only, status: "QUEUED", runAfter: { lte: now } } }),
    prisma.pipelineJob.count({ where: { ...only, status: "QUEUED", runAfter: { gt: now } } }),
    prisma.pipelineJob.count({ where: { ...only, status: "RUNNING" } }),
  ]);
  return { readyNow, later, running };
}

/** When the next waiting job becomes ready (null if none is waiting). */
export async function nextRunAfter(scope: QueueScope = {}): Promise<Date | null> {
  const next = await prisma.pipelineJob.findFirst({
    where: { ...(await scopeFilter(scope)), status: "QUEUED" },
    orderBy: { runAfter: "asc" },
    select: { runAfter: true },
  });
  return next?.runAfter ?? null;
}

// SCRIPT STORE: scripts the owner pasted, and the stories made from them.
export * from "./script-format";
export * from "./script-store";
export * from "./languages";
export * from "./full-schedule";
export * from "./full-switch";
