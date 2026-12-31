/**
 * BACKUP TIMER for the night videos.
 *
 * GitHub's own timer (the "schedule" in .github/workflows/pipeline.yml) is not reliable on
 * free accounts: on 2026-11-23 the 2 AM run started 4.5 hours late, and on 2026-11-24 the
 * night runs did not start at all. So the dashboard checks too:
 *
 *   After 1:30 AM Nepal time, if today has no automatic story yet (and after 2:00 AM, fewer
 *   than 2), and no Pipeline run is waiting or running, it starts one itself
 *   ("Run workflow" with auto_slot), the same as GitHub's timer would have.
 *
 * NIGHT ONLY (owner's rule 2026-12-07: never more than 2 videos a day): after 6:00 AM Nepal it
 * does nothing until the next night. Before, it also ran in the daytime, and after you deleted a
 * posted video it "refilled" the day with a 3rd or 4th video.
 *
 * RESUME (2026-12-15, day AND night): when a video RESTED because the AI was busy
 * (apps/worker/src/resume.ts) and its rest is over, but no run is going, it starts a
 * "resume only" run. That run adds NO new story: it only continues the waiting one from the
 * step where it stopped, so it never breaks the 2-a-day rule.
 *
 * WEEKLY FULL VIDEO backup: on Friday night (Nepal), once both short videos are there, if GitHub's
 * Thursday-night timer did not make the week's full video, it starts that run too (full_video=auto).
 *
 * STOPPED FULL VIDEO: a full video whose run was stopped, or that waited for a free limit, gets its own long run again
 * (full_video=resume), between 2 AM and 8 PM Nepal, once both shorts of the day are there.
 *
 * Who calls it: /healthz (your keep-awake checker every few minutes, and Vercel's daily timer,
 * apps/web/vercel.json) and opening any dashboard page. It is cheap when there is nothing to do,
 * and it never adds extra videos: the run itself still checks the daily limit and the Auto switch.
 */
import { prisma, shortStoriesMadeSince } from "@dualflow/db";
import { fullVideosOn, fullVideoWaitsNow, fullVideosInQueue, RESTING_MARK, scriptStoreOn, waitingScripts } from "@dualflow/queue";
import { githubRunConfigured, latestPipelineRuns, triggerPipelineRun } from "./github";

/**
 * Minutes after Nepal midnight when each video of the day is due: 1:30 AM and 2:00 AM
 * (about 25 minutes after GitHub's 1:05 / 1:35 AM times), so both are ready by 3 AM.
 */
export const SLOT_DUE_MINUTES = [1 * 60 + 30, 2 * 60];
/** After this many minutes past Nepal midnight (6:00 AM) the backup timer rests until the next night. */
export const NIGHT_END_MINUTES = 6 * 60;
/** The weekly full video is made on the night before FRIDAY (Nepal); 5 = Friday in getDay() terms. */
export const WEEKLY_FULL_DAY = 5;
export const WEEKLY_FULL_ACTION = "auto.weekly_full_start";
export const RESUME_ACTION = "auto.resume_start";
export const FULL_RESUME_ACTION = "auto.full_resume_start";
/** A stopped full video is started again at most this often. */
const FULL_RESUME_COOLDOWN_HOURS = 6;
/** ...and not after 8 PM Nepal: its run can take 5 hours, and the night's shorts start at 1:05 AM. */
const FULL_RESUME_UNTIL_MINUTES = 20 * 60;
/**
 * Do not start another backup run within this many minutes of the last one. A run takes about
 * 15-20 minutes, and while it is waiting or running we never start another anyway.
 */
const COOLDOWN_MINUTES = 20;

/** Midnight of today in the given time zone, as a UTC Date (same as apps/worker/src/auto-ideas.ts). */
export function startOfLocalDay(timeZone: string, now = new Date()): Date {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit",
  }).formatToParts(now);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const localAsUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
  const offsetMs = localAsUtc - Math.floor(now.getTime() / 1000) * 1000;
  return new Date(Date.UTC(get("year"), get("month") - 1, get("day")) - offsetMs);
}

