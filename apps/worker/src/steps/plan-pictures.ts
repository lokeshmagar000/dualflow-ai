/**
 * PICTURE PLAN OF A LOCKED SCRIPT (2026-12-29). A story from the script store has a picture plan that the owner approved,
 * so the plan decides what each photo shows. Before, "<subject> must be clearly visible" was added to every line: the elephant
 * story planned a rice field for the line about villages, each rice field was refused, and one more elephant was shown.
 * Stories written by DualFlow's own AI do not use this file: their rule stays as it was.
 */
import { namesSubject } from "@dualflow/shared";

/** Does the plan ask for something else than the subject here? (No subject, or no locked script = never.) */
export function planShowsOther(locked: boolean, mustShow: string, subjectList: string[]): boolean {
  return locked && subjectList.length > 0 && Boolean(mustShow.trim()) && !namesSubject(mustShow, subjectList);
}

/** The searches for such a line. "asian elephant forest path" can never find a rice field: it would only use up picture checks. */
export function planQueries(queries: string[], subjectList: string[]): string[] {
  const other = queries.filter((q) => !namesSubject(q, subjectList));
  return other.length ? other : queries;
}

/** The planned picture first, without asking for the subject in it. None is free: another view of the subject, never a random picture. */
export async function findPlanned<T>(s: {
  queries: string[];
  subjectList: string[];
  search: (queries: string[]) => Promise<T | null>;
  /** Left out when the caller has a next search of its own for this line. */
  fallback?: () => Promise<T | null>;
}): Promise<{ picture: T | null; planned: boolean }> {
  const picture = await s.search(planQueries(s.queries, s.subjectList));
  if (picture) return { picture, planned: true };
  return { picture: (await s.fallback?.()) ?? null, planned: false };
}
