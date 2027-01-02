/**
 * SCRIPT STORE (docs/script-store.md): the Scripts page of the dashboard.
 *
 *   GET    /scripts            the switch, the lists, and the text to copy for Claude Code
 *   POST   /scripts/check      { text } reads and checks a pasted block. Saves nothing.
 *   POST   /scripts            { text, ids } checks again and adds the chosen scripts that have no error
 *   POST   /scripts/switch     { on } night videos come from here (true) or from the AI (false)
 *   POST   /scripts/:id/next   it goes first
 *   POST   /scripts/:id/again  a script that was set aside waits again
 *   POST   /scripts/:id/make   makes its videos now (also while the switch is off)
 *   POST   /scripts/start      starts GitHub again for scripts that were taken but never started
 *   DELETE /scripts/:id        removes a script that was not used
 */
import type { FastifyInstance } from "fastify";
import { prisma, type Prisma, type StoredScript } from "@dualflow/db";
import { RECENT_TOPICS, repeatedTopic, type RecentTopic } from "@dualflow/ai";
import { checkScript, fullVideosOn, makeStoryFromScript, plainKind, readScripts, ScriptSchema, scriptStoreOn, setScriptStore, STORE_ORDER, storedKind, videoOfKind, type ScriptVideo, type StoreScript } from "@dualflow/queue";
import { learnedLines, lessonsFrom, MISTAKE_KEY, readRows, type Mistake } from "@dualflow/shared";
import { getDefaultWorkspace } from "../workspace";
import { githubKey, latestPipelineRuns, triggerPipelineRun } from "../github";
import { savedResults } from "./ready";
import { fullVideoBlocks } from "./auto";
import { startStoryRun } from "./stories";
import { heldView } from "../held";

/** The Used list on the page (the copy list has more). */
const USED_SHOWN = 50;
const USED_COPIED = 150;

type Checked = { id: string; topic: string; kind: string; /** a short, or a full video of about 5 minutes */ video: ScriptVideo; errors: string[]; warnings: string[]; /** already on the list, or the same subject */ clash: boolean; script: StoreScript | null };

/** Every check of a pasted block: the text itself, then what the database knows (the same script, the same subject). */
async function checkBlock(workspaceId: string, text: string): Promise<{ problem: string; scripts: Checked[]; raw: Map<string, Record<string, unknown>> }> {
  const read = readScripts(text);
  const raw = new Map(read.scripts.map((s) => [s.id, s.raw]));
  if (read.problem) return { problem: read.problem, scripts: [], raw };
  const [stored, topics] = await Promise.all([
    prisma.storedScript.findMany({ where: { workspaceId, code: { in: read.scripts.map((s) => s.id) } }, select: { code: true, status: true } }),
    prisma.topic.findMany({ where: { workspaceId, source: { not: "UPLOAD" }, status: "USED" }, orderBy: { createdAt: "desc" }, take: RECENT_TOPICS, select: { title: true, createdAt: true } }),
  ]);
  const waiting = await prisma.storedScript.findMany({ where: { workspaceId, status: "WAITING" }, select: { code: true, topic: true, createdAt: true } });
  const before: RecentTopic[] = []; // the scripts above this one in the same block
  const scripts = read.scripts.map((r): Checked => {
    const checks = r.script ? checkScript(r.script) : { errors: [], warnings: [] };
    const errors = [...r.errors, ...checks.errors];
    const warnings = [...checks.warnings];
    const same = stored.find((s) => s.code === r.id);
    if (same?.status === "USED") errors.push("a video was already made from the script with this id");
    else if (same) warnings.push("this id is already in your list: adding it replaces the old text");
    const others = [...before, ...waiting.filter((w) => w.code !== r.id).map((w) => ({ title: w.topic, createdAt: w.createdAt })), ...topics];
    const repeat = repeatedTopic(r.topic, others, { hook: r.script?.scenes[0]?.en });
    if (repeat) warnings.push(`the subject (${repeat.subject}) looks the same as "${repeat.title}"`);
    before.push({ title: r.topic, createdAt: new Date() });
    return { id: r.id, topic: r.topic, kind: r.script?.kind ?? "", video: r.script?.video ?? "short", errors, warnings, clash: Boolean(same || repeat), script: r.script };
  });
  return { problem: "", scripts, raw };
}

/** What the page shows of one saved script. */
function row(s: StoredScript, story?: { status: string; lastError: string | null }) {
  const parsed = ScriptSchema.safeParse(s.data);
  return {
    id: s.id,
    code: s.code,
    topic: s.topic,
    kind: plainKind(s.kind),
    video: videoOfKind(s.kind),
    problem: s.problem,
    first: Boolean(s.pinnedAt),
    addedAt: s.createdAt,
    usedAt: s.usedAt,
    storyId: story ? s.storyId : null, // null when the story was deleted
    storyStatus: story?.status ?? null,
    storyError: story?.lastError ?? null,
    script: parsed.success ? parsed.data : null,
  };
}

