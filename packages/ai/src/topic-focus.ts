/**
 * TOPIC FOCUS (owner's note 4 and 6, 2026-12-22; TOPIC_FOCUS=off = not used).
 *
 * On the Nepali channel every top Short is Nepal + a number (bird species, snow leopards, glaciers: 1.6K-6.2K views);
 * world science got 12-290. So a topic with no Nepal link may come at most once a week, checked by code.
 * Your own ideas are never blocked.
 */
import { contentRules, hasNepalLink } from "@dualflow/shared";
import type { RecentTopic } from "./topic-repeat";

const WORLD_DAYS = 7;

export function topicFocusOn(env: Record<string, string | undefined> = process.env): boolean {
  return contentRules(env) === "v3" && !/^(off|no|false|0)$/i.test((env.TOPIC_FOCUS ?? "").trim());
}

/** The world topic made in the last 7 days, or null. */
export function worldTopicThisWeek(recent: RecentTopic[], now = new Date()): RecentTopic | null {
  return recent.find((t) => now.getTime() - t.createdAt.getTime() < WORLD_DAYS * 86_400_000 && !hasNepalLink(t.title)) ?? null;
}

/** Lines for the topic prompt. */
export function topicFocusNote(worldUsed: boolean): string {
  return `First choice: ONE animal, mountain, lake, river, building or custom of Nepal, with ONE exact big number. Name Nepal or the Nepali place in the title.
${worldUsed ? "A world topic was already made this week, so this topic MUST be about Nepal." : "A topic with no Nepal link is allowed at most once a week, and only with a record number."}`;
}
