/**
 * GROWTH PLAN: the research in "Namaste Facts growth plan: best times and ideas" (2026-11-29),
 * turned into settings the robot and the dashboard use. One place, so the Growth plan page,
 * the topic picker, the script writer and the Ready page all follow the same rules.
 *
 *   1. Best times to post (Nepal time) for the Nepali and the English channels.
 *   2. Numbered SERIES ("Nepal Fact #12"): same title style, same thumbnail badge, one playlist each.
 *   3. Rules for every video: hook in the first 2 seconds, loop ending, one comment question.
 *   4. Big days coming up (videos 3-7 days before them get more views).
 *
 * Owner decision (2026-11-29): AI voice only for now. Nothing here needs the owner's own voice.
 */
import type { Language } from "./index";

/* ---------------------------------------------------------------- posting times */

/** A posting slot: "HH:MM" (24-hour) in Nepal time. */
export type PostSlot = { time: string; label: string; who: string };

/** Nepal is always UTC+5:45 (no summer time). */
export const NEPAL_OFFSET_MINUTES = 5 * 60 + 45;

/**
 * Daily slots for SHORT videos. The day's 1st video goes in slot 1, the 2nd in slot 2.
 * Nepali: Nepal mornings and evenings (Gulf workers finish work at 8 PM Nepal time).
 * English: 6 AM reaches the US evening, 7:30 PM reaches India, the Philippines and the UK daytime.
 */
export const POSTING_TIMES: Record<Language, PostSlot[]> = {
  ne: [
    { time: "07:30", label: "Morning", who: "Nepal: before college and office (bus, morning tea)" },
    { time: "20:00", label: "Evening (main)", who: "Nepal after dinner; Gulf workers finish work; Malaysia 10:15 PM" },
  ],
  en: [
    { time: "06:00", label: "Morning", who: "US evening (7:15 PM New York, 4:15 PM California)" },
    { time: "19:30", label: "Evening", who: "India 7:15 PM, Philippines 9:45 PM, UK 1:45 PM" },
  ],
};

/** Optional extra slots to test (not used for "post at"). */
export const EXTRA_SLOTS: Record<Language, PostSlot[]> = {
  ne: [
    { time: "13:00", label: "Lunch (optional 3rd post)", who: "Nepal lunch break; good for a short news update" },
    { time: "21:30", label: "Late (test)", who: "Qatar/Saudi 6:45 PM, UAE 7:45 PM: Gulf workers relax" },
  ],
  en: [{ time: "19:45", label: "Sunday extra TikTok", who: "Sunday 9 AM in the US East (TikTok's best day)" }],
};

/** The weekly FULL video: day of week (0 = Sunday ... 5 = Friday) and time, Nepal time. */
export const LONG_VIDEO_SLOT: Record<Language, { day: number; time: string; why: string }> = {
  ne: { day: 5, time: "19:00", why: "Friday is the day off in the Gulf, and Saturday is Nepal's holiday (or post Saturday 10:00 AM)" },
  en: { day: 5, time: "06:00", why: "Thursday evening in the US, so it grows into the Friday peak" },
};

/** Best time per app (Nepali channels), from the research. */
export const PER_APP_TIMES: { app: string; ne: string; en: string }[] = [
  { app: "YouTube Shorts", ne: "7:30 AM (YouTube needs a few hours to spread a video)", en: "6:00 AM" },
  { app: "Facebook Reels", ne: "8:00 PM (biggest app in Nepal; post to the Page)", en: "7:30 PM" },
  { app: "Instagram Reels", ne: "8:00 PM", en: "7:30 PM" },
  { app: "TikTok", ne: "8:00 PM, test 9:30 PM", en: "7:30 PM; extra post Sunday 7:45 PM" },
];

const pad = (n: number) => String(n).padStart(2, "0");

/** The Nepal calendar day (year, month 1-12, day, weekday 0-6) of a moment. */
function nepalDay(at: Date): { y: number; m: number; d: number; weekday: number } {
  const shifted = new Date(at.getTime() + NEPAL_OFFSET_MINUTES * 60_000);
  return { y: shifted.getUTCFullYear(), m: shifted.getUTCMonth() + 1, d: shifted.getUTCDate(), weekday: shifted.getUTCDay() };
}

/** The moment "HH:MM Nepal time" on a Nepal calendar day (plus `addDays`). */
function nepalMoment(day: { y: number; m: number; d: number }, time: string, addDays = 0): Date {
  const [h, min] = time.split(":").map(Number);
  return new Date(Date.UTC(day.y, day.m - 1, day.d + addDays, h!, min!) - NEPAL_OFFSET_MINUTES * 60_000);
}