/** Minutes since midnight in the given time zone. */
export function minutesIntoLocalDay(timeZone: string, now = new Date()): number {
  return (now.getTime() - startOfLocalDay(timeZone, now).getTime()) / 60_000;
}

/** Day of the week in the given time zone: 0 = Sunday ... 5 = Friday, 6 = Saturday. */
export function localWeekday(timeZone: string, now = new Date()): number {
  const name = new Intl.DateTimeFormat("en-US", { timeZone, weekday: "short" }).format(now);
  return ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(name);
}

/** How many videos should exist by now today (0, 1 or 2), limited by AUTO_STORIES_PER_DAY. */
export function videosDueNow(timeZone: string, perDay: number, now = new Date()): number {
  const minutes = minutesIntoLocalDay(timeZone, now);
  return Math.min(perDay, SLOT_DUE_MINUTES.filter((m) => minutes >= m).length);
}

/** True while the backup timer may start runs: from midnight until 6:00 AM in Nepal. */
export function inNightWindow(timeZone: string, now = new Date()): boolean {
  return minutesIntoLocalDay(timeZone, now) < NIGHT_END_MINUTES;
}

/** Friday night in Nepal, after both short videos were due (2:00-6:00 AM): time for the weekly full video backup. */
export function weeklyFullWindow(timeZone: string, now = new Date()): boolean {
  const m = minutesIntoLocalDay(timeZone, now);
  return localWeekday(timeZone, now) === WEEKLY_FULL_DAY && m >= SLOT_DUE_MINUTES[1]! && m < NIGHT_END_MINUTES;
}

export type TickResult = { started: boolean; reason: string };

let lastCheck = 0;

/** Checks if a night video is missing (or a rested video can continue) and starts a run for it. Safe to call often. */
export async function backupTick(now = new Date()): Promise<TickResult> {
  // At most one real check every 4 minutes per server.
  if (now.getTime() - lastCheck < 4 * 60_000) return { started: false, reason: "checked a moment ago" };
  lastCheck = now.getTime();

  if (!githubRunConfigured()) return { started: false, reason: "GITHUB_REPO / GITHUB_DISPATCH_TOKEN not set" };
  // A missing night video first: its run also continues any rested video.
  const night = await nightTick(now);
  if (night.started) return night;
  const resume = await resumeTick(now);
  if (resume.started) return resume;
  const full = await fullResumeTick(now);
  return full.started ? full : { started: false, reason: `${night.reason}; ${resume.reason}; ${full.reason}` };
}

/** May a stopped full video start now? From 2:00 AM (the shorts go first) until 8 PM Nepal. */
export function fullResumeWindow(timeZone: string, now = new Date()): boolean {
  const m = minutesIntoLocalDay(timeZone, now);
  return m >= SLOT_DUE_MINUTES[1]! && m < FULL_RESUME_UNTIL_MINUTES;
}

/**
 * A full video has steps that are ready (its run was stopped, or it waited for a free limit): normal runs leave them
 * alone, so start its own 300-minute run (full_video=resume). It adds no new story.
 */
