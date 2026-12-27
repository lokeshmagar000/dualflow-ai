/**
 * One language held back by the VIDEO CHECK must not hide the other one: the Ready page shows only stories that are READY,
 * and a failed step marks the whole story FAILED. So the story is decided from both videos:
 *   one good + one held -> READY (only the good video is there; the reason stands on the story),
 *   both held           -> FAILED (its place in the day's 2 stories is given back, see daily-count.ts),
 *   still being made, or failed for another reason -> nothing changes here.
 */
import { prisma } from "@dualflow/db";
import { HELD_MARK, JOB_NAMES } from "@dualflow/shared";
import { enqueue } from "@dualflow/queue";

type VideoState = { status: string; lastError: string | null };
const isHeld = (v: VideoState) => v.status === "FAILED" && Boolean(v.lastError?.startsWith(HELD_MARK));

export function storyOutcome(videos: VideoState[]): { status: "READY" | "FAILED"; lastError: string | null } | null {
  const held = videos.filter(isHeld);
  if (!videos.length || videos.some((v) => v.status !== "READY" && !isHeld(v))) return null;
  return { status: held.length === videos.length ? "FAILED" : "READY", lastError: held.map((v) => v.lastError).join(" ").slice(0, 500) || null };
}

/** Call after a video became READY or was held. Both languages may call it at the same time: the answer is the same. */
export async function settleStory(storyId: string): Promise<void> {
  const outcome = storyOutcome(await prisma.variant.findMany({ where: { storyId }, select: { status: true, lastError: true } }));
  if (!outcome) return;
  const { status, lastError } = outcome;
  const story = await prisma.story.update({ where: { id: storyId }, data: { status, ...(lastError ? { lastError } : {}) } });
  // A held video that was made again and is good now: its old reason goes. Any other note stays, as before.
  if (!lastError && story.lastError?.startsWith(HELD_MARK)) await prisma.story.update({ where: { id: storyId }, data: { lastError: null } });
  if (status === "READY") await enqueue(JOB_NAMES.publish, { storyId, run: story.run });
}

/** The held video: its reason stays on it, and it has no file, so it can not be downloaded or uploaded. */
export async function holdVideo(storyId: string, variantId: string, reason: string): Promise<void> {
  await prisma.variant.update({ where: { id: variantId }, data: { status: "FAILED", outputKey: null, lastError: `${HELD_MARK} ${reason}`.slice(0, 500) } });
  await settleStory(storyId);
}
