/**
 * Automatic videos, for the card at the top of the Ideas page.
 *
 *   GET  /auto              Auto mode on/off, next run times, AI-picked topics
 *   POST /auto              { enabled: true | false } = the Auto mode switch
 *   POST /auto/english      { on: true | false } = English videos too, or Nepali only (packages/queue/src/languages.ts)
 *   POST /auto/generate-now the "Generate now" button: starts a run that makes one video now
 *                           { format: "short" (default) | "full" }
 *   POST /auto/tick         backup timer: starts a run when a night video is missing (src/backup-timer.ts)
 *
 * The switch is saved as an AutomationRule without a channel (no new table needed).
 * No rule yet = Auto mode ON (that is how it worked before).
 */
import type { FastifyInstance } from "fastify";
import { prisma, shortStoriesMadeSince } from "@dualflow/db";
import { githubKey, githubRepo, githubRunConfigured, latestPipelineRuns, pipelinePageUrl, triggerPipelineRun } from "../github";
import { getDefaultWorkspace } from "../workspace";
import { backupTick, startOfLocalDay } from "../backup-timer";
import { currentQuotaDayStart, geminiCounted, nextQuotaReset } from "@dualflow/ai";
import { FULL_OFF, fullVideosOn, languagesText, makeStoryFromScript, nextScript, scriptStoreOn, setEnglishVideos, setFullVideos, STORE_ORDER, videoLanguages, waitingFor, waitingScripts } from "@dualflow/queue";
import { GEMINI_REQUESTS_PER_STORY } from "@dualflow/shared";
import { readSettings } from "./ai-settings";
import { FULL_STARTED, makeStory, startStoryRun } from "./stories";

/**
 * When Gemini does the writing and today's free requests are used up, a run makes nothing
 * (the robot waits for the reset). Returns a plain-words reason, or null when a video can be made.
 */
export async function geminiLimitBlocks(workspaceId: string, now = new Date()): Promise<string | null> {
  const ai = await readSettings(workspaceId);
  if (!ai.saved || ai.provider !== "gemini") return null; // Claude (or the GitHub setting) does the writing
  // Your own waiting ideas skip the topic step, but research and scripts still need Gemini.
  const used = await prisma.costEvent.aggregate({
    _sum: { units: true },
    where: { workspaceId, provider: geminiCounted(), createdAt: { gte: currentQuotaDayStart(now) } },
  });
  const limit = Number(process.env.GEMINI_DAILY_REQUESTS ?? 20);
  const usedNow = used._sum.units ?? 0;
  if (usedNow + GEMINI_REQUESTS_PER_STORY <= limit) return null;
  const resetAt = nextQuotaReset(now).toLocaleTimeString("en-US", { timeZone: process.env.AUTO_TIMEZONE || "Asia/Kathmandu", hour: "numeric", minute: "2-digit" });
  return (
    `Not started: the free Gemini requests for today are used up (${usedNow} of ${limit}), so no video would be made. ` +
    `They reset at ${resetAt} Nepal time; press Generate now again after that. ` +
    `Or choose Claude in Settings > AI for writing (a few cents a story) and press it now.`
  );
}

/**
 * Owner's rule (2026-12-07): never more than AUTO_STORIES_PER_DAY (2) videos a day, Generate now
 * included. Deleted stories still count. Returns a plain-words reason, or null when there is room.
 */
export async function dailyLimitBlocks(workspaceId: string, now = new Date()): Promise<string | null> {
  const perDay = Number(process.env.AUTO_STORIES_PER_DAY ?? 2);
  const timeZone = process.env.AUTO_TIMEZONE || "Asia/Kathmandu";
  const today = await shortStoriesMadeSince(workspaceId, startOfLocalDay(timeZone, now));
  if (today < perDay) return null;
  return `Not started: today already has ${today} of ${perDay} videos (your daily limit, deleted videos count too). The next ones are made tonight.`;
}

/**
 * Generate now with "Full video": why it cannot start, or null. (Full videos have no daily limit,
 * the 2 a day are for shorts.) Only one full video at a time, and only when GitHub is free: GitHub keeps
 * ONE waiting run, so a full video waiting behind another run could be thrown away by the next one.
 */
export async function fullVideoBlocks(workspaceId: string): Promise<string | null> {
  if (!(await fullVideosOn(workspaceId))) return FULL_OFF;
  const making = await prisma.story.findFirst({ where: { workspaceId, format: "LONG", status: "GENERATING" }, select: { topic: { select: { title: true } } } });
  if (making) return `Not started: the full video "${making.topic.title}" is still being made. Start the next one when it is ready.`;
  // GitHub does not answer? Then just try: starting the run will say what is wrong.
  const runs = await latestPipelineRuns().catch(() => []);
  if (runs.some((r) => r.status !== "completed")) return "Not started: GitHub is making another video right now. Press Generate now again when that one is finished.";
  return null;
}

