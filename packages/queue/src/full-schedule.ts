/**
 * AUTOMATIC FULL VIDEO: at most 2 a month (owner's plan, 2026-12-31; before: one every week).
 * The timers still ask every Thursday night / Friday. The answer is yes when this month (Nepal time) has fewer than
 * FULL_PER_MONTH full videos and the newest one is about two weeks old. Full videos you start yourself count too,
 * so your own topics go first and the AI only fills a free place. Failed ones do not count.
 */
import { prisma } from "@dualflow/db";

export const FULL_PER_MONTH = 2;
/** A little under 14 days: a run that starts late must not push the next one a week further. */
export const FULL_GAP_DAYS = 13;
const DAY = 24 * 60 * 60_000;

const monthOf = (date: Date, timeZone: string) => new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit" }).format(date);

/** Null = a full video may start; otherwise why not. `made` = when the full videos were made that did not fail. */
export function fullVideoWaits(made: Date[], now: Date, timeZone = "Asia/Kathmandu"): string | null {
  if (made.some((d) => now.getTime() - d.getTime() < FULL_GAP_DAYS * DAY)) return "the last full video is less than two weeks old";
  if (made.filter((d) => monthOf(d, timeZone) === monthOf(now, timeZone)).length >= FULL_PER_MONTH) return `this month already has ${FULL_PER_MONTH} full videos`;
  return null;
}

export async function fullVideoWaitsNow(workspaceId: string, now = new Date()): Promise<string | null> {
  const made = await prisma.story.findMany({
    where: { workspaceId, format: "LONG", createdAt: { gte: new Date(now.getTime() - 32 * DAY) }, status: { not: "FAILED" }, topic: { source: { not: "UPLOAD" } } },
    select: { createdAt: true },
  });
  return fullVideoWaits(made.map((s) => s.createdAt), now, process.env.AUTO_TIMEZONE || "Asia/Kathmandu");
}
