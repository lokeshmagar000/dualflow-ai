/**
 * FIX A HELD VIDEO (docs/fix-held-video.md): which line of a held video got the wrong picture, and the same video
 * made again with another picture for that line. The spoken words can not be changed here.
 */
import { z } from "zod";
import { prisma, type Prisma } from "@dualflow/db";
import { FULL_OFF, fullVideosOn, inUse, videoLanguages } from "@dualflow/queue";
import { faultLines, fixPlan, HELD_MARK, heldFaults, JOB_NAMES, keptFolder, type FaultLine, type HeroShot, type PlanLine } from "@dualflow/shared";
import { fileExists, readFile } from "@dualflow/storage";
import { myPicturesOf } from "./routes/mypictures";
import { enqueue } from "./queue";

/** The photo sites and the plan are in English; Nepali words find nothing there. */
const english = (max: number, what: string) =>
  z.string().trim().min(2, `${what} is too short.`).max(max, `${what} is too long (at most ${max} letters).`).regex(/^[\x20-\x7e\u2018\u2019]+$/, `${what}: please write it in English letters.`);

export const FixSchema = z.object({
  lines: z
    .array(
      z
        .object({ order: z.number().int().min(1).max(200), show: english(300, "What the picture must show").optional(), search: z.array(english(100, "Search words")).min(1).max(3).optional() })
        .refine((l) => Boolean(l.show) === Boolean(l.search), "Fill in both: what the picture must show, and the search words."),
    )
    .min(1, "Choose at least one line.")
    .max(20)
    .refine((l) => new Set(l.map((x) => x.order)).size === l.length, "A line is there twice."),
});

const withLines = {
  variants: { include: { scenes: { orderBy: { order: "asc" } }, voiceovers: { orderBy: { createdAt: "desc" }, take: 1 } }, orderBy: { language: "asc" } },
} satisfies Prisma.StoryInclude;
const isHeld = (v: { status: string; lastError: string | null }) => v.status === "FAILED" && Boolean(v.lastError?.startsWith(HELD_MARK));

export type HeldVideo = {
  language: string;
  faults: FaultLine[];
  /** The good pictures were saved: only the wrong lines are searched again. False = every picture is searched again. */
  kept: boolean;
};

/** Are the good pictures of this video saved, and do they still fit its voice? */
async function hasKept(storyId: string, language: string, voiceKey: string | undefined): Promise<boolean> {
  const key = `${keptFolder(storyId, language)}kept.json`;
  try {
    return Boolean(voiceKey) && (await fileExists(key)) && JSON.parse((await readFile(key)).toString("utf8")).voiceKey === voiceKey;
  } catch {
    return false; // the worker then searches every picture again, and the page says so
  }
}

/** The held videos of one story. Empty = nothing was held, or it failed for another reason. */
export async function heldView(workspaceId: string, storyId: string): Promise<HeldVideo[]> {
  const story = await prisma.story.findFirst({ where: { id: storyId, workspaceId }, include: withLines });
  const plan = (story?.visualPlan as PlanLine[] | null) ?? [];
  const hero = (story?.research as { heroShot?: HeroShot } | null)?.heroShot;
  return Promise.all(
    (story?.variants ?? []).filter(isHeld).map(async (v) => ({
      language: v.language,
      faults: faultLines(heldFaults(v), v.scenes, plan, hero),
      kept: await hasKept(storyId, v.language, v.voiceovers[0]?.storageKey),
    })),
  );
}

type Fixed = { ok: true; format: "SHORT" | "LONG" } | { ok: false; code: 400 | 404 | 409; error: string };

/** Changes the pictures of these lines in the plan and queues only the video step, like Remake: the voice stays. */
export async function fixPictures(workspaceId: string, storyId: string, lines: z.infer<typeof FixSchema>["lines"]): Promise<Fixed> {
  const story = await prisma.story.findFirst({ where: { id: storyId, workspaceId }, include: withLines });
  if (!story) return { ok: false, code: 404, error: "Story not found" };
  if (story.format === "LONG" && !(await fullVideosOn(workspaceId))) return { ok: false, code: 409, error: FULL_OFF };
  const held = inUse(story.variants.filter(isHeld), await videoLanguages(workspaceId));
  if (story.status === "GENERATING" || !held.length) return { ok: false, code: 409, error: "This video is not held back any more. Reload the page." };
  for (const v of held) {
    const voice = v.voiceovers[0]?.storageKey;
    if (!voice || !(await fileExists(voice))) return { ok: false, code: 409, error: "The voice of this video is gone, so one line can not be fixed alone. Use Try again." };
  }
  const plan = (story.visualPlan as PlanLine[] | null) ?? [];
  if (lines.some((l) => l.order > plan.length)) return { ok: false, code: 400, error: "This script has no such line." };
  const mine = myPicturesOf(story.myPictures);
  if (lines.some((l) => !l.show && !mine.some((m) => m.line === l.order))) return { ok: false, code: 400, error: "Write what the picture must show, or add your own photo." };

  const research = story.research as ({ heroShot?: HeroShot } & Record<string, unknown>) | null;
  const fixed = fixPlan(plan, research?.heroShot, lines, new Date().toISOString());
  // Pressed twice at the same moment: only the first one changes the status, so only one video is made.
  const won = await prisma.story.updateMany({
    where: { id: story.id, status: story.status, updatedAt: story.updatedAt },
    data: {
      status: "GENERATING",
      lastError: null,
      visualPlan: fixed.plan as unknown as Prisma.InputJsonValue,
      ...(research?.heroShot ? { research: { ...research, heroShot: fixed.hero } as unknown as Prisma.InputJsonValue } : {}),
    },
  });
  if (won.count !== 1) return { ok: false, code: 409, error: "This video was just started. Reload the page." };
  // Old video steps out, so the same step can be queued again. The run number stays: the voice belongs to it (cleanup.ts).
  await prisma.pipelineJob.deleteMany({ where: { storyId: story.id, step: JOB_NAMES.render, variantId: { in: held.map((v) => v.id) } } });
  for (const v of held) {
    await prisma.variant.update({ where: { id: v.id }, data: { status: "GENERATING", lastError: null } });
    await enqueue(JOB_NAMES.render, { storyId: story.id, variantId: v.id, run: story.run });
  }
  await prisma.auditLog.create({ data: { workspaceId, actor: "owner", action: "story.pictures-fixed", target: `${story.id} line ${lines.map((l) => l.order).join(", ")}` } });
  return { ok: true, format: story.format };
}
