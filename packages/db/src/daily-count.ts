/**
 * DAILY LIMIT COUNTER: how many short stories were made today.
 *
 * Why not just count the stories in the database? Because the Delete button on the Ready page
 * removes a story. Before 2026-12-07 a delete made the count go DOWN (2 -> 1), so the backup
 * timer thought a video was missing and made a new one: 3-4 stories a day instead of 2.
 *
 * Now every new short story also writes a "story.made" line in the AuditLog, and Delete never
 * removes those lines. The count is the bigger of the two numbers, so:
 *   - deleting a story no longer frees a place for a new one,
 *   - stories made before this change (no log line yet) still count.
 * Full videos (format LONG) and your own bulk uploads are not counted: they are separate.
 */
import { prisma } from "./client";

export const STORY_MADE_ACTION = "story.made";

/**
 * FAILED stories do not keep their place (owner's ask, 2026-12-15): when a story really fails,
 * the backup timer may make a new one in its place. To stop a broken key or setting from
 * making-and-failing stories all night (and using up the free Gemini requests), at most
 * FAILED_REPLACED_PER_DAY failed stories a day are given back (default 2; 0 = failed stories
 * count like before). A busy AI no longer fails a story at all: it rests and continues
 * (apps/worker/src/resume.ts), so this is only for real failures.
 */
export function failedReplacedPerDay(env: NodeJS.ProcessEnv = process.env): number {
  const n = Number(env.FAILED_REPLACED_PER_DAY?.trim() || 2); // unset GitHub variable = "" = default
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : 2;
}

/**
 * The day's count from the two numbers we have:
 *   alive  = stories still in the database that did NOT fail,
 *   logged = "story.made" lines (deleted and failed stories included),
 *   failed = stories that failed (still in the database).
 */
export function countMadeToday(opts: { alive: number; logged: number; failed: number; replaceable: number }): number {
  const givenBack = Math.min(opts.failed, opts.replaceable);
  return Math.max(opts.alive, opts.logged - givenBack, 0);
}

/** Short stories made since `since` (deleted ones included; failed ones only up to the daily give-back). */
export async function shortStoriesMadeSince(workspaceId: string, since: Date): Promise<number> {
  const made = { workspaceId, format: "SHORT" as const, topic: { source: { not: "UPLOAD" as const } }, createdAt: { gte: since } };
  const [alive, failed, logged] = await Promise.all([
    prisma.story.count({ where: { ...made, status: { not: "FAILED" } } }),
    prisma.story.count({ where: { ...made, status: "FAILED" } }),
    prisma.auditLog.count({ where: { workspaceId, action: STORY_MADE_ACTION, createdAt: { gte: since } } }),
  ]);
  return countMadeToday({ alive, logged, failed, replaceable: failedReplacedPerDay() });
}

/** Call once right after a new short story is created, so the daily count remembers it. */
export async function recordStoryMade(workspaceId: string, storyId: string, actor = "worker"): Promise<void> {
  await prisma.auditLog.create({ data: { workspaceId, actor, action: STORY_MADE_ACTION, target: storyId } });
}