/**
 * When to post a video (Nepal time slot), as a real moment.
 *   SHORT: `slot` 0 = the day's first video (morning slot), 1 or more = the evening slot.
 *          It is the slot on the day the video was made, or the next day when that time has passed.
 *   LONG:  the next Friday slot (LONG_VIDEO_SLOT) after the video was made.
 */
export function postAtFor(opts: { language: Language; format: "SHORT" | "LONG"; createdAt: Date; slot?: number }): Date {
  const made = opts.createdAt;
  const day = nepalDay(made);
  if (opts.format === "LONG") {
    const { day: weekday, time } = LONG_VIDEO_SLOT[opts.language];
    let add = (weekday - day.weekday + 7) % 7;
    if (add === 0 && nepalMoment(day, time) <= made) add = 7;
    return nepalMoment(day, time, add);
  }
  const slots = POSTING_TIMES[opts.language];
  const slot = slots[Math.min(Math.max(0, opts.slot ?? 0), slots.length - 1)]!;
  const sameDay = nepalMoment(day, slot.time);
  return sameDay > made ? sameDay : nepalMoment(day, slot.time, 1);
}

/** "8:00 PM" from "20:00". */
export function clockText(time: string): string {
  const [h, m] = time.split(":").map(Number);
  return `${((h! + 11) % 12) + 1}:${pad(m!)} ${h! < 12 ? "AM" : "PM"}`;
}

/**
 * Which slot each story gets: the stories made on the same Nepal day, oldest first,
 * get slot 0, 1, 2... `all` = createdAt of every (short) story around those days.
 */
export function slotOfDay(createdAt: Date, all: Date[]): number {
  const key = (d: Date) => {
    const n = nepalDay(d);
    return `${n.y}-${n.m}-${n.d}`;
  };
  const k = key(createdAt);
  return all.filter((d) => key(d) === k && d.getTime() < createdAt.getTime()).length;
}

/* ---------------------------------------------------------------- series */

/** Topic.category of a growth-series video ("politics" is the news series). */
export const GROWTH_CATEGORY = "series";

export type GrowthSeriesId = "nepal-fact" | "himalaya-files" | "nepal-vs-world" | "duniya-rahasya" | "festival-facts";

export type GrowthSeries = {
  id: GrowthSeriesId;
  /** Shown in the title, the video and the thumbnail badge, with the episode: "Nepal Fact #12". */
  nameEn: string;
  nameNe: string;
  /** The YouTube playlist to put every episode in (make it once, then add each video). */
  playlistEn: string;
  playlistNe: string;
  /** The badge colour on the thumbnail (each series keeps its own look). */
  color: string;
  /** Text colour on the badge. */
  ink: string;
  /** One line for the dashboard. */
  about: string;
  /** Why the research says this series reaches viewers. */
  why: string;
  /** What the topic picker must choose for this series. */
  brief: string;
  /** true = only used when a big day is coming up (see upcomingEvents). */
  calendar?: boolean;
};

