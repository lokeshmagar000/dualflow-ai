/**
 * DualFlow worker: takes jobs from the queue (a Postgres table) and runs the matching step.
 *
 * Two ways to run it (WORKER_MODE):
 *   "forever" (default) keeps running and checks for new jobs every few seconds.
 *             Use this on your own computer with `pnpm dev`.
 *   "once"    does every job that is ready, then stops. GitHub Actions uses this
 *             on the free plan: no server has to run all day.
 *
 * WORKER_CONCURRENCY = how many steps run at the same time (default 2:
 * the Nepali and English versions side by side).
 * WORKER_MAX_MINUTES = in "once" mode, stop taking new jobs after this long
 * (default 45), so a GitHub Actions run never hits its time limit.
 */
import { prisma, type PipelineJob } from "@dualflow/db";
import { AIQuotaError, aiProvider, claudeCheckPictures, claudeKeySet, isBusyError, isPermanentError } from "@dualflow/ai";
import { setPictureChecker } from "@dualflow/video";
import { applyDashboardAiChoice } from "./ai-choice";
import { VoiceConfigError } from "@dualflow/voice";
import { claimNext, done, fail, fullVideosOn, isResting, nextRunAfter, postpone, queueCounts, rest, RESTING_MARK, unfinishedFullVideos, type QueueScope } from "@dualflow/queue";
import type { JobName } from "@dualflow/shared";
import { steps } from "./steps";
import { HeldError, StopError } from "./errors";
import { holdVideo } from "./held";
import { localTime, planRest, resumeSettings } from "./resume";

const once = (process.env.WORKER_MODE ?? "forever").toLowerCase() === "once";
const concurrency = Number(process.env.WORKER_CONCURRENCY ?? 2);
const deadline = Date.now() + Number(process.env.WORKER_MAX_MINUTES ?? 45) * 60_000;
/**
 * FULL_VIDEO_STEPS=off (a normal GitHub run): the steps of a full video are left for its own run, which has 300 minutes
 * and makes one language at a time. On 25 Dec 2026 a normal run (95 minutes, two at a time) took them, was stopped twice
 * in the middle, and the waiting full video also kept the night's two shorts from being made.
 */
const scope: QueueScope = { skipFull: /^(off|false|0|no)$/i.test(process.env.FULL_VIDEO_STEPS ?? "") };
/**
 * While full videos are switched off, a run on GitHub does not continue a full video that was stopped in the middle:
 * only "resume" does (FULL_VIDEO_COMMAND = what was asked for). Making a finished one again always works.
 */
async function leaveStopped(): Promise<string[]> {
  const command = (process.env.FULL_VIDEO_COMMAND ?? "").trim().toLowerCase();
  if (!once || scope.skipFull || command === "resume") return [];
  const ws = await prisma.workspace.findUnique({ where: { slug: "default" }, select: { id: true } });
  if (!ws || (await fullVideosOn(ws.id))) return [];
  return (await unfinishedFullVideos(ws.id)).filter((id) => command !== `remake ${id}`.toLowerCase());
}
/** In "once" mode, wait for a retry only if it is due within this time. */
const WAIT_FOR_RETRY_MS = 3 * 60_000;
const POLL_MS = 2_000;
/** While waiting for a resting job (resume.ts), look this often. */
const REST_POLL_MS = 30_000;

