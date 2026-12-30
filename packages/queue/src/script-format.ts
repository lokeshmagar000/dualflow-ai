/**
 * SCRIPT STORE, part 1: the text the owner pastes (written by the script-only Claude Code project), and its checks.
 *
 *   readScripts(text)      the pasted block -> scripts, or a plain-words reason why it can not be read
 *   checkScript(script)    errors (it can not be added) and warnings (look at it first)
 *   researchFromScript, variantFromScript   the same shapes that the AI steps save, so voice and render need no change
 *
 * No AI and no database here. The same file is bundled into the tool that the Claude Code project runs before it shows a
 * script (tools/script-pack), so a script that passes there also passes here.
 *
 * THE LOCK is a short fingerprint of the whole script. One changed letter gives another lock, so a script that was cut or
 * changed after it was approved is noticed. It is not a secret and proves nothing about who wrote it.
 */
import { createHash } from "node:crypto";
import { z } from "zod";
import { compareValue, followLine, LANGUAGES, numbersIn, nepaliSpokenNumbers, postHashtags, postTextDigits, RETENTION_MAX_WORDS, RETENTION_MIN_WORDS, socialTagsOn, spokenNumbers, spokenWordCount, TITLE_MAX, titleLength, unsupportedNumbers, type Language } from "@dualflow/shared";

export const SCRIPT_FORMAT = "dualflow-scripts/1";
/** More than this in one paste is most likely a mistake. */
export const MAX_SCRIPTS = 12;
export const MAX_PASTE_CHARS = 250_000;

