/**
 * "BUSY" errors: the AI service did not work right now, but it will later.
 *
 * Why this exists (2026-12-15): at 1:35 AM Nepal, Google's Gemini answered "503 busy" for a few
 * minutes. The worker's 3 quick retries (10 s, 20 s apart) all landed inside that busy time, so the
 * night's second video was marked FAILED and lost. Busy errors now make the step REST for a while
 * and then continue from the same step (apps/worker/src/resume.ts), instead of failing.
 *
 * Busy = the service is overloaded, did not answer in time, the network dropped, or the
 * per-MINUTE limit was hit. NOT busy: a wrong key, a bad request, no credit left
 * (isPermanentError) and the free DAILY limit (AIQuotaError waits for tomorrow by itself).
 */
import Anthropic from "@anthropic-ai/sdk";

/** Words our own code and the services use for "try again later". Matched on the error message. */
const BUSY_TEXT = [
  /is busy right now/i, // gemini.ts: "Gemini is busy right now (HTTP 503)"
  /did not answer in time/i, // gemini.ts timeout
  /limit per minute/i, // gemini.ts: "Gemini free limit per minute reached"
  /\bHTTP 5\d\d\b/i,
  /\berror 5\d\d\b/i, // gemini.ts: "Gemini error 500: ..."
  /overloaded/i, // Claude 529 "overloaded_error"
  /\b(ECONNRESET|ETIMEDOUT|ECONNREFUSED|EAI_AGAIN|UND_ERR_\w+)\b/,
  /fetch failed|socket hang up|network error/i,
];

/** True when waiting a while and trying the same step again is likely to work. */
export function isBusyError(err: unknown): boolean {
  if (
    err instanceof Anthropic.InternalServerError || // 500, 529 overloaded
    err instanceof Anthropic.APIConnectionError || // network problem or timeout
    err instanceof Anthropic.RateLimitError // too many requests right now
  ) {
    return true;
  }
  const message = (err as Error | undefined)?.message ?? String(err ?? "");
  return BUSY_TEXT.some((re) => re.test(message));
}
