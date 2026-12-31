/**
 * FULL VIDEO: adds ONE 4-5 minute video (wide 16:9, for YouTube) to the queue, in the languages in use (Ideas page).
 * Only when full videos are switched on (packages/queue/src/full-switch.ts; "resume" and "remake" always work).
 * A waiting full video script (Scripts page) goes first: then no AI writes anything. docs/full-video-v3.md
 *
 * Used by the "Pipeline" workflow ("Run workflow" -> "Full video: topic").
 *   FULL_TOPIC      the topic, e.g. "What India and Nepal agreed during PM Balen Shah's visit"
 *                   (notes for the research may follow after "||": "topic || cover the rail links")
 *   FULL_NOTES      optional notes for the research (what to cover)
 *   FULL_SOURCES    optional news sources, one per line: "url | publisher | headline | 2026-11-23"
 *                   (only the url is needed). With sources, the video gets the NEWS look
 *                   (news bar, headline/trip/flag cards, real photos of the leaders) and the
 *                   neutral news rules, like the Nepal News & Politics series.
 *   FULL_LANGUAGES  "ne,en" or "ne", for this video only (empty = the choice on the Ideas page)
 *   FULL_TOPIC=resume  finish a full video whose run was stopped (no new story, no new AI writing)
 *   FULL_TOPIC=remake <story id>  make that story's videos again (Ready page "Remake" button)
 *   FULL_TOPIC=now     the "Generate now" button with "Full video" chosen: your next full video script, otherwise the AI picks a deep Nepal topic.
 *                      Works with Auto mode off and when this week's full video was already made.
 *   FULL_TOPIC=auto    the WEEKLY full video (Thursday night timer, owner's plan 2026-12-07):
 *                      your next full video script. None waits: the AI picks a deep Nepal topic, but never
 *                      while the night videos come from your scripts (Scripts page switched on).
 *                      At most 2 a month, two weeks apart (packages/queue/src/full-schedule.ts). It does nothing
 *                      when Auto mode is off, or when the kill switch is on.
 */
import { prisma, Prisma } from "@dualflow/db";
import { enqueue, FULL_OFF, fullVideosOn, fullVideoWaitsNow, inUse, makeStoryFromScript, nextScript, readLanguages, scriptProblem, scriptStoreOn, videoLanguages } from "@dualflow/queue";
import { JOB_NAMES, POLITICS_CATEGORY } from "@dualflow/shared";
import { AIQuotaError, isPermanentError, RECENT_TOPICS, suggestTopic, topicNotes, type TopicSource } from "@dualflow/ai";
import { applyDashboardAiChoice } from "./ai-choice";
import { personFirstCheck } from "./person-first";
import { retryTemporary } from "./retry";

/** Read "url | publisher | headline | date" lines (only the url is required). Bad lines are skipped. */
export function parseSources(text: string): TopicSource[] {
  const out: TopicSource[] = [];
  for (const line of text.split(/\r?\n|\s*;;\s*/)) {
    const [url = "", publisher = "", title = "", date = ""] = line.split("|").map((p) => p.trim());
    if (!/^https?:\/\/\S+$/i.test(url) || out.some((s) => s.url === url)) continue;
    const host = new URL(url).hostname.replace(/^www\./, "");
    out.push({ url, publisher: publisher || host, title: title || publisher || host, ...(date ? { publishedAt: date } : {}) });
  }
  return out.slice(0, 12);
}

/**
 * "resume": finish a full video whose run was stopped (machine shut down). Its steps are still
 * marked RUNNING by the dead run; give them back to the queue so this run does them (no new AI writing).
 */
async function resume() {
  const stories = await prisma.story.findMany({ where: { format: "LONG", status: "GENERATING" }, select: { id: true } });
  const freed = await prisma.pipelineJob.updateMany({
    where: { status: "RUNNING", storyId: { in: stories.map((s) => s.id) } },
    data: { status: "QUEUED", lockedUntil: null },
  });
  console.log(`Resume: ${freed.count} stopped full-video step(s) will run again now.`);
  await prisma.$disconnect();
}

/**
 * "remake <story id>" (the Remake button on the Ready page): make that story's videos again with
 * the same script and voice. Pictures are searched again: your "My pictures" first. No AI writing.
 */
