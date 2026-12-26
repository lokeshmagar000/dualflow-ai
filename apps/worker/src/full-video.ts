/**
 * FULL VIDEO: adds ONE 4-5 minute video (wide 16:9, for YouTube) to the queue, in Nepali and English.
 * After the full video is made, the render step also cuts 2-3 shorts out of it (no extra AI cost).
 *
 * Used by the "Pipeline" workflow ("Run workflow" -> "Full video: topic").
 *   FULL_TOPIC      the topic, e.g. "What India and Nepal agreed during PM Balen Shah's visit"
 *                   (notes for the research may follow after "||": "topic || cover the rail links")
 *   FULL_NOTES      optional notes for the research (what to cover)
 *   FULL_SOURCES    optional news sources, one per line: "url | publisher | headline | 2026-11-23"
 *                   (only the url is needed). With sources, the video gets the NEWS look
 *                   (news bar, headline/trip/flag cards, real photos of the leaders) and the
 *                   neutral news rules, like the Nepal News & Politics series.
 *   FULL_LANGUAGES  "ne,en" (default), or "ne" for Nepali only
 *   FULL_TOPIC=resume  finish a full video whose run was stopped (no new story, no new AI writing)
 *   FULL_TOPIC=remake <story id>  make that story's videos again (Ready page "Remake" button)
 *   FULL_TOPIC=now     the "Generate now" button with "Full video" chosen: the AI picks a deep Nepal topic.
 *                      Works with Auto mode off and when this week's full video was already made.
 *   FULL_TOPIC=auto    the WEEKLY full video (Thursday night timer, owner's plan 2026-12-07):
 *                      your oldest waiting idea, otherwise the AI picks a deep Nepal topic.
 *                      It does nothing when a full video was already made in the last 3 days,
 *                      when Auto mode is off, or when the kill switch is on.
 */
import { prisma, Prisma } from "@dualflow/db";
import { enqueue } from "@dualflow/queue";
import { JOB_NAMES, LANGUAGES, POLITICS_CATEGORY, type Language } from "@dualflow/shared";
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

/** "ne,en" -> ["ne", "en"]; anything unknown is ignored; nothing valid = both. */
export function parseLanguages(text: string | undefined): Language[] {
  const picked = (text ?? "").split(/[\s,]+/).filter((l): l is Language => (LANGUAGES as readonly string[]).includes(l));
  return picked.length ? [...new Set(picked)] : [...LANGUAGES];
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
  const variants = story.variants.filter((v) => v.voiceovers.length > 0);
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

/**
 * May the weekly full video start? `alive` = full videos of the last 3 days that did not fail,
 * `tries` = weekly full videos started in the last 3 days. One failed try gets one retry.
 */
export function weeklyMayStart(alive: number, tries: number): boolean {
  return alive === 0 && tries < 2;
}

/** Extra instructions for the AI when it picks the weekly full video's topic. */
export const WEEKLY_FULL_BRIEF =
  "This topic is for the WEEKLY FULL VIDEO: a 4-5 minute YouTube documentary in 4-6 chapters, " +
  "and 2-3 shorts are cut from it. Pick a Nepal topic with enough real depth and story for that " +
  "(history, people, places, how something works), not a single quick fact. " +
  "If the topic is about one person, pick a well-known person whose English Wikipedia page has a photo " +
  "(a full video about a person is only made when real photos of them exist).";

/**
 * "auto": the weekly full video. Returns the topic title (and notes), or null when nothing should be made.
 */
async function weeklyTopic(workspaceId: string): Promise<{ title: string; notes: string } | null> {
  const rule = await prisma.automationRule.findFirst({ where: { workspaceId, channelId: null } });
  if (rule && !rule.enabled) {
    console.log("Auto mode is OFF (Ideas page): no weekly full video.");
    return null;
  }
  if (await prisma.budget.findFirst({ where: { workspaceId, paused: true } })) {
    console.log("Automation is paused (kill switch on the Costs page): no weekly full video.");
    return null;
  }
  // GitHub's timer and the dashboard's Friday backup can both fire: only one full video a week.
  // A full video that FAILED this week (18 Dec: its research stopped) gets ONE more try with a new topic.
  const since = new Date(Date.now() - 3 * 24 * 60 * 60_000);
  const [recentFull, made] = await Promise.all([
    prisma.story.count({ where: { workspaceId, format: "LONG", createdAt: { gte: since }, status: { not: "FAILED" } } }),
    prisma.auditLog.count({ where: { workspaceId, action: "full.weekly_made", createdAt: { gte: since } } }),
  ]);
  if (!weeklyMayStart(recentFull, made)) {
    console.log(
      recentFull > 0
        ? "This week's full video was already made or is being made (last 3 days). Nothing to add."
        : "This week's full video failed twice already (see its reason on the Content page). Nothing to add.",
    );
    return null;
  }
  if (made > 0) console.log("This week's full video failed: trying once more with a new topic.");
  return pickFullTopic(workspaceId);
}

/** "now" (the Generate now button): a topic for one full video, or null when one is being made already. */
async function topicNow(workspaceId: string): Promise<{ title: string; notes: string } | null> {
  if (await prisma.budget.findFirst({ where: { workspaceId, paused: true } })) {
    console.log("Automation is paused (kill switch on the Costs page): no full video.");
    return null;
  }
  if (await prisma.story.count({ where: { workspaceId, format: "LONG", status: "GENERATING" } })) {
    console.log("A full video is already being made: this run finishes that one and adds no new one.");
    return null;
  }
  return pickFullTopic(workspaceId);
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
  const weekly = command.toLowerCase() === "auto";
  if (weekly || command.toLowerCase() === "now") {
    const ws = await prisma.workspace.upsert({ where: { slug: "default" }, update: {}, create: { slug: "default", name: "DualFlow" } });
    const picked = weekly ? await weeklyTopic(ws.id) : await topicNow(ws.id);
    if (!picked) return prisma.$disconnect();
    console.log(`${weekly ? "Weekly full" : "Full"} video topic: "${picked.title}"`);
    process.env.FULL_TOPIC = picked.notes ? `${picked.title} || ${picked.notes}` : picked.title;
    if (weekly) process.env.FULL_WEEKLY = "true";
  }
  const remakeId = /^remake\s+([a-z0-9]{10,40})$/i.exec(command)?.[1];
  if (remakeId) return remake(remakeId);
  // "topic || notes": the GitHub form has one box, so notes can follow the topic after "||".
  const [rawTitle = "", ...noteParts] = (process.env.FULL_TOPIC ?? "").split("||");
  const title = rawTitle.trim();
  if (!title) throw new Error("Write the full video's topic in the FULL_TOPIC box.");
  const notes = [noteParts.join("||"), process.env.FULL_NOTES ?? ""].map((n) => n.trim()).filter(Boolean).join("\n");
  const sources = parseSources(process.env.FULL_SOURCES ?? "");
  const languages = parseLanguages(process.env.FULL_LANGUAGES);
  const workspace = await prisma.workspace.upsert({
    where: { slug: "default" },
    update: {},
    create: { slug: "default", name: "DualFlow" },
  });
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