async function fullResumeTick(now: Date): Promise<TickResult> {
  if (!fullResumeWindow(process.env.AUTO_TIMEZONE || "Asia/Kathmandu", now)) return { started: false, reason: "not the hours for a full video" };
  const ids = await fullVideosInQueue();
  if (!ids.length) return { started: false, reason: "no full video waiting" };
  const ready = await prisma.pipelineJob.findFirst({
    where: { storyId: { in: ids }, OR: [{ status: "QUEUED", runAfter: { lte: now } }, { status: "RUNNING", lockedUntil: { lt: now } }] },
    select: { storyId: true, step: true },
  });
  if (!ready) return { started: false, reason: "the full video is not ready to continue" };
  const story = await prisma.story.findUnique({ where: { id: ready.storyId }, select: { workspaceId: true } });
  if (!story) return { started: false, reason: "full video has no story" };
  if (await prisma.budget.findFirst({ where: { workspaceId: story.workspaceId, paused: true } })) return { started: false, reason: "kill switch on" };
  if (!(await fullVideosOn(story.workspaceId))) return { started: false, reason: "full videos are switched off" };
  const recent = await prisma.auditLog.findFirst({
    where: { workspaceId: story.workspaceId, action: FULL_RESUME_ACTION, createdAt: { gte: new Date(now.getTime() - FULL_RESUME_COOLDOWN_HOURS * 3_600_000) } },
  });
  if (recent) return { started: false, reason: `the full video was started again less than ${FULL_RESUME_COOLDOWN_HOURS} hours ago` };
  const runs = await latestPipelineRuns();
  if (runs.some((r) => r.status !== "completed")) return { started: false, reason: "a Pipeline run is already waiting or running" };
  const result = await triggerPipelineRun(undefined, { full_video: "resume" });
  if (result.started) {
    await prisma.auditLog.create({ data: { workspaceId: story.workspaceId, actor: "backup-timer", action: FULL_RESUME_ACTION, target: `${ready.step} of story ${ready.storyId}` } });
  }
  return { started: result.started, reason: result.started ? `started a run to finish the full video (${ready.step} step)` : result.message };
}

/**
 * A video rested because the AI was busy, and its rest is over, but no run is going to pick it up:
 * start a "resume only" run (no new story). Works day and night.
 */
async function resumeTick(now: Date): Promise<TickResult> {
  const ready = await prisma.pipelineJob.findFirst({
    where: { storyId: { notIn: await fullVideosInQueue() }, status: "QUEUED", runAfter: { lte: now }, lastError: { startsWith: RESTING_MARK } },
    select: { storyId: true, step: true },
  });
  if (!ready) return { started: false, reason: "no rested video waiting" };
  const story = await prisma.story.findUnique({ where: { id: ready.storyId }, select: { workspaceId: true } });
  if (!story) return { started: false, reason: "rested video has no story" };
  if (await prisma.budget.findFirst({ where: { workspaceId: story.workspaceId, paused: true } })) return { started: false, reason: "kill switch on" };

  const recent = await prisma.auditLog.findFirst({
    where: { workspaceId: story.workspaceId, action: RESUME_ACTION, createdAt: { gte: new Date(now.getTime() - COOLDOWN_MINUTES * 60_000) } },
  });
  if (recent) return { started: false, reason: "a resume run was started a moment ago" };
  const runs = await latestPipelineRuns();
  if (runs.some((r) => r.status !== "completed")) return { started: false, reason: "a Pipeline run is already waiting or running" };

  const result = await triggerPipelineRun(undefined, { resume_only: "true" });
  if (result.started) {
    await prisma.auditLog.create({ data: { workspaceId: story.workspaceId, actor: "backup-timer", action: RESUME_ACTION, target: `${ready.step} of story ${ready.storyId}` } });
  }
  return { started: result.started, reason: result.started ? `started a run to continue a rested video (${ready.step} step)` : result.message };
}