/** The scheduled times in .github/workflows/pipeline.yml, in UTC: 19:20 and 19:50 (= 1:05 and 1:35 AM Nepal). */
export const SCHEDULE_UTC = [
  { hour: 19, minute: 20 },
  { hour: 19, minute: 50 },
];

/** The next `count` scheduled run times after `now`. */
export function nextRuns(now = new Date(), count = 2): Date[] {
  const found: Date[] = [];
  for (let day = 0; found.length < count && day < 3; day++) {
    for (const t of SCHEDULE_UTC) {
      const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + day, t.hour, t.minute));
      if (d > now && found.length < count) found.push(d);
    }
  }
  return found;
}

async function autoRule(workspaceId: string) {
  return prisma.automationRule.findFirst({ where: { workspaceId, channelId: null } });
}

export async function autoRoutes(app: FastifyInstance) {
  app.get("/auto", async () => {
    const ws = await getDefaultWorkspace();
    const [rule, paused, aiTopics, waitingIdeas, storeOn, scriptsLeft, nextScripts, github, languages, fullOn, fullLeft, nextFull] = await Promise.all([
      autoRule(ws.id),
      prisma.budget.findFirst({ where: { workspaceId: ws.id, paused: true } }),
      prisma.topic.findMany({
        where: { workspaceId: ws.id, source: "DIRECTOR" },
        orderBy: { createdAt: "desc" },
        take: 10,
        select: { id: true, title: true, createdAt: true, stories: { select: { id: true, status: true }, take: 1, orderBy: { createdAt: "desc" } } },
      }),
      prisma.topic.count({ where: { workspaceId: ws.id, status: { in: ["NEW", "ACCEPTED"] }, source: { notIn: ["UPLOAD", "DIRECTOR"] } } }),
      scriptStoreOn(ws.id),
      waitingScripts(ws.id),
      prisma.storedScript.findMany({ where: waitingFor(ws.id, "short"), orderBy: STORE_ORDER, take: Number(process.env.AUTO_STORIES_PER_DAY ?? 2), select: { topic: true } }),
      githubKey(),
      videoLanguages(ws.id),
      fullVideosOn(ws.id),
      waitingScripts(ws.id, "full"),
      nextScript(ws.id, "full"),
    ]);
    return {
      enabled: rule ? rule.enabled : true,
      languages, // ["ne"] = English is on hold
      full: { on: fullOn, waiting: fullLeft, next: nextFull?.topic ?? null }, // FULL VIDEO SWITCH and the full video scripts
      paused: Boolean(paused), // the kill switch on the Costs page stops everything
      perDay: Number(process.env.AUTO_STORIES_PER_DAY ?? 2),
      nextRuns: nextRuns().map((d) => d.toISOString()),
      generateNowAvailable: githubRunConfigured(),
      // Without the token, the button opens this page so you can still start it yourself.
      pipelineUrl: pipelinePageUrl(),
      // What is missing, so the page can say exactly which setting to add.
      missing: githubRunConfigured() ? [] : [...(githubRepo() ? [] : ["GITHUB_REPO"]), ...(process.env.GITHUB_DISPATCH_TOKEN?.trim() ? [] : ["GITHUB_DISPATCH_TOKEN"])],
      // SCRIPT STORE: on = the shorts come only from the Scripts page.
      scripts: { on: storeOn, waiting: scriptsLeft, next: nextScripts.map((s) => s.topic) },
      github, // does the key that starts videos still work, and until when
      waitingIdeas, // your own ideas not made yet: the next runs use these first
      aiTopics: aiTopics.map(({ stories, ...t }) => ({ ...t, storyId: stories[0]?.id ?? null, storyStatus: stories[0]?.status ?? null })),
    };
  });

  app.post<{ Body: { enabled?: boolean } }>("/auto", async (req) => {
    const ws = await getDefaultWorkspace();
    const enabled = req.body?.enabled !== false;
    const rule = await autoRule(ws.id);
    if (rule) await prisma.automationRule.update({ where: { id: rule.id }, data: { enabled } });
    else await prisma.automationRule.create({ data: { workspaceId: ws.id, cron: "15 20,22 * * *", dailyLimit: 2, enabled } });
    await prisma.auditLog.create({ data: { workspaceId: ws.id, actor: "owner", action: enabled ? "auto.on" : "auto.off" } });
    return { enabled };
  });

  app.post<{ Body: { on?: boolean } | null }>("/auto/english", async (req, reply) => {
    const on = req.body?.on;
    if (typeof on !== "boolean") return reply.code(400).send({ error: "Say on: true or on: false." });
    const ws = await getDefaultWorkspace();
    const languages = await setEnglishVideos(ws.id, on);
    await prisma.auditLog.create({ data: { workspaceId: ws.id, actor: "owner", action: on ? "english.on" : "english.off" } });
    return { languages };
  });

  app.post<{ Body: { on?: boolean } | null }>("/auto/full", async (req, reply) => {
    const on = req.body?.on;
    if (typeof on !== "boolean") return reply.code(400).send({ error: "Say on: true or on: false." });
    const ws = await getDefaultWorkspace();
    await setFullVideos(ws.id, on);
    await prisma.auditLog.create({ data: { workspaceId: ws.id, actor: "owner", action: on ? "full.on" : "full.off" } });
    return { on };
  });

  // Called by /healthz and by opening dashboard pages. Never fails the caller.
  app.post("/auto/tick", async (req) => {
    try {
      const r = await backupTick();
      if (r.started) req.log.info(`Backup timer: ${r.reason}`);
      return r;
    } catch (err) {
      req.log.warn(`Backup timer: ${(err as Error).message}`);
      return { started: false, reason: (err as Error).message };
    }
  });

  app.post<{ Body: { format?: string } | null }>("/auto/generate-now", async (req, reply) => {
    const full = req.body?.format === "full";
    const ws = await getDefaultWorkspace();
    if (await prisma.budget.findFirst({ where: { workspaceId: ws.id, paused: true } })) {
      return reply.code(409).send({ started: false, message: "Automation is paused (kill switch on Costs & limits). Turn it back on first." });
    }
    if (full && !githubRunConfigured()) return reply.code(409).send(await triggerPipelineRun()); // says which setting is missing
    // SCRIPT STORE: a short from a finished script needs no AI writer, only a script.
    const fromStore = !full && (await scriptStoreOn(ws.id));
    const noScript = fromStore && !(await waitingScripts(ws.id)) ? "Not started: your script list is empty. Add new scripts on the Scripts page first." : null;
    const blocked = (await (full ? fullVideoBlocks(ws.id) : dailyLimitBlocks(ws.id))) ?? noScript ?? (fromStore ? null : await geminiLimitBlocks(ws.id));
    if (blocked) return reply.code(409).send({ started: false, message: blocked });
    await prisma.auditLog.create({ data: { workspaceId: ws.id, actor: "owner", action: full ? "auto.generate_now_full" : "auto.generate_now" } });
    if (full) {
      // Your next full video script first: no AI writes anything.
      const script = await nextScript(ws.id, "full");
      if (script) {
        let story: Awaited<ReturnType<typeof makeStoryFromScript>>;
        try {
          story = await makeStoryFromScript(ws.id, script.id, "owner");
        } catch (err) {
          return reply.code(409).send({ started: false, message: (err as Error).message });
        }
        if (!story) return reply.code(409).send({ started: false, message: "This script was taken a moment ago. Reload the page." });
        const run = await startStoryRun("LONG", req.log);
        return run.started ? { ...run, message: `${FULL_STARTED} From your script "${story.title}".` } : reply.code(409).send(run);
      }
      // Then your own waiting idea (oldest first, like the short videos), with its "My pictures".
      const idea = await prisma.topic.findFirst({
        where: { workspaceId: ws.id, status: { in: ["NEW", "ACCEPTED"] }, source: { notIn: ["UPLOAD", "DIRECTOR"] } },
        orderBy: { createdAt: "asc" },
      });
      if (idea) {
        await makeStory(ws.id, idea.id, "LONG");
        const run = await startStoryRun("LONG", req.log);
        return run.started ? { ...run, message: `${FULL_STARTED} Topic: your idea "${idea.title}".` } : reply.code(409).send(run);
      }
      const run = await triggerPipelineRun(undefined, { full_video: "now" });
      return run.started ? { ...run, message: `${FULL_STARTED} The AI picks the topic.` } : reply.code(409).send(run);
    }
    const videos = languagesText(await videoLanguages(ws.id));
    const result = await triggerPipelineRun(undefined, { auto_now: "true" });
    if (!result.started) return reply.code(409).send(result);
    return { ...result, message: `Started! ${fromStore ? `It makes the ${videos} from your next script` : `The AI picks a topic and makes the ${videos}`}. Look at Ready to upload in about 15-20 minutes.` };
  });
}
