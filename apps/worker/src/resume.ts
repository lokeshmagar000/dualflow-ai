/**
 * RESUME LATER instead of failing (owner's ask, 2026-12-15).
 *
 * Night 14-15 Dec: Gemini answered "503 busy" at 1:35 AM. The 3 quick tries of the research step
 * came 10-20 s apart, all failed, and the night's second video was lost.
 *
 * Now, when a step fails ONLY because the AI service was busy (isBusyError), and its quick tries
 * are used up, the step RESTS for RESUME_AFTER_MINUTES (default 30) and then runs again with
 * 3 fresh tries. Steps that were already finished are not done again, so the story continues
 * from where it stopped. It keeps resting and trying for up to RESUME_FOR_HOURS (default 12)
 * after the story was created; after that it is marked FAILED like before.
 *
 * Switches (GitHub Actions variables):
 *   RESUME_AFTER_MINUTES = minutes to rest (default 30). 0 = off: busy errors fail like before.
 *   RESUME_FOR_HOURS     = give up after this many hours (default 12).
 *
 * Who runs the step after the rest: the same GitHub run waits for it when it has time left
 * (index.ts), otherwise the dashboard's backup timer starts a "resume only" run
 * (apps/api/src/backup-timer.ts, resumeTick), and the 2:15 PM catch-up run finishes it too.
 */

export type RestPlan = { rest: true; until: Date } | { rest: false };

export function resumeSettings(env: NodeJS.ProcessEnv = process.env) {
  // An unset GitHub variable arrives as "" (not missing): "" means "use the default".
  const minutes = Number(env.RESUME_AFTER_MINUTES?.trim() || 30);
  const hours = Number(env.RESUME_FOR_HOURS?.trim() || 12);
  return {
    restMinutes: Number.isFinite(minutes) && minutes > 0 ? minutes : 0,
    maxHours: Number.isFinite(hours) && hours > 0 ? hours : 12,
  };
}

/**
 * Should this failed step rest and try again later?
 * `final` = its quick tries are used up; `permanent` = retrying can never fix it.
 */
export function planRest(opts: {
  busy: boolean;
  permanent: boolean;
  final: boolean;
  storyCreatedAt: Date;
  now?: Date;
  restMinutes: number;
  maxHours: number;
}): RestPlan {
  const now = opts.now ?? new Date();
  if (!opts.busy || opts.permanent || !opts.final || opts.restMinutes <= 0) return { rest: false };
  const until = new Date(now.getTime() + opts.restMinutes * 60_000);
  // Too old: stop trying (the run after the rest would start past the limit).
  if (until.getTime() - opts.storyCreatedAt.getTime() > opts.maxHours * 3_600_000) return { rest: false };
  return { rest: true, until };
}

/** "2:05 AM" in the owner's time zone, for the dashboard message. */
export function localTime(date: Date, timeZone = process.env.AUTO_TIMEZONE || "Asia/Kathmandu"): string {
  return date.toLocaleTimeString("en-US", { timeZone, hour: "numeric", minute: "2-digit" });
}
