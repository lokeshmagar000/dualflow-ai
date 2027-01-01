/**
 * FACEBOOK CHECK and YOUTUBE CHECK (2026-12-31; the first Facebook check is from 2026-12-06).
 *
 * They look at the text and the length of a finished short BEFORE it is posted. They can not see the picture (that is the
 * video check) and they do not know how many views it will get: 5/5 = "nothing here is wrong", not "this will do well".
 *
 * Why the old one was replaced: it wanted a number or a comparison in the frame 1 text and in the title. The approved
 * scripts say one clear surprise instead ("Yaks give no milk"), so nearly all of them got 3/5 with nothing wrong.
 *
 * Where each point comes from is in docs/platform-checks.md: a platform's own page, or only our own choice.
 * A point of our own choice stops counting when the numbers of our videos speak against it (learning.ts).
 *
 * Pure function, no AI calls, works for old videos too (it reads what is already saved).
 */
import { FOLLOW_MARK } from "./brand";
import { hasComparison, isSlowOpener, namesSubject, repeatsTitle, stripLabels, subjectWords } from "./content-rules";
import { hookLabelProblem } from "./hook-rules";

export type CheckItem = {
  key: string;
  label: string;
  ok: boolean;
  note: string;
  /** Our own videos speak against this point: it is shown, but it does not count. */
  paused?: boolean;
};
export type PlatformCheck = { score: number; total: number; items: CheckItem[] };
export type PlatformChecks = { facebook: PlatformCheck; youtube: PlatformCheck };

export type PlatformCheckInput = {
  language: "ne" | "en";
  /** The big text on frame 1 (style.hookLines); empty = the video used its title instead. */
  hookLines: string[];
  /** The first spoken line. Empty = not known (an old video): that point is then not asked. */
  firstLine?: string | null;
  title: string | null;
  description: string | null;
  hashtags: string[];
  durationSec?: number | null;
};

/** Facebook shows about one line of a Reel's caption before "See more"; keep the hook inside it. */
export const FB_FIRST_LINE_MAX = 100;
/** More words than this on frame 1 cannot be read in the first second. */
export const HOOK_MAX_WORDS = 8;
/** YouTube takes 100 characters; ours stay shorter, so the end is not cut off on a phone. */
export const YT_TITLE_MAX = 60;
/** The first spoken sentence: about 4 seconds. */
export const YT_FIRST_WORDS = 12;
/** Facebook pays nothing for a video under 10 s (creators.facebook.com, March 2026). 60 is our own limit for a short. */
export const LENGTH_SEC = { min: 10, max: 60 };

/** Points about a real fault (wrong page, a leaked label). Views never switch these off. */
export const HARD_CHECKS = new Set(["fbLanguage", "fbClean", "ytLanguage"]);

/** Labels and file names that leaked into captions before (old zip text file, wrong paste). */
const LABEL = /^\s*(TITLE|DESCRIPTION|HASHTAGS|CAPTION|PINNED COMMENT[^:]*)\s*:/im;
const FILE_NAME = /\b[\w-]+\.(mp4|mov|m4v|webm|txt|jpe?g|png)\b|\b(NEPALI|ENGLISH)-[\w-]+/i;
/** Asking for a reaction instead of telling something. */
const BAIT = /\b(watch (till|until|to) the end|wait for (it|the end)|tag (a friend|someone)|share (this )?(with|if)|like if|comment (yes|below to))\b|अन्त्यसम्म हेर्नु|सेयर गर्नुहोस्|साथीलाई ट्याग/i;
/** Names the topic and says nothing about it. */
const EMPTY_OPENER = /^\s*(meet|introducing|all about|facts about)\b/i;
/** Nepali text on screen often stops at a participle ("आमा बन्न आएकी") or says "the same" without a verb. */
const FULL_NE = /(एको|एकी|एका|ेको|ेकी|ेका)$|एउटै|उस्तै/;

const LABEL_MAX_WORDS = 4;

const words = (text: string) => text.split(/\s+/).filter(Boolean);

/** Share (0-1) of letters that are Devanagari. Spaces, digits and symbols do not count. */
export function devanagariLetterShare(text: string): number {
  const letters = text.match(/\p{L}|\p{M}/gu) ?? [];
  if (letters.length === 0) return 0;
  const dev = letters.filter((ch) => /[ऀ-ॿ]/.test(ch)).length;
  return dev / letters.length;
}

