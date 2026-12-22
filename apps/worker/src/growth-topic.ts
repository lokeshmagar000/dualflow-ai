/**
 * GROWTH SERIES: picks the series and episode number of the next AI-picked video
 * (used by auto-ideas.ts), so videos come as numbered series ("Nepal Fact #12").
 *
 * Settings are on the dashboard's Growth plan page (AppSetting growth.enabled / growth.series).
 * Nothing saved = series ON with every series ticked.
 */
import { prisma } from "@dualflow/db";
import { RECENT_TOPICS, topicFocusOn, worldTopicThisWeek } from "@dualflow/ai";
import {
  contentRules,
  DEFAULT_GROWTH_SERIES,
  GROWTH_CATEGORY,
  GROWTH_SERIES_IDS,
  GROWTH_SETTING_KEYS,
  growthSeries,
  isEverestSeason,
  MOON_FESTIVALS,
  nextGrowthSeries,
  nextSeriesByShare,
  retentionRulesOn,
  RETENTION_SERIES_SHARE,
  SERIES_SHARE,
  upcomingEvents,
  type GrowthSeries,
} from "@dualflow/shared";

export type GrowthSettings = { enabled: boolean; series: string[] };

/** Read the Growth plan page settings. */
export async function growthSettings(workspaceId: string): Promise<GrowthSettings> {
  const rows = await prisma.appSetting.findMany({ where: { workspaceId, key: { startsWith: "growth." } } });
  const get = (k: string) => rows.find((r) => r.key === k)?.value;
  const saved = get(GROWTH_SETTING_KEYS.series);
  const series = (saved !== undefined ? saved.split(",") : DEFAULT_GROWTH_SERIES).filter((id) => (GROWTH_SERIES_IDS as string[]).includes(id));
  return { enabled: get(GROWTH_SETTING_KEYS.enabled) !== "false", series };
}

/** Extra lines for the topic picker: big days coming up, and Everest season. */
export function calendarNote(now = new Date()): string {
  const soon = upcomingEvents(now);
  const today = now.toISOString().slice(0, 10);
  const lines = [`Today is ${today}.`];
  if (soon.length) lines.push(`Coming up: ${soon.map((e) => `${e.name} in ${e.inDays} days (${e.date})`).join("; ")}.`);
  lines.push(
    `If you are SURE that one of these moon festivals falls in the next 3-7 days, a topic about it is welcome: ${MOON_FESTIVALS.join(", ")}. If you are not sure of the date, ignore them.`,
  );
  if (isEverestSeason(now)) lines.push("It is Everest climbing season (April-May): Everest topics are searched a lot right now.");
  return lines.join("\n");
}

/** The series that asks for world facts. */
export const WORLD_SERIES = "duniya-rahasya";

/** TOPIC FOCUS: no World Mystery episode when a world topic was already made this week (unless it is the only series). */
async function withoutWorldSeries(workspaceId: string, series: string[], now: Date): Promise<string[]> {
  if (!topicFocusOn() || !series.includes(WORLD_SERIES) || series.length === 1) return series;
  const recent = await prisma.topic.findMany({
    where: { workspaceId, source: { not: "UPLOAD" } },
    orderBy: { createdAt: "desc" },
    take: RECENT_TOPICS,
    select: { title: true, createdAt: true },
  });
  return worldTopicThisWeek(recent, now) ? series.filter((id) => id !== WORLD_SERIES) : series;
}

/**
 * The series (and its episode number) for the next AI-picked topic, or null when series are off.
 * Episode = how many topics of that series exist + 1.
 */
export async function nextSeriesEpisode(workspaceId: string, settings: GrowthSettings, now = new Date()): Promise<{ series: GrowthSeries; episode: number; note: string } | null> {
  if (!settings.enabled || settings.series.length === 0) return null;
  const used = await prisma.topic.groupBy({
    by: ["series"],
    where: { workspaceId, category: GROWTH_CATEGORY },
    _max: { createdAt: true, episode: true },
  });
  const lastUsed: Record<string, Date | undefined> = {};
  const lastEpisode: Record<string, number> = {};
  for (const r of used) {
    if (!r.series) continue;
    lastUsed[r.series] = r._max.createdAt ?? undefined;
    lastEpisode[r.series] = r._max.episode ?? 0;
  }
  const soon = upcomingEvents(now);
  let id: string | null;
  if (contentRules() === "v3") {
    // CONTENT RULES V3 (views report, 2026-12-04): about 70% Nepal Fact + Nepal vs World.
    // The series furthest below its share in the last 20 AI-picked videos goes next.
    const recent = await prisma.topic.findMany({
      where: { workspaceId, category: GROWTH_CATEGORY, series: { not: null } },
      orderBy: { createdAt: "desc" },
      take: 20,
      select: { series: true },
    });
    const calendar = settings.series.map((s) => growthSeries(s)).find((s) => s?.calendar);
    const lastCalendar = calendar ? lastUsed[calendar.id] : undefined;
    id = nextSeriesByShare({
      enabled: await withoutWorldSeries(workspaceId, settings.series, now),
      recent: recent.map((r) => r.series!).filter(Boolean),
      calendarId: calendar?.id ?? null,
      calendarDue: soon.length > 0 && (!lastCalendar || now.getTime() - lastCalendar.getTime() > 4 * 86_400_000),
      // Fix list (2026-12-10): Nepal vs World wins, so it gets the biggest share (RETENTION_RULES=off = V3 shares).
      shares: retentionRulesOn() ? RETENTION_SERIES_SHARE : SERIES_SHARE,
    });
  } else {
    id = nextGrowthSeries({ enabled: settings.series, lastUsed, eventSoon: soon.length > 0, now });
  }
  const series = growthSeries(id);
  if (!series) return null;
  const note = series.calendar && soon.length ? `The big day: ${soon[0]!.name} (${soon[0]!.date}).` : "";
  return { series, episode: (lastEpisode[series.id] ?? 0) + 1, note };
}
