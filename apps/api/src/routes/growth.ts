/**
 * The numbered series (Ideas & auto mode), the best posting times, and the rules every video follows.
 * (Until 2026-12-26 they had their own "Growth plan" page.)
 *
 *   GET  /growth   times, rules, series (ticked, next episode, playlist names), big days coming up
 *   POST /growth   { enabled?: boolean, series?: string[] } = save the series settings
 *
 * Settings are AppSetting rows (growth.enabled, growth.series): no new table.
 * Nothing saved = series ON with every series ticked.
 */
import type { FastifyInstance } from "fastify";
import { prisma } from "@dualflow/db";
import {
  DEFAULT_GROWTH_SERIES,
  EXTRA_SLOTS,
  GROWTH_CATEGORY,
  GROWTH_RULES,
  GROWTH_SERIES,
  GROWTH_SERIES_IDS,
  GROWTH_SETTING_KEYS,
  LONG_VIDEO_SLOT,
  PER_APP_TIMES,
  POSTING_TIMES,
  upcomingEvents,
  WEEKLY_CHECKS,
} from "@dualflow/shared";
import { getDefaultWorkspace } from "../workspace";

/** The research doc this page comes from. */
export const GROWTH_DOC_URL = "https://claude.ai/artifact/K9Ppg2PZZiyjLh2E9TzBSk";

async function readSettings(workspaceId: string) {
  const rows = await prisma.appSetting.findMany({ where: { workspaceId, key: { startsWith: "growth." } } });
  const get = (k: string) => rows.find((r) => r.key === k)?.value;
  const saved = get(GROWTH_SETTING_KEYS.series);
  const series = (saved !== undefined ? saved.split(",") : DEFAULT_GROWTH_SERIES).filter((id) => (GROWTH_SERIES_IDS as string[]).includes(id));
  return { enabled: get(GROWTH_SETTING_KEYS.enabled) !== "false", series };
}

async function save(workspaceId: string, key: string, value: string) {
  await prisma.appSetting.upsert({ where: { workspaceId_key: { workspaceId, key } }, update: { value }, create: { workspaceId, key, value } });
}

export async function growthRoutes(app: FastifyInstance) {
  app.get("/growth", async () => {
    const ws = await getDefaultWorkspace();
    const [settings, used, recent] = await Promise.all([
      readSettings(ws.id),
      prisma.topic.groupBy({ by: ["series"], where: { workspaceId: ws.id, category: GROWTH_CATEGORY }, _max: { episode: true, createdAt: true } }),
      prisma.topic.findMany({
        where: { workspaceId: ws.id, category: GROWTH_CATEGORY },
        orderBy: { createdAt: "desc" },
        take: 8,
        select: { id: true, title: true, series: true, episode: true, createdAt: true, stories: { select: { id: true, status: true }, take: 1, orderBy: { createdAt: "desc" } } },
      }),
    ]);
    return {
      ...settings,
      postingTimes: POSTING_TIMES,
      extraSlots: EXTRA_SLOTS,
      longVideo: LONG_VIDEO_SLOT,
      perApp: PER_APP_TIMES,
      rules: GROWTH_RULES,
      weeklyChecks: WEEKLY_CHECKS,
      upcoming: upcomingEvents(new Date(), 0, 30),
      docUrl: GROWTH_DOC_URL,
      allSeries: GROWTH_SERIES.map(({ brief: _brief, ...s }) => {
        const u = used.find((r) => r.series === s.id);
        return { ...s, made: u?._max.episode ?? 0, nextEpisode: (u?._max.episode ?? 0) + 1, lastMadeAt: u?._max.createdAt ?? null };
      }),
      recent: recent.map(({ stories, ...t }) => ({ ...t, storyId: stories[0]?.id ?? null, storyStatus: stories[0]?.status ?? null })),
    };
  });

  app.post<{ Body: { enabled?: boolean; series?: string[] } }>("/growth", async (req, reply) => {
    const ws = await getDefaultWorkspace();
    const body = req.body ?? {};
    if (typeof body.enabled === "boolean") await save(ws.id, GROWTH_SETTING_KEYS.enabled, String(body.enabled));
    if (Array.isArray(body.series)) {
      const series = body.series.filter((id) => (GROWTH_SERIES_IDS as string[]).includes(id));
      if (series.length === 0) return reply.code(400).send({ message: "Tick at least one series (or turn series off)." });
      await save(ws.id, GROWTH_SETTING_KEYS.series, series.join(","));
    }
    await prisma.auditLog.create({ data: { workspaceId: ws.id, actor: "owner", action: "growth.settings", target: JSON.stringify(body).slice(0, 200) } });
    return readSettings(ws.id);
  });
}
