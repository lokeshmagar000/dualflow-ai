/**
 * Try a task again when it fails for a TEMPORARY reason (an AI service busy for a moment).
 *
 * Why (2026-12-10): the weekly full video's topic pick runs straight in the GitHub step, not
 * in the queue, so nothing retried it. Gemini answered "busy (HTTP 503)" once, the step
 * stopped after 10 seconds and the week's full video was never made.
 *
 * A PERMANENT error (wrong key, no credit, daily limit used up) is thrown at once:
 * waiting a minute will not fix it, so trying again only wastes the run's time.
 */
export interface RetryOptions {
  /** How long to wait before each new try, in ms. 2 waits = 3 tries in all. */
  waitsMs?: number[];
  /** True when trying again cannot help. */
  isPermanent?: (err: unknown) => boolean;
  /** For the tests: no real waiting. */
  sleep?: (ms: number) => Promise<void>;
  /** Name shown in the run log. */
  label?: string;
}

const realSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export async function retryTemporary<T>(task: () => Promise<T>, opts: RetryOptions = {}): Promise<T> {
  const waits = opts.waitsMs ?? [30_000, 90_000];
  const sleep = opts.sleep ?? realSleep;
  const label = opts.label ?? "Task";
  for (let attempt = 0; ; attempt++) {
    try {
      return await task();
    } catch (err) {
      const wait = waits[attempt];
      // Out of tries, or an error that waiting cannot fix: give the error back unchanged.
      if (wait === undefined || opts.isPermanent?.(err)) throw err;
      const reason = err instanceof Error ? err.message : String(err);
      console.warn(`${label}: try ${attempt + 1} failed (${reason.slice(0, 200)}). Trying again in ${Math.round(wait / 1000)} s.`);
      await sleep(wait);
    }
  }
}