const text = (min: number, max: number) => z.string().transform((s) => s.normalize("NFC").trim()).pipe(z.string().min(min).max(max));
const optional = (max: number) => text(0, max).default("");
/** Only real web addresses: they become links on the dashboard. */
const webAddress = z.string().trim().max(800).url().refine((u) => /^https?:\/\//i.test(u), "must start with http:// or https://");

const Picture = z.object({
  /** Plain English: what the picture must clearly show. The picture check rejects a picture without it. */
  show: text(8, 300),
  /** 2-5 English words for the photo and video sites. */
  search: text(3, 80),
});

const Scene = z.object({
  purpose: z.enum(["hook", "point", "example", "open_loop", "payoff", "loop_back"]),
  ne: text(3, 400),
  en: text(3, 400),
  /** Which facts this line says (1 = the first one). Empty for a line that claims nothing. */
  facts: z.array(z.number().int().min(1)).max(10).default([]),
  picture: Picture.extend({
    /** Simpler words, used when `search` finds nothing. */
    backup: text(2, 60),
    /** Another view of the same thing, for a long line. */
    other: optional(80),
    /** The exact English name, only when the line names ONE real place, animal or object. */
    named: optional(80),
    similar: optional(80),
    shot: z.enum(["", "wide", "close", "macro", "aerial", "underwater", "tracking", "detail", "map", "archive"]).default(""),
    /** VIDEO IDEA (docs/video-ideas.md): the camera on this picture, and how it comes in. Empty = DualFlow chooses, as before. */
    move: z.enum(["", "push", "pull", "panLeft", "panRight", "rise", "dolly", "still"]).default(""),
    transition: z.enum(["", "cut", "blur", "zoom", "whip", "light", "flash"]).default(""),
  }),
});

const OneLanguage = z.object({
  title: text(5, 90),
  description: text(20, 1500),
  hashtags: z.array(text(2, 50)).min(2).max(10),
  thumbnail: text(2, 60),
  hookLines: z.array(text(2, 40)).min(1).max(2),
  hookHighlight: z.number().int().min(0).max(1).default(0),
  topicChip: text(2, 40),
  /** Key words copied from the lines, one word each. */
  emphasis: z.array(text(1, 40)).max(16).default([]),
  popText: optional(40),
  payoffText: optional(40),
  followText: optional(60),
  /** The easy question for the pinned comment. */
  question: text(5, 200),
});

/**
 * VIDEO IDEA (docs/video-ideas.md): how this video should be made. All optional, empty = as before.
 * strict: a key that DualFlow does not know is an error, so an idea is never lost without a word.
 */
const Direction = z
  .object({
    /** The idea of the video in words, for people. It changes nothing by itself. */
    idea: optional(600),
    /** The ONE thing this video tries, to compare the views later. For people too. */
    testing: optional(160),
    /** How long one picture stays after the first 8 seconds. */
    pace: z.enum(["", "calm", "normal", "fast"]).default(""),
    /** The thumbnail's own picture. Without it: the same idea as the opening. */
    thumbnail: Picture.optional(),
  })
  .strict();

const Kind = z.enum(["person", "animal", "place", "thing"]);
const Choice = z.object({ word: text(1, 40), label: text(1, 24) });

export const ScriptSchema = z.object({
  id: z.string().trim().regex(/^[a-z0-9][a-z0-9-]{2,59}$/, "small letters, numbers and - only"),
  /** What sort of story it is, to compare views later. */
  kind: z.enum(["animal", "place", "person", "culture", "history", "money", "daily-life", "science", "other"]),
  topic: text(5, 180),
  /** The ONE thing a camera can film that the whole video is about, in English. */
  subject: text(3, 120),
  place: optional(120),
  people: optional(120),
  /** Only when the whole video is about ONE real person: the title of their English Wikipedia page. */
  person: optional(80),
  mood: z.enum(["", "mystery", "pride", "wonder", "calm", "tension", "sad"]).default(""),
  grade: z.enum(["", "wildlife", "ocean", "mountain", "sky", "history", "culture", "city", "science"]).default(""),
  facts: z.array(z.object({ claim: text(10, 700), sources: z.array(webAddress).max(8), note: optional(600) })).min(1).max(20),
  opening: Picture,
  direction: Direction.optional(),
  scenes: z.array(Scene).min(4).max(10),
  extraPictures: z.array(Picture).max(12).default([]),
  /** Other real things a line names: their picture shows on the word. */
  mentions: z.array(z.object({ scene: z.number().int().min(1), ne: text(1, 40), en: text(1, 40), name: text(2, 80), kind: Kind })).max(4).default([]),
  /** Only when the last line asks to choose between two real things. */
  choices: z.array(z.object({ ne: Choice, en: Choice, name: text(2, 80), kind: Kind })).max(2).default([]),
  cards: z.array(z.object({ scene: z.number().int().min(1), kind: z.enum(["number", "year", "date", "time"]), big: text(1, 20), ne: text(1, 40), en: text(1, 40) })).max(3).default([]),
  ne: OneLanguage,
  en: OneLanguage,
  lock: z.string().trim().regex(/^[0-9a-f]{16}$/, "is missing or not complete"),
});
export type StoreScript = z.infer<typeof ScriptSchema>;

/* ---------------------------------------------------------------- the lock */

/** The same text for the same content, whatever the order of the keys. */
function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object") {
    const entries = Object.entries(value).filter(([, v]) => v !== undefined).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonical(v)}`).join(",")}}`;
  }
  return JSON.stringify(value ?? null);
}

export function lockOf(script: Record<string, unknown>): string {
  const { lock: _lock, ...rest } = script;
  return createHash("sha256").update(canonical(rest).normalize("NFC")).digest("hex").slice(0, 16);
}

/* ---------------------------------------------------------------- reading the paste */

export type ReadScript = { id: string; topic: string; script: StoreScript | null; raw: Record<string, unknown>; errors: string[] };
export type ReadResult = { problem: string; scripts: ReadScript[] };

const CUT = "The text is not complete, or it was changed on the way. Copy the whole block again, from the first { to the last }.";

/** "scenes.2.picture.show" -> "scene 3, picture, show" (people count from 1). */
function where(path: (string | number)[]): string {
  return path.map((p, i) => (typeof p === "number" ? String(p + 1) : typeof path[i + 1] === "number" ? p.replace(/s$/, "") : p)).join(", ").replace(/([a-z]), (\d)/gi, "$1 $2");
}

