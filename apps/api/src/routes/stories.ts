import type { FastifyInstance } from "fastify";
import { prisma } from "@dualflow/db";
import { createStorySchema, JOB_NAMES } from "@dualflow/shared";
import { buildCues, type WordTiming } from "@dualflow/voice";
import { contentTypeFor, deleteFile, downloadUrlFor, fileExists, listFiles, readFile } from "@dualflow/storage";
import { FULL_OFF, fullVideosOn, videoLanguages } from "@dualflow/queue";
import { enqueue } from "../queue";
import { triggerQuietly } from "../github";
import { getDefaultWorkspace } from "../workspace";
import { FixSchema, fixPictures, heldView } from "../held";

/** What a page says after a full video was started. */
export const FULL_STARTED = "Started. The full video (about 5 minutes) is ready in about 1 to 3 hours, on Ready to upload.";

/**
 * Start GitHub for one story. A full video has its own long run (full_video=resume, up to 300 minutes):
 * a normal run skips it (since PR #103), so with a normal run it would only wait.
 */
export async function startStoryRun(format: "SHORT" | "LONG", log: { warn: (msg: string) => void }) {
  if (format !== "LONG") return triggerQuietly(log);
  const r = await triggerQuietly(log, { full_video: "resume" });
  return r.started ? { ...r, message: FULL_STARTED } : r;
}

/** Turn an idea into a story, one video per language in use (packages/queue/src/languages.ts), and queue its first step (research). */
export async function makeStory(workspaceId: string, topicId: string, format: "SHORT" | "LONG") {
  const story = await prisma.story.create({
    data: {
      workspaceId,
      topicId,
      format,
      status: "GENERATING",
      // One variant per language, created together.
      variants: { create: (await videoLanguages(workspaceId)).map((language) => ({ language })) },
    },
    include: { variants: true },
  });
  await prisma.topic.update({ where: { id: topicId }, data: { status: "USED" } });
  // The job key makes this safe: adding the same job twice does nothing.
  await enqueue(JOB_NAMES.research, { storyId: story.id, run: story.run });
  return story;
}

