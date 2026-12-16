/**
 * Adds ONE practice story (Nepali + English) to the queue, so a pipeline
 * run has something to make. Used by the "Pipeline" workflow when you tick
 * "Add a practice story first". Safe to run on an empty database.
 *
 * With DEMO_TOPIC (your own idea from "Run workflow" or the Mac app) it keeps the daily limit
 * (AUTO_STORIES_PER_DAY, default 2, owner's rule 2026-12-07): when today is already full, the
 * idea is saved as a waiting idea instead, and the next night run makes it first.
 */
import { prisma, recordStoryMade, shortStoriesMadeSince } from "@dualflow/db";
import { startOfLocalDay } from "./auto-ideas";
import { enqueue } from "@dualflow/queue";
import { JOB_NAMES, LANGUAGES } from "@dualflow/shared";

async function main() {
  // "Topic || notes": the notes (e.g. the exact lines the owner approved) go to the research, which plans the scenes from them.
  const [rawTitle, ...noteParts] = (process.env.DEMO_TOPIC || "Three amazing facts about Mount Everest").split("||");
  const title = (rawTitle ?? "").trim() || "Three amazing facts about Mount Everest";
  const notes = noteParts.join("||").trim() || null;
  const workspace = await prisma.workspace.upsert({
    where: { slug: "default" },
    update: {},
    create: { slug: "default", name: "DualFlow" },
  });
  await prisma.budget.upsert({
    where: { workspaceId_period: { workspaceId: workspace.id, period: "DAILY" } },
    update: {},
    create: { workspaceId: workspace.id, period: "DAILY", capUsd: 5 },
  });
  const perDay = Number(process.env.AUTO_STORIES_PER_DAY ?? 2);
  if (process.env.DEMO_TOPIC && perDay > 0) {
    const today = await shortStoriesMadeSince(workspace.id, startOfLocalDay(process.env.AUTO_TIMEZONE || "Asia/Kathmandu"));
    if (today >= perDay) {
      await prisma.topic.create({ data: { workspaceId: workspace.id, title: title.slice(0, 200), notes, source: "MANUAL", status: "NEW" } });
      console.log(
        `::warning title=Saved for tonight::Today already has ${today} of ${perDay} videos (the daily limit). ` +
          `"${title}" is saved as a waiting idea; tonight's first run makes it.`,
      );
      await prisma.$disconnect();
      return;
    }
  }
  const topic = await prisma.topic.create({ data: { workspaceId: workspace.id, title, notes, source: "MANUAL", status: "USED" } });
  const story = await prisma.story.create({
    data: {
      workspaceId: workspace.id,
      topicId: topic.id,
      format: "SHORT",
      status: "GENERATING",
      variants: { create: LANGUAGES.map((language) => ({ language })) },
    },
  });
  await recordStoryMade(workspace.id, story.id);
  await enqueue(JOB_NAMES.research, { storyId: story.id, run: story.run });
  console.log(`Practice story added: "${title}" (${story.id})`);
  await prisma.$disconnect();
}

main().catch(async (err) => {
  console.error(err);
  await prisma.$disconnect();
  process.exit(1);
});