export function readScripts(pasted: string): ReadResult {
  const fail = (problem: string): ReadResult => ({ problem, scripts: [] });
  if (pasted.length > MAX_PASTE_CHARS) return fail("This text is too long for one paste. Paste 5-6 scripts at a time.");
  // Words around the block ("Here are your scripts: ```json ...") are left out.
  const from = pasted.indexOf("{");
  const to = pasted.lastIndexOf("}");
  if (from < 0) return fail("No script was found in this text. Copy the block that Claude Code gives you.");
  let block: unknown;
  try {
    block = JSON.parse(pasted.slice(from, to + 1));
  } catch {
    return fail(CUT);
  }
  const { format, count, scripts } = block as { format?: unknown; count?: unknown; scripts?: unknown };
  if (format !== SCRIPT_FORMAT) return fail(`This is not a DualFlow script block (it must say "format": "${SCRIPT_FORMAT}").`);
  if (!Array.isArray(scripts) || scripts.length === 0) return fail("There is no script in this block.");
  if (scripts.length > MAX_SCRIPTS) return fail(`${scripts.length} scripts in one paste is too many (at most ${MAX_SCRIPTS}).`);
  if (count !== scripts.length) return fail(CUT);
  const seen = new Set<string>();
  return {
    problem: "",
    scripts: scripts.map((item: unknown, i): ReadScript => {
      const raw = (item && typeof item === "object" && !Array.isArray(item) ? item : {}) as Record<string, unknown>;
      const id = typeof raw.id === "string" ? raw.id.slice(0, 60) : `script ${i + 1}`;
      const topic = typeof raw.topic === "string" ? raw.topic.slice(0, 180) : id;
      const parsed = ScriptSchema.safeParse(raw);
      const errors = parsed.success ? [] : parsed.error.issues.slice(0, 8).map((issue) => `${where(issue.path)}: ${issue.message}`);
      if (parsed.success && lockOf(raw) !== parsed.data.lock) errors.push("the lock does not fit: the script was changed or cut after it was locked. Ask Claude Code for this script again");
      if (seen.has(id)) errors.push("the same id is in this block twice");
      seen.add(id);
      return { id, topic, script: parsed.success ? parsed.data : null, raw, errors };
    }),
  };
}

/* ---------------------------------------------------------------- the checks */