export async function storyRoutes(app: FastifyInstance) {
  app.get("/stories", async () => {
    const ws = await getDefaultWorkspace();
    const stories = await prisma.story.findMany({
      where: { workspaceId: ws.id },
      include: {
        topic: true,
        variants: { include: { thumbnails: { select: { storageKey: true }, orderBy: { createdAt: "desc" }, take: 1 } } },
      },
      orderBy: { createdAt: "desc" },
      take: 50,
    });
    // All videos shows a small picture per language. Same rule as Ready to upload: a direct R2 address
    // (signed here, without asking R2), and no picture once the video file was cleaned up.
    return Promise.all(
      stories.map(async (s) => ({
        ...s,
        variants: await Promise.all(
          s.variants.map(async ({ thumbnails, ...v }) => ({
            ...v,
            hasThumbnail: Boolean(thumbnails[0] && v.outputKey),
            thumbnailUrl: thumbnails[0] && v.outputKey ? await downloadUrlFor(thumbnails[0].storageKey, { inline: true }) : null,
          })),
        ),
      })),
    );
  });

  // One story with both languages, their scenes, and the research facts.
  app.get<{ Params: { id: string } }>("/stories/:id", async (req, reply) => {
    const ws = await getDefaultWorkspace();
    const story = await prisma.story.findFirst({
      where: { id: req.params.id, workspaceId: ws.id },
      include: {
        topic: { include: { researchNotes: true } },
        variants: {
          include: {
            scenes: { orderBy: { order: "asc" } },
            voiceovers: { orderBy: { createdAt: "desc" }, take: 1 },
            publications: { include: { channel: { select: { name: true, platform: true } } }, orderBy: { createdAt: "asc" } },
          },
          orderBy: { language: "asc" },
        },
      },
    });
    if (!story) return reply.code(404).send({ error: "Story not found" });
    const cost = await prisma.costEvent.aggregate({ _sum: { usd: true }, where: { storyId: story.id } });

    // Instead of sending every word time, send ready-made subtitle lines (cues)
    // so the dashboard can show live subtitles under the audio player.
    const variants = story.variants.map(({ voiceovers, ...v }) => {
      const vo = voiceovers[0];
      return {
        ...v,
        voice: vo
          ? {
              provider: vo.provider,
              voice: vo.voice,
              cues: buildCues((vo.wordTimings ?? []) as unknown as WordTiming[]),
            }
          : null,
      };
    });
    return { ...story, variants, costUsd: cost._sum.usd ?? 0, held: await heldView(ws.id, story.id) };
  });

  /**
   * Send one file of a variant: its voice (audio), or its subtitles (srt / vtt).
   * We look the file up in the database, so a visitor can only get files
   * that really belong to a story in this workspace.
   */
  app.get<{ Params: { id: string; file: string } }>("/variants/:id/files/:file", async (req, reply) => {
    const ws = await getDefaultWorkspace();
    const variant = await prisma.variant.findFirst({
      where: { id: req.params.id, story: { workspaceId: ws.id } },
      include: {
        voiceovers: { orderBy: { createdAt: "desc" }, take: 1 },
        subtitles: { orderBy: { createdAt: "desc" }, take: 1 },
      },
    });
    if (!variant) return reply.code(404).send({ error: "Variant not found" });

    const srtKey = variant.subtitles[0]?.storageKey;
    const keys: Record<string, string | undefined> = {
      audio: variant.voiceovers[0]?.storageKey,
      srt: srtKey,
      vtt: srtKey?.replace(/\.srt$/, ".vtt"), // the .vtt file sits next to the .srt
    };
    const key = keys[req.params.file];
    if (!key || !(await fileExists(key))) return reply.code(404).send({ error: "File not found" });

    const name = `${variant.language}-${req.params.file === "audio" ? "voice.wav" : `subtitles.${req.params.file}`}`;
    return reply
      .header("content-type", contentTypeFor(key))
      .header("content-disposition", `inline; filename="${name}"`)
      .send(await readFile(key));
  });

  /**
   * The "Delete" button: removes a story for good, with BOTH languages.
   *   1. its files in storage (videos, voices, subtitles, thumbnails),
   *   2. its jobs still waiting in the queue,
   *   3. the story itself (the database then removes its variants, scenes and uploads too).
   * The topic stays (marked "used"), so the AI does not pick the same topic again.
   */
  app.delete<{ Params: { id: string } }>("/stories/:id", async (req, reply) => {
    const ws = await getDefaultWorkspace();
    const story = await prisma.story.findFirst({
      where: { id: req.params.id, workspaceId: ws.id },
      select: { id: true, topic: { select: { title: true } } },
    });
    if (!story) return reply.code(404).send({ error: "Story not found" });

    // All files of a story live under "stories/<storyId>/".
    // Removing files is "best effort": if storage has a problem (wrong R2 key, slow network),
    // we still delete the story, so the Delete button always works. Leftover files only use space.
    let files = 0;
    let filesProblem: string | null = null;
    try {
      // ...and your "My pictures" for it under "mypictures/<storyId>/".
      for (const prefix of [`stories/${story.id}/`, `mypictures/${story.id}/`]) {
        for (const file of await listFiles(prefix)) {
          await deleteFile(file.key);
          files++;
        }
      }
    } catch (e) {
      filesProblem = e instanceof Error ? e.message : String(e);
      req.log.warn({ storyId: story.id, err: filesProblem }, "could not remove all files of a deleted story");
    }
    await prisma.pipelineJob.deleteMany({ where: { storyId: story.id } });
    await prisma.story.delete({ where: { id: story.id } });
    await prisma.auditLog.create({
      data: { workspaceId: ws.id, actor: "owner", action: "story.deleted", target: `${story.id} ${story.topic.title}`.slice(0, 250) },
    });
    return { ok: true, deletedFiles: files, filesProblem };
  });

  /** Run the whole pipeline again for a failed story. */
  app.post<{ Params: { id: string } }>("/stories/:id/retry", async (req, reply) => {
    const ws = await getDefaultWorkspace();
    const story = await prisma.story.findFirst({ where: { id: req.params.id, workspaceId: ws.id } });
    if (!story) return reply.code(404).send({ error: "Story not found" });
    if (story.format === "LONG" && !(await fullVideosOn(ws.id))) return reply.code(409).send({ error: FULL_OFF });

    // A new "run" number gives every job a new id, so finished jobs from
    // the last run don't block the new ones.
    const updated = await prisma.story.update({
      where: { id: story.id },
      data: { status: "GENERATING", lastError: null, run: { increment: 1 } },
    });
    await prisma.variant.updateMany({ where: { storyId: story.id }, data: { status: "DRAFT", lastError: null } });
    await enqueue(JOB_NAMES.research, { storyId: story.id, run: updated.run });
    const github = await startStoryRun(updated.format, req.log); // free plan: start a GitHub Actions run now
    return { ok: true, run: updated.run, github };
  });

  /** FIX A HELD VIDEO (docs/fix-held-video.md): new pictures for the named lines only. Same script, same voice. */
  app.post<{ Params: { id: string } }>("/stories/:id/fix-pictures", async (req, reply) => {
    const parsed = FixSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: parsed.error.issues[0]?.message ?? "Bad request" });
    const ws = await getDefaultWorkspace();
    if (await prisma.budget.findFirst({ where: { workspaceId: ws.id, paused: true } })) return reply.code(409).send({ error: "Automation is paused (kill switch on Costs & limits). Turn it back on first." });
    const done = await fixPictures(ws.id, req.params.id, parsed.data.lines);
    if (!done.ok) return reply.code(done.code).send({ error: done.error });
    return { ok: true, github: await startStoryRun(done.format, req.log) };
  });

  /**
   * Turn a topic into a Story with one variant per language in use,
   * then queue the first pipeline step (research).
   */
  app.post("/stories", async (req, reply) => {
    const parsed = createStorySchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: parsed.error.flatten() });

    const ws = await getDefaultWorkspace();
    const topic = await prisma.topic.findFirst({
      where: { id: parsed.data.topicId, workspaceId: ws.id },
    });
    if (!topic) return reply.code(404).send({ error: "Topic not found" });

    // Check the kill switch before starting paid work.
    const paused = await prisma.budget.findFirst({ where: { workspaceId: ws.id, paused: true } });
    if (paused) return reply.code(409).send({ error: "Automation is paused" });

    if (parsed.data.format === "long" && !(await fullVideosOn(ws.id))) return reply.code(409).send({ error: FULL_OFF });

    const story = await makeStory(ws.id, topic.id, parsed.data.format === "long" ? "LONG" : "SHORT");
    const github = await startStoryRun(story.format, req.log); // free plan: start a GitHub Actions run now

    return reply.code(201).send({ ...story, github });
  });
}