async function remake(storyId: string) {
  const story = await prisma.story.findUnique({ where: { id: storyId }, include: { variants: { include: { voiceovers: { take: 1 } } } } });
  if (!story) throw new Error(`Remake: story ${storyId} was not found.`);
  // English on hold: only the Nepali video is made again.
  const variants = inUse(story.variants.filter((v) => v.voiceovers.length > 0), await videoLanguages(story.workspaceId));
  if (variants.length === 0) throw new Error("Remake: this story has no voice yet, so there is nothing to remake.");
  // Old render steps out, so the same steps can be queued again.
  await prisma.pipelineJob.deleteMany({ where: { storyId, step: JOB_NAMES.render } });
  await prisma.story.update({ where: { id: storyId }, data: { status: "GENERATING", lastError: null } });
  for (const v of variants) {
    await prisma.variant.update({ where: { id: v.id }, data: { status: "GENERATING" } });
    await enqueue(JOB_NAMES.render, { storyId, variantId: v.id, run: story.run });
  }
  console.log(`Remake: ${variants.length} video(s) of story ${storyId} will be made again (same script and voice).`);
  await prisma.$disconnect();
}

/** Automatic full videos started in the last 3 days: one failed try gets one retry. */
export const MAX_TRIES = 2;

/** Extra instructions for the AI when it picks the weekly full video's topic. */
export const WEEKLY_FULL_BRIEF =
  "This topic is for a FULL VIDEO: a 4-5 minute YouTube documentary in 4-6 chapters. " +
  "Pick a Nepal topic with enough real depth and story for that " +
  "(history, people, places, how something works), not a single quick fact. " +
  "If the topic is about one person, pick a well-known person whose English Wikipedia page has a photo " +
  "(a full video about a person is only made when real photos of them exist).";

/** A story that is already made (from a script), or a topic for the AI writer, or nothing to do. */
type Picked = { storyId: string } | { title: string; notes: string } | null;

/** The story of the next full video script. Null = none waits. A script that cannot be used is set aside with the reason. */
async function fromStore(workspaceId: string): Promise<string | null> {
  for (;;) {
    const row = await nextScript(workspaceId, "full");
    if (!row) return null;
    try {
      const story = await makeStoryFromScript(workspaceId, row.id);
      if (!story) continue; // another run took it a moment ago
      console.log(`Full video from your script: "${story.title}"`);
      return story.id;
    } catch (err) {
      if (!/lock does not fit/.test((err as Error).message)) throw err; // a slow database: the script stays in the list
      await scriptProblem(row.id, (err as Error).message);
      console.log(`::warning title=Script set aside::"${row.topic}": ${(err as Error).message}`);
    }
  }
}

/**
 * "auto": the weekly full video. Returns the topic title (and notes), or null when nothing should be made.
 */
async function weeklyTopic(workspaceId: string): Promise<Picked> {
  const rule = await prisma.automationRule.findFirst({ where: { workspaceId, channelId: null } });
  if (rule && !rule.enabled) {
    console.log("Auto mode is OFF (Ideas page): no weekly full video.");
    return null;
  }
  if (await prisma.budget.findFirst({ where: { workspaceId, paused: true } })) {
    console.log("Automation is paused (kill switch on the Costs page): no weekly full video.");
    return null;
  }
  // GitHub's timer and the dashboard's Friday backup can both fire: at most 2 full videos a month, two weeks apart.
  // A full video that FAILED this week (18 Dec: its research stopped) gets ONE more try with a new topic.
  const since = new Date(Date.now() - 3 * 24 * 60 * 60_000);
  const [waits, made] = await Promise.all([
    fullVideoWaitsNow(workspaceId),
    prisma.auditLog.count({ where: { workspaceId, action: "full.weekly_made", createdAt: { gte: since } } }),
  ]);
  if (waits || made >= MAX_TRIES) {
    console.log(
      waits
        ? `No automatic full video now: ${waits}. Nothing to add.`
        : "This week's full video failed twice already (see its reason on the Content page). Nothing to add.",
    );
    return null;
  }
  if (made > 0) console.log("This week's full video failed: trying once more with a new topic.");
  const storyId = await fromStore(workspaceId);
  if (storyId) return { storyId };
  if (await scriptStoreOn(workspaceId)) {
    console.log("No full video script is waiting (Scripts page). The AI does not fill the gap while your scripts are on.");
    return null;
  }
  return pickFullTopic(workspaceId);
}

/** "now" (the Generate now button): a topic for one full video, or null when one is being made already. */
async function topicNow(workspaceId: string): Promise<Picked> {
  if (await prisma.budget.findFirst({ where: { workspaceId, paused: true } })) {
    console.log("Automation is paused (kill switch on the Costs page): no full video.");
    return null;
  }
  if (await prisma.story.count({ where: { workspaceId, format: "LONG", status: "GENERATING" } })) {
    console.log("A full video is already being made: this run finishes that one and adds no new one.");
    return null;
  }
  const storyId = await fromStore(workspaceId);
  return storyId ? { storyId } : pickFullTopic(workspaceId);
}

