/**
 * LEARNING (2026-12-31, docs/platform-checks.md): DualFlow remembers what happened, in two lists.
 *
 *   RESULTS   the owner types the numbers of a posted video (Ready page, Uploaded). Plain code compares the videos that have
 *             something (a question on frame 1, a check point passed...) with those that do not.
 *   MISTAKES  what the video check found in a finished video. A picture that was wrong once is never picked again.
 *
 * Both go into the topic list that the script project reads before it writes the next scripts.
 * No AI, and careful on purpose: nothing is said before there are 10 videos, 5 on each side. A few videos prove little, so
 * the words are "looks better", never "is better", and only points of our own choice can stop counting.
 */
import { hasNumber } from "./content-rules";
import { HARD_CHECKS, platformChecks, type PlatformCheckInput } from "./platform-check";

export const RESULT_PLATFORMS = ["youtube", "facebook"] as const;
export type ResultPlatform = (typeof RESULT_PLATFORMS)[number];

export type VideoResult = {
  variantId: string;
  platform: ResultPlatform;
  language: "ne" | "en";
  title: string;
  /** The day it was typed in (ISO). */
  at: string;
  views: number;
  /** YouTube: "Stayed to watch" in %. Facebook: average watch time as % of the length (the owner types seconds). */
  held: number;
  /** The number as it was typed: % for YouTube, seconds for Facebook. */
  typed: number;
  /** What the video had when it was posted, true or false. */
  had: Record<string, boolean>;
};

/** One row per video and platform, so typing it again replaces the old numbers. */
export const RESULT_KEY = "result.";
export const MISTAKE_KEY = "mistake.";
export const resultKey = (platform: ResultPlatform, variantId: string) => `${RESULT_KEY}${platform}.${variantId}`;

export const MIN_VIDEOS = 10;
export const MIN_EACH_SIDE = 5;
/** Smaller differences than this many points are called "no clear difference". */
export const CLEAR_POINTS = 5;

const NAMES: Record<string, string> = {
  "has:question": "a question on frame 1",
  "has:number": "a number on frame 1",
  "has:not": 'a "no / not" on frame 1',
  "has:under30": "a length under 30 seconds",
};
const NOT = /\b(no|not|never|neither|nor|none|isn['’]t|aren['’]t|don['’]t|doesn['’]t|can['’]t|won['’]t)\b|होइन|हुँदैन|दैन(न्)?(?![\p{L}\p{M}])|छैन/iu;

/** What this video has: our own ideas about the hook, and every check point. */
export function whatItHad(v: PlatformCheckInput): Record<string, boolean> {
  const hook = (v.hookLines.some((l) => l?.trim()) ? v.hookLines : [v.title ?? ""]).join(" ").normalize("NFC");
  const checks = platformChecks(v);
  return {
    "has:question": /[?？]/.test(hook),
    "has:number": hasNumber(hook),
    "has:not": NOT.test(hook),
    ...(v.durationSec != null ? { "has:under30": v.durationSec < 30 } : {}),
    ...Object.fromEntries([...checks.facebook.items, ...checks.youtube.items].map((i) => [i.key, i.ok])),
  };
}

export type Lesson = { platform: ResultPlatform; key: string; name: string; withIt: number; without: number; points: number; verdict: "better" | "worse" | "same" };

const median = (list: number[]) => {
  const s = [...list].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
};

/** The two channels hold their viewers differently, so each video is compared with the middle of its own language. */
export function lessonsFrom(results: VideoResult[]): Lesson[] {
  const out: Lesson[] = [];
  for (const platform of RESULT_PLATFORMS) {
    const all = results.filter((r) => r.platform === platform);
    if (all.length < MIN_VIDEOS) continue;
    const middle = { ne: 0, en: 0 };
    for (const l of ["ne", "en"] as const) {
      const list = all.filter((r) => r.language === l);
      if (list.length) middle[l] = median(list.map((r) => r.held));
    }
    const rows = all.map((r) => ({ had: r.had, over: r.held - middle[r.language] }));
    const other = platform === "youtube" ? "fb" : "yt";
    for (const key of new Set(rows.flatMap((r) => Object.keys(r.had)))) {
      if (key.startsWith(other)) continue;
      const yes = rows.filter((r) => r.had[key] === true);
      const no = rows.filter((r) => r.had[key] === false);
      if (yes.length < MIN_EACH_SIDE || no.length < MIN_EACH_SIDE) continue;
      const points = Math.round(median(yes.map((r) => r.over)) - median(no.map((r) => r.over)));
      out.push({ platform, key, name: NAMES[key] ?? `check "${key}" passed`, withIt: yes.length, without: no.length, points, verdict: points >= CLEAR_POINTS ? "better" : points <= -CLEAR_POINTS ? "worse" : "same" });
    }
  }
  return out.sort((a, b) => Math.abs(b.points) - Math.abs(a.points));
}

/** Check points that stop counting: videos that passed them held clearly FEWER viewers. They count again when that changes. */
export const pausedChecks = (lessons: Lesson[]): Set<string> => new Set(lessons.filter((l) => l.verdict === "worse" && !l.key.startsWith("has:") && !HARD_CHECKS.has(l.key)).map((l) => l.key));

const APP: Record<ResultPlatform, string> = { youtube: "YouTube", facebook: "Facebook" };

/** "YouTube: a question on frame 1 looks better (+8 points, 6 videos with it, 7 without)" */
export function lessonText(l: Lesson): string {
  const how = l.verdict === "same" ? "makes no clear difference" : `looks ${l.verdict}`;
  return `${APP[l.platform]}: ${l.name} ${how} (${l.points > 0 ? "+" : ""}${l.points} points, ${l.withIt} videos with it, ${l.without} without)`;
}

export type Mistake = {
  at: string;
  topic: string;
  language: string;
  /** fixed = taken out before you saw it; held = the video was held back; warn = only reported. */
  state: string;
  note: string;
  /** Asset keys of the pictures that were taken out ("pexels:123"). */
  pictures: string[];
};

/** Saved rows as objects; a broken row is left out. */
export function readRows<T>(rows: { value: string }[]): T[] {
  return rows.flatMap((r) => {
    try {
      const v: unknown = JSON.parse(r.value);
      return v && typeof v === "object" ? [v as T] : [];
    } catch {
      return [];
    }
  });
}

/** Lines for the topic list that the script project reads. Empty while there is nothing to say. */
export function learnedLines(lessons: Lesson[], mistakes: Mistake[], maxMistakes = 15): string[] {
  const clear = lessons.filter((l) => l.verdict !== "same");
  return [
    ...(clear.length ? ["", "LEARNED FROM THE NUMBERS OF POSTED VIDEOS (hints, not proof):", ...clear.map((l) => `- ${lessonText(l)}`)] : []),
    ...(mistakes.length
      ? ["", "MISTAKES THE VIDEO CHECK FOUND (name these mix-ups in the picture plan, or choose another picture):", ...mistakes.slice(0, maxMistakes).map((m) => `- ${m.at.slice(0, 10)} ${m.topic} (${m.language}): ${m.note.replace(/\s+/g, " ").slice(0, 200)}`)]
      : []),
  ];
}
