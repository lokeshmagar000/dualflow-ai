/**
 * AUTOMATIC VIDEOS: adds the next story to the queue by itself.
 *
 * The "Pipeline" workflow runs this before it makes the videos
 * (`pnpm --filter @dualflow/worker auto-ideas`). It adds at most
 * AUTO_STORIES_PER_RUN stories (default 1), and stops when today already has
 * AUTO_STORIES_PER_DAY stories (default 2; 0 turns automatic videos off).
 * "Today" is the day in Nepal (AUTO_TIMEZONE, default Asia/Kathmandu).
 *
 * Where the topic comes from:
 *   1. your own ideas on the "Ideas & auto mode" page that are not made yet (oldest first),
 *   2. otherwise the AI Content Director picks a new topic (packages/ai/src/topic.ts).
 *      With series on (Growth plan page) it is the next numbered episode of a series,
 *      e.g. "Nepal Fact #12" (growth-topic.ts); big days coming up are mentioned too.
 *      TOPIC TEST: every second one comes from a list of 10 topics with a new angle, until the
 *      list is used up (packages/ai/src/topic-test.ts).
 *
 * SCRIPT STORE on (dashboard, Scripts page): none of the above. The stories come only from the pasted scripts.
 *
 * Auto mode switch (dashboard, Ideas page): when you turn it OFF, scheduled runs add nothing.
 * The "Generate now" button sets AUTO_FORCE=true: it adds one story even when Auto mode
 * is off or it is not a night slot. It still keeps the daily limit (owner's rule 2026-12-07:
 * never more than AUTO_STORIES_PER_DAY a day, Generate now included).
 * Deleted stories still count (see packages/db/src/daily-count.ts), so Delete never makes room
 * for an extra video.
 *
 * Scheduled runs pass AUTO_SLOT: "1" for the 1:05 AM run, "2" for the 1:35 AM run and the
 * 2:05 / 2:35 AM backups. A run fills today up to its slot number: a backup run adds a story
 * only when an earlier run did not, and when BOTH were skipped, the slot-2 run adds both
 * (AUTO_STORIES_PER_RUN only limits runs without a slot).
 *
 * Nepal Politics series (Ideas page): when it is on, the day's LAST video(s) are politics
 * videos (politics.perDay, default 1 of the 2). "Generate politics video now" passes
 * POLITICS_SERIES (a series id or "auto") and always makes a politics video.
 *
 * It waits (adds nothing) while another story is still being made (not counting a story that
 * is only RESTING because the AI was busy, see resume.ts), while the
 * kill switch is on, or when today's free Gemini requests would not be enough
 * for a whole story. Then the next run tries again.
 * A story that says "being made" but has no step left in the queue is stuck
 * (it can never finish): it is marked as failed so it stops blocking new videos.
 */
import { prisma, recordStoryMade, shortStoriesMadeSince } from "@dualflow/db";
import { enqueue, isResting, makeStoryFromScript, nextScript, openScript, scriptProblem, scriptStoreOn, videoLanguages, waitingScripts } from "@dualflow/queue";
import { GEMINI_REQUESTS_PER_STORY, GROWTH_CATEGORY, JOB_NAMES, onSubjectOn } from "@dualflow/shared";
import { stockProvider } from "@dualflow/video";
import { aiProvider, currentQuotaDayStart, firstUsable, geminiCounted, nextQuotaReset, RECENT_TOPICS, suggestTopic, testTopicsForTurn, topicNotes, turnTitles } from "@dualflow/ai";
import { calendarNote, growthSettings, nextSeriesEpisode, WORLD_SERIES } from "./growth-topic";
import { geminiDailyLimit } from "./budget";
import { createPoliticsTopic, isPoliticsTurn, politicsSettings } from "./politics-topic";
import { applyDashboardAiChoice } from "./ai-choice";
import { personFirstCheck } from "./person-first";
import { subjectPictureCheck, subjectPictureProblem } from "./subject-pictures";
import { topicNumberCheck } from "./topic-numbers";

/** Midnight of today in the given time zone, as a UTC Date. */
export function startOfLocalDay(timeZone: string, now = new Date()): Date {
  // Find how far the zone is from UTC right now (Nepal: +5:45), then go back to its midnight.
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(now);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const localAsUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
  const offsetMs = localAsUtc - Math.floor(now.getTime() / 1000) * 1000;
  const localMidnightAsUtc = Date.UTC(get("year"), get("month") - 1, get("day"));
  return new Date(localMidnightAsUtc - offsetMs);
}