let stopping = false;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Run one job and record what happened. */
async function runJob(job: PipelineJob) {
  const step = steps[job.step as JobName];
  const label = `[${job.step}] story=${job.storyId} variant=${job.variantId ?? "-"} attempt=${job.attempts}`;
  console.log(label);
  try {
    if (!step) throw new StopError(`Unknown step: ${job.step}`);
    await step({ storyId: job.storyId, variantId: job.variantId ?? undefined, run: job.run });
    await done(job);
    // It had rested because the AI was busy: take the "waiting" note off the story.
    if (isResting(job.lastError)) {
      await prisma.story.updateMany({ where: { id: job.storyId, lastError: { startsWith: RESTING_MARK } }, data: { lastError: null } });
    }
  } catch (err) {
    const message = (err as Error).message ?? String(err);
    // A free daily limit is used up: wait for it to reset, this is not a failure.
    if (err instanceof AIQuotaError) {
      console.log(`${label} waiting until ${err.retryAt.toISOString()}: ${message}`);
      await postpone(job, err.retryAt, message);
      return;
    }
    // Errors that retrying cannot fix (bad key, bad request, kill switch): stop now.
    const permanent = isPermanentError(err) || err instanceof VoiceConfigError || err instanceof StopError;
    // The AI service was busy for all quick tries: rest, then continue from this same step (resume.ts).
    const story = await prisma.story.findUnique({ where: { id: job.storyId }, select: { createdAt: true } });
    const plan = planRest({
      busy: isBusyError(err),
      permanent,
      final: permanent || job.attempts >= job.maxAttempts, // same rule as fail() in @dualflow/queue
      storyCreatedAt: story?.createdAt ?? new Date(),
      ...resumeSettings(),
    });
    if (plan.rest) {
      const note = `${RESTING_MARK} the AI was busy (${message.slice(0, 120)}). Continuing from the ${job.step} step at ${localTime(plan.until)}.`;
      console.log(`::warning title=Resting, not failed::${label}: ${note}`);
      await rest(job, plan.until, message);
      await prisma.story.update({ where: { id: job.storyId }, data: { lastError: note.slice(0, 500) } });
      return;
    }
    console.error(`${label} failed${permanent ? " (will not retry)" : ""}: ${message}`);
    const final = await fail(job, message, { permanent });
    // VIDEO CHECK: only this language is held back; the other one can still be ready.
    if (final && err instanceof HeldError && job.variantId) {
      await holdVideo(job.storyId, job.variantId, message);
      return;
    }
    // After the last try, mark the story FAILED and save the reason for the dashboard.
    if (final) {
      const reason = `${job.step}: ${message}`.slice(0, 500);
      if (job.variantId) {
        await prisma.variant.update({ where: { id: job.variantId }, data: { status: "FAILED", lastError: reason } });
      }
      await prisma.story.update({ where: { id: job.storyId }, data: { status: "FAILED", lastError: reason } });
    }
  }
}

/**
 * What a "once" run does when no job is ready: stop, or wait (and how long until it looks again).
 */
async function nothingReady(): Promise<{ stop: true } | { stop: false; waitMs: number }> {
  const { readyNow, running } = await queueCounts(scope);
  if (readyNow > 0 || running > 0) return { stop: false, waitMs: POLL_MS };
  const next = await nextRunAfter(scope);
  if (!next) return { stop: true }; // nothing waiting
  const inMs = next.getTime() - Date.now();
  if (inMs <= WAIT_FOR_RETRY_MS) return { stop: false, waitMs: POLL_MS }; // a quick retry is coming
  // A job resting after a busy AI (resume.ts) that is due before this run's time is up:
  // wait for it here, so the video continues without another run having to start.
  // (Public repo: GitHub Actions minutes are free.) Look only every 30 s, to keep the free database quiet.
  if (next.getTime() <= deadline) return { stop: false, waitMs: Math.min(REST_POLL_MS, inMs) };
  // The next job is far away (like tomorrow's quota): stop. The backup timer or a later run finishes it.
  return { stop: true };
}

/** One "lane" takes jobs one after another. We run `concurrency` lanes side by side. */
async function lane() {
  while (!stopping) {
    if (once && Date.now() > deadline) return; // leave the rest for the next run
    const job = await claimNext(scope);
    if (job) {
      await runJob(job);
      continue;
    }
    if (!once) {
      await sleep(POLL_MS);
      continue;
    }
    const next = await nothingReady();
    if (next.stop) return;
    await sleep(next.waitMs);
  }
}

async function main() {
  await applyDashboardAiChoice(); // Claude or Gemini, chosen on the dashboard's Settings page
  // Picture check: free Gemini first (it found good pictures before); Claude only when Gemini does not answer.
  // (In the first Claude run, Claude Haiku said "no" to every picture, so every scene got a plain background.)
  if (aiProvider() !== "mock" && claudeKeySet()) setPictureChecker(claudeCheckPictures, false);
  scope.skipStories = await leaveStopped();
  if (scope.skipStories.length) console.log(`Full videos are switched off: ${scope.skipStories.length} stopped full video(s) wait.`);
  console.log(`Worker started (mode: ${once ? "once" : "forever"}, ${concurrency} at a time${scope.skipFull ? ", full videos wait for their own run" : ""})`);
  await Promise.all(Array.from({ length: concurrency }, () => lane()));
  const left = await queueCounts();
  console.log(`Worker finished. Waiting jobs: ${left.readyNow + left.later}`);
  await prisma.$disconnect();
}

// Finish the current job before stopping (for safe deploys).
function shutdown() {
  stopping = true;
}
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);

main().catch(async (err) => {
  console.error(err);
  await prisma.$disconnect();
  process.exit(1);
});