/** The night part: a night video is missing, so start a run that makes it. */
async function nightTick(now: Date): Promise<TickResult> {
  const perDay = Number(process.env.AUTO_STORIES_PER_DAY ?? 2);
  const timeZone = process.env.AUTO_TIMEZONE || "Asia/Kathmandu";
  if (!inNightWindow(timeZone, now)) return { started: false, reason: "daytime: the backup timer only works at night (until 6:00 AM Nepal)" };
  const due = videosDueNow(timeZone, perDay, now);
  if (due <= 0) return { started: false, reason: "no video due yet today" };

  const ws = await prisma.workspace.findUnique({ where: { slug: "default" } });
  if (!ws) return { started: false, reason: "no workspace yet" };
  const rule = await prisma.automationRule.findFirst({ where: { workspaceId: ws.id, channelId: null } });
  if (rule && !rule.enabled) return { started: false, reason: "Auto mode is off" };
  if (await prisma.budget.findFirst({ where: { workspaceId: ws.id, paused: true } })) return { started: false, reason: "kill switch on" };

  // Deleted stories still count, so Delete never makes room for an extra video.
  // A FAILED story gives its place back (at most 2 a day, packages/db/src/daily-count.ts).
  const today = await shortStoriesMadeSince(ws.id, startOfLocalDay(timeZone, now));
  if (today >= due) {
    if (weeklyFullWindow(timeZone, now)) return weeklyFullTick(ws.id, now);
    return { started: false, reason: `today has ${today} of ${due} due` };
  }

  // SCRIPT STORE on and empty: a run would make nothing, so do not start one again and again.
  if ((await scriptStoreOn(ws.id)) && !(await waitingScripts(ws.id))) {
    if (weeklyFullWindow(timeZone, now)) return weeklyFullTick(ws.id, now); // full videos have their own scripts
    return { started: false, reason: "the script list is empty" };
  }

  const recent = await prisma.auditLog.findFirst({
    where: { workspaceId: ws.id, action: "auto.backup_start", createdAt: { gte: new Date(now.getTime() - COOLDOWN_MINUTES * 60_000) } },
  });
  if (recent) return { started: false, reason: "a backup run was started less than an hour ago" };

  // A Pipeline run that is waiting or running (maybe GitHub's late timer) will make it: do not start another.
  const runs = await latestPipelineRuns();
  if (runs.some((r) => r.status !== "completed")) return { started: false, reason: "a Pipeline run is already waiting or running" };

  const result = await triggerPipelineRun(undefined, { auto_slot: String(due) });
  if (result.started) {
    await prisma.auditLog.create({ data: { workspaceId: ws.id, actor: "backup-timer", action: "auto.backup_start", target: `video ${today + 1} of ${due} due` } });
  }
  return { started: result.started, reason: result.started ? `started a run for video ${today + 1}` : result.message };
}

/**
 * Friday night backup for the WEEKLY FULL VIDEO (GitHub's Thursday-night timer is sometimes
 * late or skipped). Starts "full_video=auto" at most twice a month (packages/queue/src/full-schedule.ts).
 * WEEKLY_FULL_VIDEO=off (dashboard setting) turns it off.
 */
async function weeklyFullTick(workspaceId: string, now: Date): Promise<TickResult> {
  if ((process.env.WEEKLY_FULL_VIDEO ?? "on").toLowerCase() === "off") return { started: false, reason: "weekly full video is off" };
  if (!(await fullVideosOn(workspaceId))) return { started: false, reason: "full videos are switched off" };
  const since = new Date(now.getTime() - 3 * 24 * 60 * 60_000);
  // A full video that FAILED (18 Dec 2026: research stopped) does not count, so this backup can try again.
  // The backup itself starts at most once a week, and the worker allows at most 2 tries a week.
  const [waits, startedFull, tries] = await Promise.all([
    fullVideoWaitsNow(workspaceId, now), // at most 2 a month, two weeks apart
    prisma.auditLog.count({ where: { workspaceId, action: WEEKLY_FULL_ACTION, createdAt: { gte: since } } }),
    prisma.auditLog.count({ where: { workspaceId, action: "full.weekly_made", createdAt: { gte: since } } }),
  ]);
  if (waits) return { started: false, reason: `no full video now: ${waits}` };
  if (startedFull > 0 || tries >= 2) return { started: false, reason: "this week's full video is already made or started" };
  const runs = await latestPipelineRuns();
  if (runs.some((r) => r.status !== "completed")) return { started: false, reason: "a Pipeline run is already waiting or running" };
  const result = await triggerPipelineRun(undefined, { full_video: "auto" });
  if (result.started) {
    await prisma.auditLog.create({ data: { workspaceId, actor: "backup-timer", action: WEEKLY_FULL_ACTION, target: "weekly full video" } });
  }
  return { started: result.started, reason: result.started ? "started this week's full video" : result.message };
}