/**
 * SCRIPT STORE: adds up to `room` stories from the waiting scripts. The AI never fills an empty store: no script = no short.
 * A script whose subject has too few free photos is set aside with the reason, and the next one is tried.
 * Returns how many were added.
 */
export async function addFromStore(workspaceId: string, room: number, pictureProblem: typeof subjectPictureProblem | null = onSubjectOn() && stockProvider() ? subjectPictureProblem : null): Promise<number> {
  let added = 0;
  while (added < room) {
    const row = await nextScript(workspaceId);
    if (!row) break;
    let problem = "";
    try {
      const script = openScript(row);
      problem = (await pictureProblem?.({ title: script.topic, subject: script.subject })) ?? "";
      if (problem) problem = `The free photo sites have too few pictures: this script ${problem}.`;
    } catch (err) {
      problem = (err as Error).message;
    }
    if (problem) {
      await scriptProblem(row.id, problem);
      console.log(`::warning title=Script set aside::"${row.topic}": ${problem}`);
      continue;
    }
    const story = await makeStoryFromScript(workspaceId, row.id);
    if (!story) continue; // another run took it a moment ago
    added++;
    console.log(`Automatic story added: "${story.title}" (from your scripts)`);
  }
  const left = await waitingScripts(workspaceId);
  if (added < room) console.log(`::warning title=No script left::${added} of ${room} videos started. Your script list is empty: add new scripts on the Scripts page.`);
  else console.log(`${left} script(s) still waiting.`);
  return added;
}

/**
 * How many stories this run may add.
 * `slot` (from AUTO_SLOT) caps the day's total for this run: slot 1 = only the day's first video.
 */
export function roomForRun(opts: { force: boolean; perDay: number; perRun: number; today: number; slot?: number }): number {
  // Generate now: one story, but never past the day's limit.
  if (opts.force) return opts.today < Math.max(opts.perDay, 0) ? 1 : 0;
  if (opts.slot && opts.slot > 0) {
    // Night run: make EVERY video still missing up to this slot, in this one run.
    // Why: GitHub often skips the 1:05 AM run, and the backup timer only starts a new run when
    // someone opens /healthz. On 2026-12-10 one backup run made video 1 at 2:35 AM, nothing
    // pinged again before 6 AM, and video 2 was never made. Now that run makes both.
    // The day's limit (perDay) still holds: this never makes a 3rd video.
    return Math.max(0, Math.min(opts.perDay, opts.slot) - opts.today);
  }
  return Math.max(0, Math.min(opts.perRun, opts.perDay - opts.today));
}