const letters = (s: string) => s.match(/\p{L}/gu) ?? [];
const nepaliShare = (s: string) => letters(s).filter((c) => /[\u0900-\u097F]/.test(c)).length / Math.max(1, letters(s).length);
/** A digit the voice would have to read. The name "K2" is fine. */
const HAS_DIGIT = /(?<![\p{L}\p{M}\d])[0-9०-९]/u;
/** Things a voice should never read aloud. */
const NOT_SPOKEN = /[#*_~`[\]{}<>]|\p{Extended_Pictographic}|https?:/u;
const bigNumbers = (s: string) => new Set([...numbersIn(s), ...spokenNumbers(s), ...nepaliSpokenNumbers(s)].filter((n) => Number(n) > 12));

/** What a person must hear about this script. Errors stop it; warnings do not. It can not tell if a fact is TRUE. */
export function checkScript(s: StoreScript): { errors: string[]; warnings: string[] } {
  const errors: string[] = [];
  const warnings: string[] = [];
  const claims = s.facts.map((f) => f.claim);

  s.facts.forEach((f, i) => {
    const sites = new Set(f.sources.map((u) => new URL(u).hostname.replace(/^www\./, "")));
    if (sites.size === 0) errors.push(`fact ${i + 1} has no source`);
    else if (sites.size === 1) warnings.push(`fact ${i + 1} has only one source (${[...sites][0]})`);
  });

  s.scenes.forEach((scene, i) => {
    const n = i + 1;
    if (nepaliShare(scene.ne) < 0.6) errors.push(`scene ${n}: the Nepali line is not in Nepali letters`);
    if (nepaliShare(scene.en) > 0) errors.push(`scene ${n}: the English line has Nepali letters`);
    for (const f of scene.facts) if (f > s.facts.length) errors.push(`scene ${n} points to fact ${f}, and there are only ${s.facts.length}`);
    for (const language of LANGUAGES) {
      const line = scene[language];
      const name = language === "ne" ? "Nepali" : "English";
      if (HAS_DIGIT.test(line)) errors.push(`scene ${n}, ${name}: write the number as words (the voice reads digits badly)`);
      if (NOT_SPOKEN.test(line)) errors.push(`scene ${n}, ${name}: there is a sign the voice can not read`);
      const wrong = unsupportedNumbers([line], claims);
      if (wrong.length) errors.push(`scene ${n}, ${name}: ${wrong.join(", ")} is not in the facts`);
      if (spokenWordCount([line]) > 24) warnings.push(`scene ${n}, ${name}: a long line for one picture`);
    }
    const [a, b] = [bigNumbers(scene.ne), bigNumbers(scene.en)];
    if ([...a].some((x) => !b.has(x)) || [...b].some((x) => !a.has(x))) warnings.push(`scene ${n}: Nepali and English do not say the same number`);
    if ((a.size || b.size) && !scene.facts.length) warnings.push(`scene ${n} says a number but names no fact`);
  });
  if (s.scenes[0]!.purpose !== "hook") errors.push('scene 1 must be the "hook"');

  for (const language of LANGUAGES) {
    const t = s[language];
    const name = language === "ne" ? "Nepali" : "English";
    const written = { title: t.title, description: t.description, thumbnail: t.thumbnail, "hook text": t.hookLines.join(" "), "pop text": t.popText, "payoff text": t.payoffText };
    for (const [field, value] of Object.entries(written)) {
      const wrong = unsupportedNumbers([value], claims);
      if (wrong.length) errors.push(`${name} ${field}: ${wrong.join(", ")} is not in the facts`);
    }
    if (language === "ne" && nepaliShare(t.title) < 0.5) errors.push("the Nepali title is not in Nepali letters");
    if (titleLength(t.title) > TITLE_MAX) warnings.push(`${name} title: ${titleLength(t.title)} characters, phones cut it after about ${TITLE_MAX}`);
    if (t.hookHighlight >= t.hookLines.length) errors.push(`${name}: hookHighlight points to a hook line that is not there`);
    const lines = s.scenes.map((x) => x[language]);
    const words = spokenWordCount(lines);
    // The voice's own speed is brought to 25-30 s later, so only a clear miss is told.
    if (words > RETENTION_MAX_WORDS[language] * 1.15) warnings.push(`${name}: ${words} words, probably over 30 seconds`);
    if (words < RETENTION_MIN_WORDS[language] * 0.85) warnings.push(`${name}: ${words} words, probably under 25 seconds`);
    const missing = t.emphasis.filter((w) => !lines.some((l) => l.includes(w)));
    if (missing.length) warnings.push(`${name}: these key words are not in the lines and will not be marked: ${missing.join(", ")}`);
    for (const m of s.mentions) if (!s.scenes[m.scene - 1]?.[language].includes(m[language])) errors.push(`${name}: "${m[language]}" (mentions) is not said in scene ${m.scene}`);
    if (s.choices.length && !(s.choices.length === 2 && /[?？]\s*$/.test(lines.at(-1)!) && s.choices.every((c) => lines.at(-1)!.includes(c[language].word)))) {
      errors.push(`${name}: choices need exactly 2 things that the last question names`);
    }
  }
  const cardScenes = s.cards.map((c) => c.scene);
  if (new Set(cardScenes).size !== cardScenes.length) errors.push("two number cards on one scene");
  for (const c of s.cards) {
    if (c.scene > s.scenes.length) errors.push(`a card points to scene ${c.scene}, which is not there`);
    const value = compareValue(c.big);
    // Small numbers are only words in a line, but on a card they are a claim.
    const small = value !== null && value <= 12 && c.kind !== "date" && c.kind !== "time" && !claims.some((x) => [...numbersIn(x), ...spokenNumbers(x)].includes(String(value)));
    if (small || unsupportedNumbers([], claims, [c.big]).length) errors.push(`the card "${c.big}" is not in the facts`);
  }
  return { errors: [...new Set(errors)], warnings: [...new Set(warnings)] };
}

/* ---------------------------------------------------------------- script -> story */

/** What the research step saves on the story (packages/ai/src/research.ts). */
export function researchFromScript(s: StoreScript) {
  // A story about one real person: their real photo on the first line, and on every line whose picture is that person.
  const showsPerson = (named: string, i: number) => Boolean(s.person) && (i === 0 || named === s.person);
  return {
    visualPlan: s.scenes.map((x, i) => ({
      purpose: x.purpose,
      idea: x.en,
      visualQuery: x.picture.search,
      backupQuery: x.picture.backup,
      altQuery: x.picture.other,
      newsPhoto: showsPerson(x.picture.named, i) ? s.person : "",
      mustShow: x.picture.show,
      proves: "",
      named: showsPerson(x.picture.named, i) ? "" : x.picture.named,
      similar: x.picture.similar,
      shot: x.picture.shot,
      move: x.picture.move,
      transition: x.picture.transition,
    })),
    research: {
      summary: s.en.description,
      facts: s.facts.map((f) => ({ claim: f.claim, sourceUrl: f.sources[0] ?? "" })),
      thumbnailQuery: s.opening.search,
      focus: s.subject,
      broll: s.extraPictures.map((p) => ({ query: p.search, mustShow: p.show })),
      subject: s.subject,
      heroShot: { query: s.opening.search, mustShow: s.opening.show },
      place: s.place,
      people: s.people,
      grade: s.grade,
      mood: s.mood,
      direction: s.direction ?? null,
      chapters: [],
      person: s.person,
      hookMoments: [],
      personHeadlines: [],
      sources: [...new Set(s.facts.flatMap((f) => f.sources))].slice(0, 12).map((url) => ({ url, title: new URL(url).hostname.replace(/^www\./, "") })),
      factsChecked: false,
      avoidNumbers: [],
    },
  };
}

const FOLLOW: Record<Language, string> = { ne: "थप तथ्यका लागि फलो गर्नुहोस्", en: "Follow for more facts" };

/** What the script step saves for one language. The spoken lines are copied letter for letter. */
export function variantFromScript(s: StoreScript, language: Language) {
  const t = s[language];
  const lines = s.scenes.map((x) => x[language]);
  const last = lines.at(-1)!;
  const posted = postTextDigits({
    title: t.title,
    // Our own handles, as on every other video (the Upload buttons post the saved text).
    description: socialTagsOn() ? `${t.description}\n\n${followLine(language)}` : t.description,
    hashtags: socialTagsOn() ? postHashtags(t.hashtags, language) : t.hashtags,
  });
  return {
    ...posted,
    thumbnailHeadline: t.thumbnail,
    scenes: s.scenes.map((x, i) => ({ order: i + 1, purpose: x.purpose, text: x[language] })),
    style: {
      hookLines: t.hookLines,
      hookHighlight: t.hookHighlight,
      topicChip: t.topicChip,
      emphasis: t.emphasis.filter((w) => lines.some((l) => l.includes(w))),
      cards: s.cards.map((c) => ({ order: c.scene, kind: c.kind, big: c.big, small: c[language] })),
      followText: t.followText || FOLLOW[language],
      popText: t.popText,
      payoffText: t.payoffText,
      previousEpisode: null,
      newsCards: [],
      people: [],
      mentions: s.mentions.map((m) => ({ order: m.scene, word: m[language].split(/\s+/)[0]!, name: m.name, kind: m.kind })),
      // The side of the screen follows the order in which the voice says them.
      choices: s.choices.map((c) => ({ ...c[language], name: c.name, kind: c.kind })).sort((a, b) => last.indexOf(a.word) - last.indexOf(b.word)),
      chapterTitles: [],
      shortHooks: [],
      commentQuestion: t.question,
      series: null,
    },
  };
}