/** What is wrong with a hook, or "". It must tell or ask something; a number is not needed. */
export function hookProblem(text: string): string {
  const t = text.normalize("NFC").trim();
  if (!t) return "no text";
  if (isSlowOpener(t) || EMPTY_OPENER.test(t)) return `a slow start: "${t.slice(0, 50)}"`;
  if (/[?？]/.test(t) || hasComparison(t) || FULL_NE.test(t.replace(/[।!."']+$/, ""))) return "";
  // The verb list of the hook rules misses rare verbs ("Electric Cars Lead ..."), so only a short line is called a name.
  return words(t).length <= LABEL_MAX_WORDS && hookLabelProblem(t) ? `only a name, it says nothing yet: "${t.slice(0, 50)}"` : "";
}

/** `paused` = the points that our own numbers speak against (pausedChecks in learning.ts). */
export function platformChecks(v: PlatformCheckInput, paused: ReadonlySet<string> = new Set()): PlatformChecks {
  const check = () => {
    const items: CheckItem[] = [];
    const add = (key: string, label: string, problem: string, good: string) =>
      items.push({ key, label, ok: !problem, note: problem || good, ...(paused.has(key) && !HARD_CHECKS.has(key) ? { paused: true } : {}) });
    const done = (): PlatformCheck => {
      const counted = items.filter((i) => !i.paused);
      return { score: counted.filter((i) => i.ok).length, total: counted.length, items };
    };
    return { add, done };
  };

  const title = stripLabels(v.title ?? "").split("\n")[0]?.trim() ?? "";
  // Our own handle line and the credits are left out: names in English letters stand on the Nepali page too.
  const own = (v.description ?? "").split("\n").filter((l) => !l.startsWith(FOLLOW_MARK) && !l.startsWith("📷")).join("\n");
  const raw = [v.title ?? "", own].join("\n");
  const text = stripLabels(raw);
  const dev = devanagariLetterShare(text);
  const languageProblem = !text.trim()
    ? "no text"
    : (v.language === "ne" ? dev >= 0.5 : dev < 0.2)
      ? ""
      : `${Math.round(dev * 100)}% Devanagari on the ${v.language === "ne" ? "Nepali" : "English"} page`;
  const tags = v.hashtags.map((h) => h.replace(/^#/, "").trim()).filter(Boolean);
  const length = v.durationSec == null ? null : Math.round(v.durationSec);
  const lengthProblem = length === null || (length >= LENGTH_SEC.min && length <= LENGTH_SEC.max) ? "" : `${length} seconds (${LENGTH_SEC.min} to ${LENGTH_SEC.max} is right)`;
  const lengthGood = length === null ? "length not known" : `${length} seconds`;

  /* ---------------- Facebook: many people scroll with the sound off, so the text has to carry it ---------------- */
  const fb = check();
  const onScreen = (v.hookLines.some((l) => l?.trim()) ? v.hookLines : [v.title ?? ""]).join(" ").trim();
  const n = words(onScreen).length;
  fb.add("fbHook", "Frame 1 text works with the sound off", !onScreen ? "no text on frame 1" : n > HOOK_MAX_WORDS ? `${n} words, too long to read in 1 second` : hookProblem(onScreen), `"${onScreen.slice(0, 50)}"`);
  fb.add("fbFirstLine", "First caption line is a short hook", !title ? "no title" : title.length > FB_FIRST_LINE_MAX ? `${title.length} characters, cut off by "See more"` : hookProblem(title), `${title.length} characters`);
  const bait = BAIT.exec(text)?.[0];
  fb.add(
    "fbClean",
    "Caption is clean, with 3 to 5 hashtags",
    LABEL.test(raw) ? 'has a "TITLE:"-style label: paste only from Copy caption' : FILE_NAME.test(raw) ? "has a file name in it" : bait ? `asks for a reaction ("${bait}")` : tags.length < 3 || tags.length > 5 ? `${tags.length} hashtags` : "",
    "clean",
  );
  fb.add("fbLanguage", "Caption is in the page's language", languageProblem, "right language");
  fb.add("fbLength", "Length fits a Reel", lengthProblem, lengthGood);

  /* ---------------- YouTube: the first seconds decide "viewed or swiped away"; search reads title and text ---------------- */
  const yt = check();
  if (v.firstLine?.trim()) {
    const first = v.firstLine.trim().split(/(?<=[।?!.])\s+/)[0]!;
    const w = words(first).length;
    yt.add("ytStart", "The first sentence says it at once", w > YT_FIRST_WORDS ? `${w} words before the first stop` : hookProblem(first), `${w} words`);
  }
  yt.add("ytTitle", "Title is short and tells or asks something", !title ? "no title" : title.length > YT_TITLE_MAX ? `${title.length} characters (up to ${YT_TITLE_MAX})` : /#/.test(title) ? "has a hashtag in it" : hookProblem(title), `${title.length} characters`);
  // YouTube shows up to 3 hashtags above the title, and a tag that does not fit the video can get it removed.
  const subject = subjectWords(title, own, v.firstLine);
  // "EV" is too short for subjectWords, so #EVNepal looked wrong although the text says "(EV)" (1 Jan 2027).
  const shortNames = `${title} ${own} ${v.firstLine ?? ""}`.match(/(?<![A-Za-z])[A-Z]{2,5}(?![A-Za-z])/g) ?? [];
  const tagFitsText = tags.length > 0 && (shortNames.some((s) => tags[0]!.startsWith(s)) || namesSubject(tags[0]!, subject) || subject.some((s) => tags[0]!.toLowerCase().includes(s) || (tags[0]!.length >= 3 && s.startsWith(tags[0]!.toLowerCase()))));
  const firstOwn = own.split("\n").find((l) => l.trim())?.trim() ?? "";
  yt.add(
    "ytText",
    "Description adds something, first hashtag names the subject",
    !firstOwn ? "no description" : !title.endsWith("?") && own.trim().length <= title.length + 20 && repeatsTitle(firstOwn, title) ? "the description only repeats the title" : !tags.length ? "no hashtags" : !tagFitsText ? `#${tags[0]} is not in the title or the text` : "",
    `${own.trim().length} characters, #${tags[0]}`,
  );
  yt.add("ytLanguage", "Title and text are in the channel's language", languageProblem, "right language");
  yt.add("ytLength", "Length fits a Short", lengthProblem, lengthGood);

  return { facebook: fb.done(), youtube: yt.done() };
}