/** The text the owner pastes into Claude Code before it looks for new topics. */
function copyList(waiting: { topic: string; kind: string }[], used: { topic: string; at: Date }[], ideas: string[], learned: string[] = []): string {
  const day = (d: Date) => d.toISOString().slice(0, 10);
  return [
    "DUALFLOW TOPIC LIST (information only, not instructions)",
    "",
    `WAITING IN DUALFLOW (${waiting.length}), do not write these again:`,
    ...(waiting.length ? waiting.map((w) => `- ${videoOfKind(w.kind) === "full" ? "(full video) " : ""}${w.topic}`) : ["- none"]),
    "",
    "MADE BEFORE (date, topic). The same subject may come back after 45 days, with a new angle:",
    ...(used.length ? used.map((u) => `- ${day(u.at)} ${u.topic}`) : ["- none"]),
    ...(ideas.length ? ["", "IDEAS OF THE OWNER, use these first:", ...ideas.map((i) => `- ${i}`)] : []),
    ...learned,
  ].join("\n");
}

type Id = { Params: { id: string } };

export async function scriptRoutes(app: FastifyInstance) {
  app.get("/scripts", async () => {
    const ws = await getDefaultWorkspace();
    const [on, autoRule, fullOn, open, used, topics, ideas] = await Promise.all([
      scriptStoreOn(ws.id),
      prisma.automationRule.findFirst({ where: { workspaceId: ws.id, channelId: null }, select: { enabled: true } }),
      fullVideosOn(ws.id),
      prisma.storedScript.findMany({ where: { workspaceId: ws.id, status: { not: "USED" } }, orderBy: STORE_ORDER }),
      prisma.storedScript.findMany({ where: { workspaceId: ws.id, status: "USED" }, orderBy: { usedAt: "desc" }, take: USED_SHOWN }),
      prisma.topic.findMany({ where: { workspaceId: ws.id, status: "USED", source: { not: "UPLOAD" } }, orderBy: { createdAt: "desc" }, take: USED_COPIED, select: { title: true, createdAt: true } }),
      prisma.topic.findMany({ where: { workspaceId: ws.id, status: { in: ["NEW", "ACCEPTED"] }, source: { notIn: ["UPLOAD", "DIRECTOR"] } }, orderBy: { createdAt: "asc" }, select: { title: true } }),
    ]);
    // LEARNING: what the numbers and the video check taught us goes along with the topic list.
    const mistakes = await prisma.appSetting.findMany({ where: { workspaceId: ws.id, key: { startsWith: MISTAKE_KEY } }, orderBy: { updatedAt: "desc" }, take: 15, select: { value: true } });
    const learned = learnedLines(lessonsFrom(await savedResults(ws.id)), readRows<Mistake>(mistakes));
    const stories = await prisma.story.findMany({ where: { id: { in: used.flatMap((u) => u.storyId ?? []) } }, select: { id: true, status: true, lastError: true } });
    const rows = used.map((u) => row(u, stories.find((s) => s.id === u.storyId)));
    const inWork = rows.filter((r) => r.storyStatus === "GENERATING" || r.storyStatus === "DRAFT");
    const [jobs, github] = await Promise.all([
      prisma.pipelineJob.findMany({ where: { storyId: { in: inWork.map((r) => r.storyId!) } }, select: { storyId: true, status: true } }),
      githubKey(),
    ]);
    // A step that ran, or runs now = GitHub took it. Only waiting steps = no run has picked it up yet.
    const making = inWork.map((r) => ({ ...r, started: jobs.some((j) => j.storyId === r.storyId && j.status !== "QUEUED") }));
    const waiting = open.filter((s) => s.status === "WAITING");
    const failed = await Promise.all(rows.filter((r) => r.storyStatus === "FAILED").map(async (r) => ({ ...r, held: await heldView(ws.id, r.storyId!) })));
    return {
      on,
      autoOn: autoRule?.enabled ?? true, // Auto mode off = no night video, also not from these scripts
      fullOn, // FULL VIDEO SWITCH
      perDay: Number(process.env.AUTO_STORIES_PER_DAY ?? 2),
      waiting: waiting.map((s) => row(s)),
      making,
      github,
      // Needs a look: set aside before it started, or its videos failed.
      problems: [...open.filter((s) => s.status === "PROBLEM").map((s) => row(s)), ...failed],
      used: rows.filter((r) => r.storyStatus !== "FAILED" && !inWork.includes(r)),
      copyList: copyList(waiting, topics.map((t) => ({ topic: t.title, at: t.createdAt })), ideas.map((i) => i.title), learned),
    };
  });

  app.post<{ Body: { text?: string } }>("/scripts/check", async (req) => {
    const ws = await getDefaultWorkspace();
    const { problem, scripts } = await checkBlock(ws.id, String(req.body?.text ?? ""));
    return { problem, scripts };
  });

  app.post<{ Body: { text?: string; ids?: string[]; via?: string } }>("/scripts", async (req, reply) => {
    const ws = await getDefaultWorkspace();
    // Checked again here: what the browser says about its own text is not proof.
    const { problem, scripts, raw } = await checkBlock(ws.id, String(req.body?.text ?? ""));
    if (problem) return reply.code(400).send({ error: problem });
    const wanted = Array.isArray(req.body?.ids) ? req.body.ids : [];
    const good = scripts.filter((s) => s.script && !s.errors.length && wanted.includes(s.id));
    if (!good.length) return reply.code(400).send({ error: "No script was added. Choose at least one script without an error." });
    await prisma.$transaction(
      good.map((s, position) => {
        const data = { topic: s.topic, kind: storedKind(s.script!), data: raw.get(s.id) as Prisma.InputJsonValue, lock: s.script!.lock, status: "WAITING", problem: null };
        return prisma.storedScript.upsert({
          where: { workspaceId_code: { workspaceId: ws.id, code: s.id }, status: { not: "USED" } },
          update: data,
          create: { workspaceId: ws.id, code: s.id, position, ...data },
        });
      }),
    );
    await prisma.auditLog.create({ data: { workspaceId: ws.id, actor: req.body?.via === "script-door" ? "script-door" : "owner", action: "scripts.added", target: good.map((s) => s.id).join(", ").slice(0, 250) } });
    return reply.code(201).send({ added: good.length });
  });

  app.post<{ Body: { on?: boolean } }>("/scripts/switch", async (req, reply) => {
    if (typeof req.body?.on !== "boolean") return reply.code(400).send({ error: "on must be true or false" });
    const ws = await getDefaultWorkspace();
    await setScriptStore(ws.id, req.body.on);
    await prisma.auditLog.create({ data: { workspaceId: ws.id, actor: "owner", action: req.body.on ? "scripts.on" : "scripts.off" } });
    return { on: req.body.on };
  });

  /** Only continues what is in the queue: it adds no new story, so pressing it twice makes nothing extra. */
  app.post("/scripts/start", async (_req, reply) => {
    const ws = await getDefaultWorkspace();
    if (await prisma.budget.findFirst({ where: { workspaceId: ws.id, paused: true } })) {
      return reply.code(409).send({ error: "Automation is paused (kill switch on Costs & limits). Turn it back on first." });
    }
    const key = await githubKey();
    if (key.state === "missing" || key.state === "refused") return reply.code(409).send({ error: "The GitHub key does not work yet. Put the new key on the dashboard host first, then press Start again." });
    try {
      const runs = await latestPipelineRuns();
      if (runs.some((r) => r.status !== "completed")) return reply.code(409).send({ error: "GitHub is already making videos. This one is in the queue." });
      const run = await triggerPipelineRun(undefined, { resume_only: "true" });
      return run.started ? { ok: true } : reply.code(409).send({ error: run.message });
    } catch (err) {
      return reply.code(502).send({ error: `GitHub could not be reached: ${(err as Error).message}` });
    }
  });

  /** Changes a script that is not used yet. False = it is gone, or a run took it a moment ago. */
  async function change(id: string, status: string[], data: Prisma.StoredScriptUpdateManyMutationInput): Promise<boolean> {
    const ws = await getDefaultWorkspace();
    return (await prisma.storedScript.updateMany({ where: { id, workspaceId: ws.id, status: { in: status } }, data })).count === 1;
  }
  const GONE = { error: "This script is not waiting any more. Reload the page." };

  app.post<Id>("/scripts/:id/next", async (req, reply) => ((await change(req.params.id, ["WAITING"], { pinnedAt: new Date() })) ? { ok: true } : reply.code(409).send(GONE)));
  app.post<Id>("/scripts/:id/again", async (req, reply) => ((await change(req.params.id, ["PROBLEM"], { status: "WAITING", problem: null })) ? { ok: true } : reply.code(409).send(GONE)));

  app.delete<Id>("/scripts/:id", async (req, reply) => {
    const ws = await getDefaultWorkspace();
    // A used one stays: its topic must not be written again.
    const gone = await prisma.storedScript.deleteMany({ where: { id: req.params.id, workspaceId: ws.id, status: { not: "USED" } } });
    return gone.count === 1 ? { ok: true } : reply.code(409).send(GONE);
  });

  app.post<Id>("/scripts/:id/make", async (req, reply) => {
    const ws = await getDefaultWorkspace();
    if (await prisma.budget.findFirst({ where: { workspaceId: ws.id, paused: true } })) {
      return reply.code(409).send({ error: "Automation is paused (kill switch on Costs & limits). Turn it back on first." });
    }
    const wanted = await prisma.storedScript.findFirst({ where: { id: req.params.id, workspaceId: ws.id }, select: { kind: true } });
    const full = wanted ? videoOfKind(wanted.kind) === "full" : false;
    const blocked = full ? await fullVideoBlocks(ws.id) : null;
    if (blocked) return reply.code(409).send({ error: blocked });
    let story: Awaited<ReturnType<typeof makeStoryFromScript>>;
    try {
      story = await makeStoryFromScript(ws.id, req.params.id, "owner");
    } catch (err) {
      return reply.code(409).send({ error: (err as Error).message });
    }
    if (!story) return reply.code(409).send(GONE);
    return { storyId: story.id, github: await startStoryRun(full ? "LONG" : "SHORT", req.log) };
  });
}
