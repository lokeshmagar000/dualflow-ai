/**
 * FACEBOOK CHECK (2026-12-06): why our Reels die on Facebook but not on YouTube / TikTok.
 *
 * Business Suite (5 Nov - 4 Dec): 95.8% of views came from non-followers (so Facebook DOES
 * recommend us), but only ~24% of views lasted 3 seconds and a view lasted ~4 s on average.
 * Many Facebook people scroll the normal feed with the SOUND OFF, so a Reel must win with the
 * picture and the on-screen text alone, and the caption must look clean (one post still began
 * with "TITLE:"). This is a plain-code check of those points, shown on the Ready page.
 *
 * Pure function, no AI calls, works for old videos too (it reads what is already saved).
 */
import { FOLLOW_MARK } from "./brand";
import { hookIsStrong, stripLabels } from "./content-rules";

export type FacebookCheckItem = { key: string; label: string; ok: boolean; note: string };
export type FacebookCheck = { score: number; total: number; items: FacebookCheckItem[] };

export type FacebookCheckInput = {
  language: "ne" | "en";
  /** The big text on frame 1 (style.hookLines); empty = the video used its title instead. */
  hookLines: string[];
  title: string | null;
  description: string | null;
  hashtags: string[];
};

/** Facebook shows about one line of a Reel's caption before "See more"; keep the hook inside it. */
export const FB_FIRST_LINE_MAX = 100;
/** More words than this on frame 1 cannot be read in the first second. */
export const FB_HOOK_MAX_WORDS = 8;

/** Labels and file names that leaked into captions before (old zip text file, wrong paste). */
const LABEL = /^\s*(TITLE|DESCRIPTION|HASHTAGS|CAPTION|PINNED COMMENT[^:]*)\s*:/im;
const FILE_NAME = /\b[\w-]+\.(mp4|mov|m4v|webm|txt|jpe?g|png)\b|\b(NEPALI|ENGLISH)-[\w-]+/i;

/** Share (0-1) of letters that are Devanagari. Spaces, digits and symbols do not count. */
export function devanagariLetterShare(text: string): number {
  const letters = text.match(/\p{L}|\p{M}/gu) ?? [];
  if (letters.length === 0) return 0;
  const dev = letters.filter((ch) => /[ऀ-ॿ]/.test(ch)).length;
  return dev / letters.length;
}

export function facebookCheck(v: FacebookCheckInput): FacebookCheck {
  const items: FacebookCheckItem[] = [];
  const add = (key: string, label: string, ok: boolean, note: string) => items.push({ key, label, ok, note });

  // 1. Frame 1 text works with the sound off: short, with the number or comparison IN the text.
  const hook = (v.hookLines.filter((l) => l?.trim()).length ? v.hookLines : [v.title ?? ""]).join(" ").trim();
  const hookWords = hook.split(/\s+/).filter(Boolean).length;
  const hookOk = hookWords > 0 && hookWords <= FB_HOOK_MAX_WORDS && hookIsStrong(hook);
  add(
    "fbHook",
    "Frame 1 text works with the sound off",
    hookOk,
    !hook ? "no text on frame 1" : !hookIsStrong(hook) ? `no number or comparison in "${hook.slice(0, 50)}"` : hookWords > FB_HOOK_MAX_WORDS ? `${hookWords} words, too long to read in 1 second` : `"${hook.slice(0, 50)}"`,
  );

  // 2. No labels or file names in the saved text (Copy caption removes labels, a pasted old file does not).
  // Our own handle line is left out: its @names are in English letters on the Nepali page too.
  const description = (v.description ?? "").split("\n").filter((l) => !l.startsWith(FOLLOW_MARK)).join("\n");
  const raw = [v.title ?? "", description].join("\n");
  const label = LABEL.test(raw);
  const file = FILE_NAME.test(raw);
  add("fbClean", "Caption has no labels or file names", !label && !file, label ? 'has a "TITLE:"-style label: paste only from Copy caption' : file ? "has a file name in it" : "clean");

  // 3. The caption is in this page's language (posts went to the wrong-language page before).
  const text = stripLabels(raw);
  const dev = devanagariLetterShare(text);
  const langOk = text.trim() === "" ? false : v.language === "ne" ? dev >= 0.5 : dev < 0.2;
  add("fbLanguage", "Caption is in the page's language", langOk, text.trim() === "" ? "no caption" : `${Math.round(dev * 100)}% Devanagari (${v.language === "ne" ? "Nepali page" : "English page"})`);

  // 4. The first caption line is the hook, short enough to show before "See more".
  const firstLine = stripLabels(v.title ?? "").split("\n")[0]?.trim() ?? "";
  const lineOk = firstLine.length > 0 && firstLine.length <= FB_FIRST_LINE_MAX && hookIsStrong(firstLine);
  add(
    "fbFirstLine",
    "First caption line is a short hook",
    lineOk,
    !firstLine ? "no title" : firstLine.length > FB_FIRST_LINE_MAX ? `${firstLine.length} characters, cut off by "See more"` : !hookIsStrong(firstLine) ? "no number or comparison" : `${firstLine.length} characters`,
  );

  // 5. 3-5 hashtags that belong to the video (more looks like spam).
  const tags = v.hashtags.filter((h) => h.replace(/^#/, "").trim()).length;
  add("fbHashtags", "3 to 5 hashtags", tags >= 3 && tags <= 5, `${tags} hashtags`);

  const score = items.filter((i) => i.ok).length;
  return { score, total: items.length, items };
}