export const GROWTH_SERIES: GrowthSeries[] = [
  {
    id: "nepal-fact",
    nameEn: "Nepal Fact",
    nameNe: "नेपाल फ्याक्ट",
    playlistEn: "Nepal Facts | Surprising facts about Nepal",
    playlistNe: "नेपालका रोचक तथ्य | Nepal Facts",
    color: "#C8102E",
    ink: "#FFFFFF",
    about: "One surprising fact about Nepal: places, people, culture, records and firsts.",
    why: "The English channel's niche: the world is curious about Nepal and very few English channels cover it. Nepali viewers share facts about their own country.",
    brief:
      "a surprising, little-known but TRUE fact about Nepal (a place, the flag, the Gurkhas, the Kumari, a festival custom, a record, a first, wildlife like the one-horned rhino or red panda) that amazes both foreigners and Nepalis",
  },
  {
    id: "himalaya-files",
    nameEn: "Himalaya Files",
    nameNe: "हिमाल फाइल",
    playlistEn: "Himalaya Files | Everest and the Himalayas",
    playlistNe: "हिमाल फाइल | सगरमाथा र हिमालका रहस्य",
    color: "#1E63D6",
    ink: "#FFFFFF",
    about: "Everest, the Sherpas, glaciers, yeti legends and the highest mountains on Earth.",
    why: "Everest and the Himalayas are what people worldwide search for about Nepal (biggest in Everest season, April to May).",
    brief:
      "one surprising true fact or story about Mount Everest, the Himalayas, Sherpas, glaciers, mountain records, high-altitude animals or the yeti legend (said clearly as a legend)",
  },
  {
    id: "nepal-vs-world",
    nameEn: "Nepal vs World",
    nameNe: "नेपाल vs विश्व",
    playlistEn: "Nepal vs World | How Nepal compares",
    playlistNe: "नेपाल vs विश्व | नेपाल र संसार",
    color: "#13A10E",
    ink: "#FFFFFF",
    about: "How Nepal compares with the rest of the world: sizes, records, numbers.",
    why: "Comparisons make an easy first-second hook (\"Nepal is smaller than ... but has ...\") and work for both channels.",
    brief:
      "a surprising, checkable comparison between Nepal and the world or another country (height, size, number of languages, rivers, wildlife, records), with real numbers",
  },
  {
    id: "duniya-rahasya",
    nameEn: "World Mystery",
    nameNe: "दुनियाको रहस्य",
    playlistEn: "World Mysteries | Strange facts explained",
    playlistNe: "दुनियाको रहस्य | Duniya ko Rahasya",
    color: "#7B3FE4",
    ink: "#FFFFFF",
    about: "World science, space, nature and history facts, with a Nepal link when there is one.",
    why: "The Nepali channel's niche: world facts explained in Nepali, where there is far less content, so it is easier to stand out.",
    brief:
      "one strange but TRUE world fact (science, space, nature, animals, the human body or history) that sounds unbelievable, explained simply; mention a Nepal comparison if there is a natural one",
  },
  {
    id: "festival-facts",
    nameEn: "Festival Facts",
    nameNe: "चाडपर्व तथ्य",
    playlistEn: "Festival Facts | Nepal's big days",
    playlistNe: "चाडपर्वका रोचक तथ्य",
    color: "#F5A623",
    ink: "#0B1020",
    about: "Facts about a big day coming up in 3-7 days (only used when one is near).",
    why: "Videos made 3 to 5 days before big days catch people searching for them.",
    brief: "a surprising true fact about the big day coming up (named below): its history, a custom, or a record",
    calendar: true,
  },
];

export const GROWTH_SERIES_IDS = GROWTH_SERIES.map((s) => s.id);

export function growthSeries(id: string | null | undefined): GrowthSeries | undefined {
  return GROWTH_SERIES.find((s) => s.id === id);
}

/** Dashboard settings (AppSetting rows). */
export const GROWTH_SETTING_KEYS = {
  enabled: "growth.enabled",
  series: "growth.series",
} as const;

/** Nothing saved yet = series ON with every series ticked. */
export const DEFAULT_GROWTH_SERIES: GrowthSeriesId[] = [...GROWTH_SERIES_IDS];

/** Western digits to Nepali digits: 12 -> १२. */
export function nepaliDigits(text: string | number): string {
  return String(text).replace(/[0-9]/g, (d) => "०१२३४५६७८९"[Number(d)]!);
}

/** Nepali digits to Western digits: १२ -> 12 (other text unchanged). */
export function westernDigits(text: string): string {
  return text.replace(/[०-९]/g, (d) => String("०१२३४५६७८९".indexOf(d)));
}

/**
 * Which digits the POSTED text uses (title, description, hashtags, pinned comment, the .txt, the copy
 * boxes, the upload text). Owner's rule 2026-12-15: English digits (0-9) there, also on the Nepali
 * channel, because people search and read 0-9 more easily. The VIDEO itself (on-screen text, subtitles,
 * voice) and the thumbnail keep Nepali digits.
 * TEXT_DIGITS=nepali (env / GitHub variable) = the old way: Nepali digits in the text too.
 */
export function textDigitsMode(env: Record<string, string | undefined> = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {}): "english" | "nepali" {
  return /^(nepali|ne|old|off)$/i.test((env.TEXT_DIGITS ?? "").trim()) ? "nepali" : "english";
}

/** One posted text with the right digits (see textDigitsMode). Safe to run twice; English text is unchanged. */
export function textDigits<T extends string | null | undefined>(text: T, env?: Record<string, string | undefined>): T {
  if (typeof text !== "string" || textDigitsMode(env) === "nepali") return text;
  return westernDigits(text) as T;
}

/** Title, description and hashtags of one video with the right digits for posting. Other fields unchanged. */
export function postTextDigits<V extends { title?: string | null; description?: string | null; hashtags?: string[] }>(v: V, env?: Record<string, string | undefined>): V {
  if (textDigitsMode(env) === "nepali") return v;
  return {
    ...v,
    ...(v.title !== undefined ? { title: textDigits(v.title, env) } : {}),
    ...(v.description !== undefined ? { description: textDigits(v.description, env) } : {}),
    ...(v.hashtags !== undefined ? { hashtags: v.hashtags.map((h) => textDigits(h, env)) } : {}),
  };
}

