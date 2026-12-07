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

/** Short stories made since `since` (deleted ones included). */
export async function shortStoriesMadeSince(workspaceId: string, since: Date): Promise<number> {
  const [alive, logged] = await Promise.all([
    prisma.story.count({
      where: { workspaceId, format: "SHORT", topic: { source: { not: "UPLOAD" } }, createdAt: { gte: since } },
    }),
    prisma.auditLog.count({ where: { workspaceId, action: STORY_MADE_ACTION, createdAt: { gte: since } } }),
  ]);
  return Math.max(alive, logged);
}

/** Call once right after a new short story is created, so the daily count remembers it. */
export async function recordStoryMade(workspaceId: string, storyId: string, actor = "worker"): Promise<void> {
  await prisma.auditLog.create({ data: { workspaceId, actor, action: STORY_MADE_ACTION, target: storyId } });
}