/** The AI picks a topic that is deep enough for a full video and was not used before. */
async function pickFullTopic(workspaceId: string): Promise<{ title: string; notes: string }> {
  await applyDashboardAiChoice(); // Claude or Gemini, chosen on the dashboard
  const recent = await prisma.topic.findMany({
    where: { workspaceId, source: { not: "UPLOAD" } },
    orderBy: { createdAt: "desc" },
    take: RECENT_TOPICS,
    select: { title: true, createdAt: true },
  });
  const brand = await prisma.brandProfile.findUnique({ where: { workspaceId } });
  // The topic pick runs here, not in the queue, so nothing else retries it: a short "busy" from
  // the AI (Gemini HTTP 503 on 2026-12-10) used to lose the whole week's full video.
  const { idea, costs } = await retryTemporary(
    () =>
      suggestTopic({
        recentTitles: recent.slice(0, 60).map((t) => t.title),
        recent,
        niche: process.env.AUTO_TOPIC_NICHE || brand?.niche || undefined,
        extra: WEEKLY_FULL_BRIEF,
        hasPersonPhotos: personFirstCheck(),
      }),
    { label: "Full video topic", isPermanent: (err) => isPermanentError(err) || err instanceof AIQuotaError },
  );
  if (costs.length) await prisma.costEvent.createMany({ data: costs.map((c) => ({ workspaceId, ...c })) });
  return { title: idea.title, notes: topicNotes(idea) };
}

async function main() {
  const command = (process.env.FULL_TOPIC ?? "").trim();
  if (command.toLowerCase() === "resume") return resume();
  const remakeId = /^remake\s+([a-z0-9]{10,40})$/i.exec(command)?.[1];
  if (remakeId) return remake(remakeId);
  const owner = await prisma.workspace.findUnique({ where: { slug: "default" }, select: { id: true } });
  if (!owner || !(await fullVideosOn(owner.id))) {
    console.log(`::warning title=No full video::${FULL_OFF}`);
    return prisma.$disconnect();
  }
  const weekly = command.toLowerCase() === "auto";
  if (weekly || command.toLowerCase() === "now") {
    const ws = await prisma.workspace.upsert({ where: { slug: "default" }, update: {}, create: { slug: "default", name: "DualFlow" } });
    const picked = weekly ? await weeklyTopic(ws.id) : await topicNow(ws.id);
    if (!picked) return prisma.$disconnect();
    if ("storyId" in picked) {
      if (weekly) await prisma.auditLog.create({ data: { workspaceId: ws.id, actor: "worker", action: "full.weekly_made", target: picked.storyId } });
      return prisma.$disconnect();
    }
    console.log(`${weekly ? "Weekly full" : "Full"} video topic: "${picked.title}"`);
    process.env.FULL_TOPIC = picked.notes ? `${picked.title} || ${picked.notes}` : picked.title;
    if (weekly) process.env.FULL_WEEKLY = "true";
  }
  // "topic || notes": the GitHub form has one box, so notes can follow the topic after "||".
  const [rawTitle = "", ...noteParts] = (process.env.FULL_TOPIC ?? "").split("||");
  const title = rawTitle.trim();
  if (!title) throw new Error("Write the full video's topic in the FULL_TOPIC box.");
  const notes = [noteParts.join("||"), process.env.FULL_NOTES ?? ""].map((n) => n.trim()).filter(Boolean).join("\n");
  const sources = parseSources(process.env.FULL_SOURCES ?? "");
  const workspace = await prisma.workspace.upsert({
    where: { slug: "default" },
    update: {},
    create: { slug: "default", name: "DualFlow" },
  });
  const languages = readLanguages(process.env.FULL_LANGUAGES) ?? (await videoLanguages(workspace.id));
  const topic = await prisma.topic.create({
    data: {
      workspaceId: workspace.id,
      title: title.slice(0, 200),
      notes: notes || null,
      source: "MANUAL",
      status: "USED",
      // News sources given: news look + neutral rules + at least 3 sources (Nepal News & Politics rules).
      ...(sources.length
        ? { category: POLITICS_CATEGORY, series: "news-explained", sources: sources as unknown as Prisma.InputJsonValue }
        : {}),
    },
  });
  const story = await prisma.story.create({
    data: {
      workspaceId: workspace.id,
      topicId: topic.id,
      format: "LONG",
      status: "GENERATING",
      variants: { create: languages.map((language) => ({ language })) },
    },
  });
  if (process.env.FULL_WEEKLY === "true") {
    await prisma.auditLog.create({ data: { workspaceId: workspace.id, actor: "worker", action: "full.weekly_made", target: story.id } });
  }
  await enqueue(JOB_NAMES.research, { storyId: story.id, run: story.run });
  console.log(`Full video added: "${title}" (${languages.join(" + ")}, ${sources.length} news sources) story=${story.id}`);
  await prisma.$disconnect();
}

// Only run when started as a program (the tests import the helpers above).
if (process.argv[1]?.endsWith("full-video.ts")) {
  main().catch(async (err) => {
    console.error(err);
    await prisma.$disconnect();
    process.exit(1);
  });
}