/** "Nepal Fact #12" / "नेपाल फ्याक्ट #१२". */
export function seriesLabel(series: GrowthSeries, language: Language, episode: number): string {
  return language === "ne" ? `${series.nameNe} #${nepaliDigits(episode)}` : `${series.nameEn} #${episode}`;
}

export function seriesPlaylist(series: GrowthSeries, language: Language): string {
  return language === "ne" ? series.playlistNe : series.playlistEn;
}

/** Same title style for every episode: "<title> | Nepal Fact #12" (YouTube allows 100 characters). */
export function seriesTitle(title: string, label: string, max = 100): string {
  const clean = title.replace(/\s*[|।]\s*[^|]*#[0-9०-९]+\s*$/u, "").trim();
  const tail = ` | ${label}`;
  if (clean.length + tail.length <= max) return clean + tail;
  return `${clean.slice(0, Math.max(10, max - tail.length - 1)).trimEnd()}…${tail}`;
}

/** The mid-video follow pill of a series episode: "Follow for Nepal Fact #13". */
export function seriesFollowText(series: GrowthSeries, language: Language, episode: number): string {
  const next = seriesLabel(series, language, episode + 1);
  return language === "ne" ? `${next} को लागि फलो गर्नुहोस्` : `Follow for ${next}`;
}

/**
 * Which series comes next: a calendar series first when a big day is near and it was not
 * used in the last 4 days; otherwise the ticked series used longest ago (never used = first).
 */
export function nextGrowthSeries(opts: {
  enabled: string[];
  lastUsed: Record<string, Date | undefined>;
  eventSoon: boolean;
  now?: Date;
}): GrowthSeriesId | null {
  const now = opts.now ?? new Date();
  const ids = GROWTH_SERIES.filter((s) => opts.enabled.includes(s.id));
  const calendar = ids.find((s) => s.calendar);
  if (calendar && opts.eventSoon) {
    const last = opts.lastUsed[calendar.id];
    if (!last || now.getTime() - last.getTime() > 4 * 86_400_000) return calendar.id;
  }
  const normal = ids.filter((s) => !s.calendar);
  if (normal.length === 0) return null;
  return [...normal].sort((a, b) => (opts.lastUsed[a.id]?.getTime() ?? 0) - (opts.lastUsed[b.id]?.getTime() ?? 0))[0]!.id;
}

/* ---------------------------------------------------------------- big days */

/** Days with a FIXED date every year (festivals that follow the moon change date, so the AI is asked about those). */
export const FIXED_EVENTS: { month: number; day: number; name: string }[] = [
  { month: 1, day: 11, name: "Prithvi Jayanti (National Unity Day, birthday of King Prithvi Narayan Shah)" },
  { month: 4, day: 25, name: "Anniversary of the 2015 Gorkha earthquake" },
  { month: 5, day: 29, name: "International Everest Day (first summit, 29 May 1953)" },
  { month: 9, day: 19, name: "Constitution Day of Nepal (around 19-20 September)" },
  { month: 12, day: 11, name: "International Mountain Day" },
];

/** Moon festivals: the AI only uses one when it is sure it falls in the next few days. */
export const MOON_FESTIVALS = ["Dashain", "Tihar", "Chhath", "Teej", "Holi", "Losar (Sonam, Gyalpo, Tamu)", "Buddha Jayanti", "Shivaratri", "Indra Jatra"];

/** Fixed-date big days 3-7 days after `now` (Nepal calendar), with how many days away. */
export function upcomingEvents(now = new Date(), fromDays = 3, toDays = 7): { name: string; inDays: number; date: string }[] {
  const today = nepalDay(now);
  const out: { name: string; inDays: number; date: string }[] = [];
  for (let add = fromDays; add <= toDays; add++) {
    const d = new Date(Date.UTC(today.y, today.m - 1, today.d + add));
    for (const e of FIXED_EVENTS) {
      if (d.getUTCMonth() + 1 === e.month && d.getUTCDate() === e.day) {
        out.push({ name: e.name, inDays: add, date: `${d.getUTCFullYear()}-${pad(e.month)}-${pad(e.day)}` });
      }
    }
  }
  return out;
}

/** April and May: Everest climbing season (Himalaya Files topics get a boost). */
export function isEverestSeason(now = new Date()): boolean {
  const m = nepalDay(now).m;
  return m === 4 || m === 5;
}

/* ---------------------------------------------------------------- rules for every video */

/** Shown on the Growth plan page. The same ideas are written into the AI prompts. */
export const GROWTH_RULES = {
  hook: [
    "The first sentence is spoken from frame 1 and is under 8 words (about 2 seconds).",
    "Views report (Dec 2026): the hook says the big number or comparison in its first 4 words (\"100 rhinos left. Now 752.\"), over the strongest picture of the subject.",
    "It starts with the most surprising part, never \"Namaste, today we will learn...\". Example: \"Nepal's flag breaks a world rule.\"",
    "A big hook text is on screen from the first frame, saying the same promise.",
    "The topic picker chooses topics that HAVE a surprising-fact hook.",
  ],
  loop: [
    "The last line leads straight back into the first line, so a replay feels like one story (replays count as extra watch time).",
    "No \"like and follow\" goodbye at the end. A \"Follow for <series> #next\" pill shows in the middle instead.",
    "Full videos end with one question for the comments and \"subscribe\" (they are not looped).",
  ],
  comment: [
    "Every video gets one easy comment question (\"Which district are you from?\", \"Did you know this?\").",
    "Pin it as the first comment. For shorts cut from a full video, the pinned comment links to the full video.",
    "On every short from a full video, also set YouTube's Related video to the full video.",
    "Reply to every comment in the first hour. Pin the best comment.",
  ],
  series: [
    "Every series video gets a number: \"Nepal Fact #12\" at the end of the title, as a pill in the video and as a badge on the thumbnail.",
    "Each series keeps its own badge colour, so people recognise it.",
    "Put every episode in that series' playlist (names below). People binge a playlist, and YouTube then shows you to more people.",
  ],
} as const;

/** The once-a-week check from the research. */
export const WEEKLY_CHECKS: { what: string; where: string; good: string }[] = [
  { what: "Viewed vs. swiped away (each Short)", where: "YouTube Studio > the Short > Analytics", good: "More than 60% viewed" },
  { what: "Average view duration (full video)", where: "YouTube Studio > the video > Analytics", good: "More than 40% of the video" },
  { what: "When your viewers are online", where: "YouTube Studio > Audience; TikTok Studio > Followers; Instagram > Insights", good: "Move post times to match after 2-3 weeks" },
  { what: "Top countries (English channel)", where: "YouTube Studio > Audience", good: "If India or Nepal leads, use the Nepali times for English too" },
  { what: "Subscribers gained per video", where: "YouTube Studio > Content", good: "Make more videos like your top 3" },
];

/* ---------------------------------------------------------------- pinned comment */

/** Shown where the full video's link goes, until you paste it (Ready page). */
export const LONG_LINK_PLACEHOLDER: Record<Language, string> = {
  ne: "(पूरा भिडियोको लिङ्क यहाँ राख्नुहोस्)",
  en: "(paste the full video link here)",
};

/**
 * The pinned comment for one video:
 *   the comment question, then the series playlist line.
 * `forShortOfLong` = a short cut from a full video: adds the full-video line (link if given).
 */
/**
 * The "previous episode" line (2026-12-06 review: link one short to the next):
 * "⏮ Previous: Nepal Fact #5 – 8 of the 10 highest peaks are in Nepal". In text only, never spoken,
 * so the first 2 seconds of the video stay the shock number.
 */
export function previousEpisodeLine(language: Language, prev: { label: string; title: string }): string {
  const title = prev.title.replace(/\s*[|।]\s*[^|]*#[0-9०-९]+\s*$/u, "").trim();
  return language === "ne" ? `⏮ अघिल्लो भाग: ${prev.label} – ${title}` : `⏮ Previous: ${prev.label} – ${title}`;
}

export function pinnedComment(opts: {
  language: Language;
  question?: string | null;
  series?: { label: string; playlist: string } | null;
  /** The previous episode of the series (V3 shorts): adds the "⏮ Previous: ..." line. */
  previous?: { label: string; title: string } | null;
  forShortOfLong?: boolean;
  longLink?: string;
}): string {
  const ne = opts.language === "ne";
  const lines: string[] = [];
  if (opts.forShortOfLong) {
    const link = opts.longLink?.trim() || LONG_LINK_PLACEHOLDER[opts.language];
    lines.push(ne ? `👉 पूरा भिडियो यहाँ हेर्नुहोस्: ${link}` : `👉 Watch the full video: ${link}`);
  }
  const q = opts.question?.trim();
  if (q) lines.push(`💬 ${q}`);
  if (opts.previous?.title.trim()) lines.push(previousEpisodeLine(opts.language, opts.previous));
  if (opts.series) lines.push(ne ? `📺 सबै भाग: "${opts.series.playlist}" प्लेलिस्टमा` : `📺 All episodes: "${opts.series.playlist}" playlist`);
  return lines.join("\n");
}