async function main() {
  await applyDashboardAiChoice(); // Claude or Gemini, chosen on the dashboard
  const force = process.env.AUTO_FORCE === "true"; // the "Generate now" button
  const perDay = Number(process.env.AUTO_STORIES_PER_DAY ?? 2);
  const perRun = Math.max(1, Number(process.env.AUTO_STORIES_PER_RUN ?? 1));
  const timeZone = process.env.AUTO_TIMEZONE || "Asia/Kathmandu";
  if (!(perDay > 0) && !force) {
    console.log("Automatic videos are off (AUTO_STORIES_PER_DAY=0).");
    return;
  }

  const workspace = await prisma.workspace.upsert({
    where: { slug: "default" },
    update: {},
    create: { slug: "default", name: "DualFlow" },
  });

  // The Auto mode switch is saved as an "automation rule" without a channel. No rule yet = on.
  const autoRule = await prisma.automationRule.findFirst({ where: { workspaceId: workspace.id, channelId: null } });
  if (autoRule && !autoRule.enabled && !force) {
    console.log("Auto mode is OFF (Ideas page). No new story added. Press Generate now for one anyway.");
    return;
  }

  if (await prisma.budget.findFirst({ where: { workspaceId: workspace.id, paused: true } })) {
    console.log("Automation is paused (kill switch on the Costs page). No new story added.");
    return;
  }

  // Bulk uploads (your own finished videos) are stories too, but they are not counted.
  const made = { workspaceId: workspace.id, topic: { source: { not: "UPLOAD" as const } } };
  const generating = await prisma.story.findMany({ where: { ...made, status: "GENERATING" }, select: { id: true, run: true, format: true } });
  let busy = 0;
  let waitingUntil: Date | null = null;
  for (const s of generating) {
    const next = await prisma.pipelineJob.findFirst({
      where: { storyId: s.id, run: s.run, status: { in: ["QUEUED", "RUNNING"] } },
      orderBy: { runAfter: "asc" },
      select: { runAfter: true, lastError: true },
    });
    if (!next) {
      // Nothing left in the queue for it: it can never finish. Stop it blocking new videos.
      await prisma.story.update({
        where: { id: s.id },
        data: { status: "FAILED", lastError: "Stopped: no step was left to run. Press Retry on the story to make it again." },
      });
      await prisma.variant.updateMany({ where: { storyId: s.id, status: "GENERATING" }, data: { status: "FAILED" } });
      console.log(`Story ${s.id} was stuck (no step left in the queue). Marked as failed.`);
      continue;
    }
    // A full video is made in its own run, so it never stops the two shorts of the night.
    if (s.format === "LONG") {
      console.log(`Full video ${s.id} is still being made in its own run. Not waiting for it.`);
      continue;
    }
    // Resting because the AI was busy (resume.ts): it continues by itself later,
    // so it does not stop the night's other video from being added.
    if (isResting(next.lastError)) {
      console.log(`Story ${s.id} is resting (the AI was busy) until ${next.runAfter.toISOString()} (UTC). Not waiting for it.`);
      continue;
    }
    busy++;
    if (next.runAfter > new Date() && (!waitingUntil || next.runAfter > waitingUntil)) waitingUntil = next.runAfter;
  }
  if (busy > 0) {
    const why = waitingUntil
      ? ` It waits for the free Gemini limit until ${waitingUntil.toISOString()} (UTC).`
      : "";
    console.log(`${busy} story(s) still being made.${why} The new one waits for the next run.`);
    return;
  }

  // Counts deleted stories too, so pressing Delete never makes room for an extra video.
  const today = await shortStoriesMadeSince(workspace.id, startOfLocalDay(timeZone));
  const slot = Number(process.env.AUTO_SLOT || 0) || undefined;
  const room = roomForRun({ force, perDay, perRun, today, slot });
  if (room <= 0) {
    if (force) {
      // "Generate now" was pressed but today is full: say it clearly (the dashboard checks this too).
      console.log(`::warning title=No video made::Today already has ${today} of ${perDay} videos (the daily limit). The next one is made tonight.`);
      return;
    }
    console.log(
      slot && slot < perDay && today >= slot
        ? `Today already has ${today} automatic story(s); this run was for video ${slot}. Nothing to add.`
        : `Today already has ${today} of ${perDay} automatic stories. Next one tomorrow.`,
    );
    return;
  }

  const politicsWanted = (process.env.POLITICS_SERIES ?? "").trim(); // "Generate politics video now"
  // SCRIPT STORE (Scripts page): when it is on, the stories come only from the scripts the owner approved.
  if (!politicsWanted && (await scriptStoreOn(workspace.id))) {
    await addFromStore(workspace.id, room);
    return;
  }

  const politics = await politicsSettings(workspace.id);

  for (let i = 0; i < room; i++) {
    const politicsTurn =
      Boolean(politicsWanted) ||
      (!force && politics.enabled && isPoliticsTurn({ videoNumber: today + i + 1, perDay, politicsPerDay: politics.perDay }));

    // 1. Your own ideas that are not made yet (not for "Generate politics video now").
    let topic = politicsWanted
      ? null
      : await prisma.topic.findFirst({
          where: { workspaceId: workspace.id, status: { in: ["NEW", "ACCEPTED"] }, source: { not: "UPLOAD" } },
          orderBy: { createdAt: "asc" },
        });

    if (!topic && aiProvider() === "gemini") {
      const used = await prisma.costEvent.aggregate({
        _sum: { units: true },
        where: { workspaceId: workspace.id, provider: geminiCounted(), createdAt: { gte: currentQuotaDayStart() } },
      });
      if ((used._sum.units ?? 0) + GEMINI_REQUESTS_PER_STORY > geminiDailyLimit()) {
        const resetAt = nextQuotaReset().toLocaleTimeString("en-US", { timeZone, hour: "numeric", minute: "2-digit" });
        const msg =
          `No video made: the free Gemini requests for today are used up (${used._sum.units ?? 0} of ${geminiDailyLimit()}). ` +
          `They reset at ${resetAt} (${timeZone}). To make a video now, choose Claude in Settings > AI for writing.`;
        if (force) {
          // "Generate now" was pressed: make the run RED so it does not look like it worked.
          console.log(`::error title=No video made::${msg}`);
          process.exitCode = 1;
        } else {
          console.log(msg);
        }
        return;
      }
    }

    // 2. A Nepal Politics video, when it is its turn (or you asked for one).
    if (!topic && politicsTurn) {
      topic = await createPoliticsTopic(workspace.id, politics, politicsWanted || undefined);
      if (!topic && politicsWanted) {
        console.log("No politics topic could be made now (see the lines above). Nothing added.");
        return;
      }
    }

    // 3. Otherwise the AI picks one.
    if (!topic) {
      const recent = await prisma.topic.findMany({
        where: { workspaceId: workspace.id, source: { not: "UPLOAD" } },
        orderBy: { createdAt: "desc" },
        take: RECENT_TOPICS,
        select: { title: true, createdAt: true, source: true, category: true, stories: { select: { format: true, status: true } } },
      });
      const numberProblem = topicNumberCheck();
      const pictureProblem = subjectPictureCheck();
      // TOPIC TEST: only the shorts the system picked by itself take turns.
      const testTopic = await firstUsable(testTopicsForTurn(turnTitles(recent), recent), [numberProblem, pictureProblem]);
      const growth = await growthSettings(workspace.id);
      // A test topic is a "Nepal Fact" episode, so its title looks like the other videos' titles.
      const settings = testTopic ? { ...growth, series: growth.series.filter((id) => id === "nepal-fact") } : growth;
      const brand = await prisma.brandProfile.findUnique({ where: { workspaceId: workspace.id } });
      const pick = await nextSeriesEpisode(workspace.id, settings);
      if (testTopic) console.log(`[topic test] New angle: "${testTopic.title}".`);
      const { idea, costs } = testTopic ? { idea: testTopic, costs: [] } : await suggestTopic({
        recentTitles: recent.slice(0, 60).map((t) => t.title),
        recent,
        niche: process.env.AUTO_TOPIC_NICHE || brand?.niche || undefined,
        series: pick ? { name: pick.series.nameEn, episode: pick.episode, brief: pick.series.brief } : undefined,
        // World Mystery and Festival Facts may be about the world; every other video follows the weekly limit.
        worldAllowed: pick?.series.id === WORLD_SERIES || Boolean(pick?.series.calendar),
        extra: [calendarNote(), pick?.note].filter(Boolean).join("\n"),
        hasPersonPhotos: personFirstCheck(),
        numberProblem,
        pictureProblem,
      });
      topic = await prisma.topic.create({
        data: {
          workspaceId: workspace.id,
          title: idea.title.slice(0, 200),
          notes: topicNotes(idea),
          source: "DIRECTOR",
          ...(pick ? { category: GROWTH_CATEGORY, series: pick.series.id, episode: pick.episode } : {}),
        },
      });
      if (costs.length) {
        await prisma.costEvent.createMany({ data: costs.map((c) => ({ workspaceId: workspace.id, ...c })) });
      }
    }

    const story = await prisma.story.create({
      data: {
        workspaceId: workspace.id,
        topicId: topic.id,
        format: "SHORT",
        status: "GENERATING",
        variants: { create: (await videoLanguages(workspace.id)).map((language) => ({ language })) },
      },
    });
    await prisma.topic.update({ where: { id: topic.id }, data: { status: "USED" } });
    await recordStoryMade(workspace.id, story.id);
    await enqueue(JOB_NAMES.research, { storyId: story.id, run: story.run });
    const from =
      topic.category === "politics"
        ? `Nepal Politics: ${topic.series}`
        : topic.category === GROWTH_CATEGORY
          ? `series ${topic.series} #${topic.episode}`
          : topic.source === "DIRECTOR" ? "picked by AI" : "from your ideas";
    console.log(`Automatic story added: "${topic.title}" (${from})`);
  }
}

// Only run when started as a script (the tests import startOfLocalDay).
if (process.argv[1]?.endsWith("auto-ideas.ts")) {
  main()
    .catch((err) => {
      // A problem here must never stop the videos already in the queue.
      console.error(`Could not add an automatic story: ${(err as Error).message}`);
    })
    .finally(() => prisma.$disconnect());
}
