/**
 * SCRIPT STORE, part 2: the scripts the owner added on the dashboard, waiting to become videos.
 *
 *   WAITING -> USED (a story was made from it) or PROBLEM (it could not be started; `problem` says why)
 *
 * The switch (AppSetting "scripts.store") is OFF until the owner turns it on. When it is on, the night run makes its
 * stories ONLY from here (apps/worker/src/auto-ideas.ts). "Make now" on the Scripts page works with the switch off too.
 * More: docs/script-store.md
 */
import { prisma, recordStoryMade, type Prisma, type StoredScript } from "@dualflow/db";
import { JOB_NAMES } from "@dualflow/shared";
import { enqueue } from "./index";
import { videoLanguages } from "./languages";
import { lockOf, ScriptSchema, type StoreScript } from "./script-format";

/** Marks the topics that came from the store. */
export const SCRIPT_STORE_CATEGORY = "script-store";
const SWITCH = "scripts.store";

export async function scriptStoreOn(workspaceId: string): Promise<boolean> {
  const row = await prisma.appSetting.findUnique({ where: { workspaceId_key: { workspaceId, key: SWITCH } } });
  return row?.value === "on";
}

export async function setScriptStore(workspaceId: string, on: boolean): Promise<void> {
  const value = on ? "on" : "off";
  await prisma.appSetting.upsert({
    where: { workspaceId_key: { workspaceId, key: SWITCH } },
    update: { value },
    create: { workspaceId, key: SWITCH, value },
  });
}

/** "Make next" first (the newest press wins), then in the order they were added. */
export const STORE_ORDER = [
  { pinnedAt: { sort: "desc", nulls: "last" } },
  { createdAt: "asc" },
  { position: "asc" },
] satisfies Prisma.StoredScriptOrderByWithRelationInput[];

export const waitingScripts = (workspaceId: string) => prisma.storedScript.count({ where: { workspaceId, status: "WAITING" } });

export const nextScript = (workspaceId: string) => prisma.storedScript.findFirst({ where: { workspaceId, status: "WAITING" }, orderBy: STORE_ORDER });

/** The saved script, or an error in plain words when it is not exactly what was approved. */
export function openScript(row: Pick<StoredScript, "code" | "data" | "lock">): StoreScript {
  const parsed = ScriptSchema.safeParse(row.data);
  if (!parsed.success || lockOf(row.data as Record<string, unknown>) !== row.lock) {
    throw new Error(`The saved script "${row.code}" is not the one that was approved (the lock does not fit). No video is made from it. Paste it again.`);
  }
  return parsed.data;
}

/**
 * How long the steps below may take together. Prisma's own limit is 5 seconds; on 30 December a slow database needed 6, and
 * the script was not taken. Below the 60 seconds a dashboard page may run (scripts/page.tsx).
 */
const TAKE_LIMITS = { maxWait: 10_000, timeout: 30_000 };
/** Prisma's code for a transaction that did not start or finish in time. */
const TOO_SLOW = "P2028";

/**
 * Makes one story (in the languages in use, languages.ts) from a script and queues its first step.
 * Null when another run took the script a moment ago: one script never becomes two stories.
 */
export async function makeStoryFromScript(workspaceId: string, scriptId: string, actor = "worker", limits = TAKE_LIMITS): Promise<{ id: string; title: string } | null> {
  const row = await prisma.storedScript.findFirst({ where: { id: scriptId, workspaceId } });
  if (!row) return null;
  const script = openScript(row);
  const languages = await videoLanguages(workspaceId);
  const story = await prisma.$transaction(async (tx) => {
    // Only the first caller changes the row; the second one finds nothing to change.
    const taken = await tx.storedScript.updateMany({
      where: { id: row.id, status: { in: ["WAITING", "PROBLEM"] } },
      data: { status: "USED", usedAt: new Date(), problem: null, pinnedAt: null },
    });
    if (taken.count !== 1) return null;
    const topic = await tx.topic.create({
      data: { workspaceId, title: script.topic, source: "MANUAL", status: "USED", category: SCRIPT_STORE_CATEGORY, series: script.kind },
    });
    const made = await tx.story.create({
      data: { workspaceId, topicId: topic.id, format: "SHORT", status: "GENERATING", variants: { create: languages.map((language) => ({ language })) } },
    });
    await tx.storedScript.update({ where: { id: row.id }, data: { storyId: made.id } });
    return made;
  }, limits).catch((err: { code?: string }) => {
    if (err.code !== TOO_SLOW) throw err;
    // Too late = everything is undone and the script still waits. Only when the last answer got lost it may be taken after all,
    // so nothing is tried again here and the text sends the owner to the page first.
    throw new Error("The database was too slow to start this script. Reload the Scripts page. If the script is still waiting there, try again in a minute.");
  });
  if (!story) return null;
  await recordStoryMade(workspaceId, story.id, actor);
  await enqueue(JOB_NAMES.research, { storyId: story.id, run: story.run });
  return { id: story.id, title: script.topic };
}

/** The script a story was made from, or null for every other story. */
export const scriptOfStory = (storyId: string) => prisma.storedScript.findUnique({ where: { storyId } });

export async function scriptProblem(id: string, problem: string): Promise<void> {
  await prisma.storedScript.update({ where: { id }, data: { status: "PROBLEM", problem: problem.slice(0, 500), pinnedAt: null } });
}
