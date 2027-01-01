/**
 * STYLE V2: turn one video's data into the props for VideoV2.tsx, and write the
 * code-made music and sound effects into the job folder.
 *
 * Where each effect goes (see the style guide):
 *   hit     frame 1 (hook text slams in) and the "payoff" line (biggest surprise)
 *   whoosh  every picture change
 *   pop     every key word sticker
 *   ding    when the number card appears
 *   riser   1.2 s before the payoff line
 */
import { versusSounds } from "./versus";
import { execFile } from "node:child_process";
import { copyFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { ambienceFor, nepaliSpokenNumbers, numbersIn, spokenNumbers } from "./cinema";
import { firstSecondsOn, nepaliDigits, subjectRulesOn, hashOf, placeLabel, placesIn, type NepalPlace, type StoryMood } from "@dualflow/shared";
import { moodMusic, toStereoWav } from "./mood-music";
import { ambience, ding, heartbeat, hit, impact, musicBed, newsBed, newsSting, pop, riser, toWav, whoosh } from "./sfx";
import type { Media, VideoWord } from "./types";
import { BEAT_TEXT_MS, LOOKS, PAYOFF_POP_MS, plain, type LookName, type CameraMove, type Grade, type TransitionKind, type V2Beat, type V2Card, type V2CardKind, type V2NewsCard, type V2Props, type V2Shot } from "./v2types";

/** The on-screen text the script step saves for each video (Variant.style). */
export type V2Text = {
  hookLines: string[];
  hookHighlight: number;
  topicChip: string;
  emphasis: string[];
  /** 0-3 animated cards, each tied to a spoken line (order). */
  cards: { order: number; kind?: V2CardKind; big: string; small: string }[];
  /** Older scripts saved one number card here. */
  numberCard?: { order: number; big: string; small: string };
  followText: string;
  /** FIX LIST (2026-12-10): 1-3 words that pop on screen at second 4 (the "why" key word). */
  popText?: string;
  /** FIX LIST (owner's Sherpa sample): 2-4 words that pop when the payoff line starts. */
  payoffText?: string;
  /** News / politics videos: the news graphics the script asked for (pictures not downloaded yet). */
  newsCards?: {
    order: number;
    kind: V2NewsCard["kind"];
    title: string;
    by: string;
    person: string;
    date: string;
    from: string;
    to: string;
    countries: string[];
    points: { when: string; label: string }[];
  }[];
  /** News / politics videos: people named in the narration (their photo shows when the name is said). */
  people?: { order: number; person: string; name: string; role: string }[];
  /** CLIP FLOW: other real things the narration names; their picture cuts in on `word`. */
  mentions?: { order: number; word: string; name: string; kind: "person" | "animal" | "place" | "thing" }[];
  /** VERSUS ENDING: the two things the last question lets the viewer choose from, in spoken order. Empty = no such question. */
  choices?: { word: string; label: string; name: string; kind: "person" | "animal" | "place" | "thing" }[];
  /** FULL VIDEO: one title per chapter (same order as the research chapters), in this language. */
  chapterTitles?: string[];
  /** Growth plan: the easy question for the pinned comment. */
  commentQuestion?: string;
  /** V3 series shorts: the previous episode ("Nepal Fact #5" + its title) for the pinned comment. Not shown in the video. */
  previousEpisode?: { label: string; title: string } | null;
  /** Growth series episode: label "Nepal Fact #12", the playlist name and the badge colours. */
  series?: { id: string; episode: number; label: string; playlist: string; color: string; ink: string } | null;
};

/** A news graphic before it is timed: `order` = its spoken line; `say` = (photos) the name to wait for. */
export type NewsCardInput = Omit<V2NewsCard, "startMs" | "endMs"> & { order: number; say?: string };

/**
 * When the big hook text is really gone: it stays 2.6 s and then fades in 0.3 s; at 2.85 s nothing of it can be seen (VideoV2, HOOK_HOLD).
 * Cards used to start at 2.7 s, on top of the fading text (2026-12-25, "50 MILLION YEARS AGO" under a rolling "00").
 */
export const HOOK_GONE_MS = 2850;

/** Guess the card kind from its text when the script did not say. */
export function cardKind(big: string, kind?: string): V2CardKind {
  if (kind === "number" || kind === "year" || kind === "date" || kind === "time") return kind;
  if (/^\d{1,2}:\d{2}/.test(big.trim())) return "time";
  if (/^(1[0-9]|20)\d{2}$/.test(big.trim())) return "year";
  return "number";
}

/* ---------------------------------------------- SUBJECT RULES (C): cards on the spoken word */

const DEVA_DIGITS = "०१२३४५६७८९";
const ascii = (t: string) => t.replace(/[०-९]/g, (d) => String(DEVA_DIGITS.indexOf(d)));

/** Month names a script may write (English, Nepali spelling of English months, Bikram Sambat months). */
const MONTHS =
  /\b(jan(uary)?|feb(ruary)?|mar(ch)?|apr(il)?|may|june?|july?|aug(ust)?|sep(t(ember)?)?|oct(ober)?|nov(ember)?|dec(ember)?|baisakh|jestha|asar|ashadh|shrawan|saun|bhadra|bhadau|asoj|ashwin|kartik|mangsir|poush|push|magh|falgun|phagun|chaitra|chait)\b|जनवरी|फेब्रुअरी|मार्च|अप्रिल|मे|जुन|जुलाई|अगस्ट|सेप्टेम्बर|अक्टोबर|नोभेम्बर|डिसेम्बर|बैशाख|वैशाख|जेठ|असार|साउन|श्रावण|भदौ|असोज|कात्तिक|कार्तिक|मंसिर|मङ्सिर|पुस|पौष|माघ|फागुन|चैत/i;

/**
 * Like cardKind, but also finds dates ("16 December 1962", "पुस १६") and clock times
 * ("4 PM", "बिहान ४ बजे", "10:30") that the script did not mark.
 */
export function cardKindAuto(big: string, kind?: string): V2CardKind {
  const k = cardKind(big, kind);
  // "2026" is a year, also in Nepali digits and also when the script called it a number: a year never counts up.
  if (k === "number" && /^(19|20)\d{2}$/.test(ascii(big).trim())) return "year";
  if (kind || k !== "number") return k;
  const t = ascii(big);
  if (MONTHS.test(t) && /\b\d{1,2}\b/.test(t)) return "date";
  if (/\b\d{1,2}\s*(am|pm|a\.m\.|p\.m\.)/i.test(t) || /\d{1,2}\s*बजे/.test(t)) return "time";
  return "number";
}

/**
 * When the voice SAYS the card's number (or date / time): the start of the first word in the
 * line whose digits are part of the card ("8,849" in the card -> the word "8,849m"). For a date
 * without such a word, the month name. Undefined when the line never says it (the caller then
 * keeps the old timing).
 */
export function cardSpokenAt(big: string, words: VideoWord[], line: { startMs: number; endMs: number }): number | undefined {
  const inLine = words.filter((w) => w.startMs >= line.startMs - 150 && w.startMs <= line.endMs);
  const digits = (t: string) => ascii(t).replace(/[^0-9]/g, "");
  const numbers = (ascii(big).match(/\d[\d,.]*/g) ?? []).map(digits).filter(Boolean);
  for (const w of inLine) {
    const d = digits(w.text);
    if (d && numbers.some((n) => n === d || (d.length >= 2 && n.startsWith(d)) || (n.length >= 2 && d.startsWith(n)))) return w.startMs;
  }
  const month = ascii(big).match(MONTHS)?.[0]?.toLowerCase();
  if (month) {
    const w = inLine.find((x) => ascii(x.text).toLowerCase().includes(month));
    if (w) return w.startMs;
  }
  // (Not the first number of the line: that is often ANOTHER number, so the old timing is safer.)
  return undefined;
}

export type V2Input = {
  job: { dir: string; url: (name: string) => string };
  language: "ne" | "en";
  audioFile: string;
  durationMs: number;
  words: VideoWord[];
  /** Spoken lines in order, with their plan purpose (hook, open_loop, payoff, loop_back...). */
  lines: { order: number; purpose: string | null; startMs: number; endMs: number }[];
  shots: { startMs: number; endMs: number; media: Media | null; move?: CameraMove; transition?: TransitionKind; focusPull?: boolean }[];
  /** CLIP FLOW: pictures that belong to a spoken word; the map may not cover them. */
  cutIns?: { startMs: number; endMs: number }[];
  text: Partial<V2Text> | null;
  /** Used when the script gave no hook text (older scripts). */
  fallbackHook: string;
  brand: string;
  brandTag: string;
  /** Politics videos: small "Source: ..." line shown under the topic chip. */
  source?: string;
  /** News / politics videos: the bar label, the date and the graphics (media already downloaded). */
  news?: { label: string; date: string; cards: NewsCardInput[]; plain?: boolean; overNumbers?: boolean } | null;
  /** Politics videos: the series name shown as a small label above the topic chip, e.g. "PM Files". */
  seriesChip?: string;
  /** FULL VIDEO: wide 16:9 (1920x1080) instead of a tall short. */
  wide?: boolean;
  /** FULL VIDEO: chapter titles, each shown when its first spoken line (`order`) starts. */
  chapters?: { order: number; title: string }[];
  /** Most number cards (a short has room for 3; a 5-minute video for more). */
  maxCards?: number;
  /** Replaces the "Follow for more facts" pill (null = no pill). */
  follow?: { atMs: number; text: string } | null;
  /** STORY MOOD: the feeling of the music. `seed` = the story, so each story has its own tune. Left out = the old music. */
  mood?: { name: StoryMood; seed: string } | null;
  /** CINEMATIC documentary look: the video's colour grade (null / left out = Style V2 look). */
  cinema?: { grade: Grade } | null;
  /** FIX LIST (2026-12-10): add the 4-second beat (zoom + text pop). Left out / false = no beat. */
  beat?: boolean;
  /** LOOKS: the design (lookFor). Left out = "documentary". Not used for news and full videos. */
  look?: LookName;
  /** MAP ZOOM: the one place this story is about (storyPlace). Left out / null = no map. */
  place?: NepalPlace | null;
  /** SHORT UPGRADES: the whole hook text on frame 1. Left out / false = it rises in as before. */
  hookFirstFrame?: boolean;
  /** VERSUS ENDING: the last question's two choices. Left out / null = the video ends as before. */
  versus?: V2Props["versus"];
};

/** Real recordings (CC0, see sounds/README.md) with the names of the code-made sounds they replace. */
const SOUNDS = path.join(path.dirname(fileURLToPath(import.meta.url)), "sounds");
const REAL_SOUNDS = ["whoosh", "pop", "riser", "impact", "ding"] as const;
const MAP_SOUNDS = ["map-zoom", "map-line", "map-pin", "map-bass"] as const;
const switchOn = (value: string | undefined) => (value ?? "").trim().toLowerCase() !== "off";
export const realSoundsOn = (env: Record<string, string | undefined> = process.env) => switchOn(env.REAL_SOUNDS);
export const countUpOn = (env: Record<string, string | undefined> = process.env) => switchOn(env.COUNT_UP);

/**
 * LOOKS: which design a story gets. Both languages of one story get the same. VIDEO_LOOKS = the names to choose from,
 * e.g. "documentary, cinema". Empty = "documentary", the look from before, until the owner has chosen.
 */
export function lookFor(seed: string, env: Record<string, string | undefined> = process.env): LookName {
  const names = (env.VIDEO_LOOKS ?? "").toLowerCase().split(/[\s,]+/).filter((n): n is LookName => (LOOKS as readonly string[]).includes(n));
  return names.length ? names[hashOf(`look:${seed}`) % names.length]! : "documentary";
}

/** MAP ZOOM: long enough to see Nepal and read the name; the shorter one when a card is close. */
const MAP_MS = [4000, 3300];
/** The pin lands at 70% of the map (MapZoom.tsx). */
const MAP_PIN = 0.7;

/**
 * When the map shows: the pin lands as the voice says the place. A place that is only named in the hook gets its map
 * right after the hook text. Never on top of another graphic, and never in the last 3 s (the loop). No free time = null.
 */
export function planMap(opts: { place: NepalPlace; words: VideoWord[]; durationMs: number; busy: { startMs: number; endMs: number }[] }): { startMs: number; endMs: number } | null {
  const said = placesIn(opts.words.map((w) => w.text)).filter((f) => f.place === opts.place).map((f) => opts.words[f.index]!.startMs);
  const from = HOOK_GONE_MS + 100;
  for (const at of said) {
    for (const length of MAP_MS) {
      const startMs = Math.max(from, Math.round(at - length * MAP_PIN));
      const endMs = startMs + length;
      if (endMs > opts.durationMs - 3000) continue;
      if (!opts.busy.some((b) => b.startMs < endMs + 100 && b.endMs > startMs - 100)) return { startMs, endMs };
    }
  }
  return null;
}

/** How long the follow pill stays on screen (VideoV2.tsx FollowPill). */
const FOLLOW_MS = 2600;

/** When the 4-second beat happens (ms). */
export const BEAT_MS = 4000;

/**
 * FIX LIST (2026-12-10): plan the "4-second beat" (zoom + text pop), because half the viewers left at 0:04-0:06.
 *   - at 4.0 s (a video under 7 s gets none);
 *   - the text = the script's popText, else a key word spoken between 3.2 s and 6.5 s, else none (zoom only);
 *   - a number card that already pops between 3.3 s and 5.3 s IS the text pop, so no second text on top of it.
 */
export function planBeat(opts: {
  durationMs: number;
  popText?: string;
  words: VideoWord[];
  emphasis: string[];
  cards: { startMs: number }[];
}): { atMs: number; text: string } | null {
  if (opts.durationMs < 7000) return null;
  const atMs = BEAT_MS;
  if (opts.cards.some((c) => c.startMs >= 3300 && c.startMs <= 5300)) return { atMs, text: "" };
  const own = (opts.popText ?? "").normalize("NFC").trim().split(/\s+/).filter(Boolean).slice(0, 3).join(" ");
  if (own) return { atMs, text: own };
  const key = new Set(opts.emphasis.map(plain));
  const word = opts.words.find((w) => w.startMs >= 3200 && w.startMs <= 6500 && key.has(plain(w.text)));
  return { atMs, text: word ? word.text.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{M}\p{N}]+$/gu, "") : "" };
}

/** Pop words are searched in this part of the video (ms): scene 2, right after the hook text has gone. */
const POP_FROM_MS = 3000;
const POP_TO_MS = 7000;

/**
 * FIRST 8 SECONDS (2026-12-22): the zoom stays at 4 s, but the text follows the voice.
 *   - It pops WHEN ITS WORDS ARE SPOKEN. Before, "TECTONIC COLLISION" popped while the voice said "Mount Everest...".
 *   - popText the voice does not say there is not shown; a key word spoken there is used instead, else zoom only.
 *   - Never while a number card is on screen. planBeat only looked at cards that START near 4 s, so a card that
 *     came at 2.7 s was still there and "GIANT GRASS" was drawn on top of "91 cm".
 */
export function planSpokenBeat(opts: {
  durationMs: number;
  popText?: string;
  words: VideoWord[];
  emphasis: string[];
  cards: { startMs: number; endMs: number }[];
}): V2Beat | null {
  if (opts.durationMs < 7000) return null;
  const zoomOnly = { atMs: BEAT_MS, text: "" };
  const near = opts.words.filter((w) => w.startMs >= POP_FROM_MS && w.startMs <= POP_TO_MS && plain(w.text));
  const free = (atMs: number) => !opts.cards.some((c) => c.startMs < atMs + BEAT_TEXT_MS && c.endMs > atMs);
  const show = (said: VideoWord[]) => ({
    atMs: BEAT_MS,
    // The words as the voice says them, without the comma or full stop around them.
    text: said.map((w) => w.text).join(" ").replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{M}\p{N}%]+$/gu, ""),
    textAtMs: said[0]!.startMs,
  });

  // 1. The script's popText, when the voice really says these words in a row.
  const wanted = wholeValue(opts.popText ?? "", 3).split(/\s+/).map(plain).filter(Boolean);
  for (let i = 0; wanted.length && i + wanted.length <= near.length; i++) {
    const said = near.slice(i, i + wanted.length);
    if (said.every((w, k) => plain(w.text) === wanted[k]) && free(said[0]!.startMs)) return show(said);
  }
  // 2. A key word of the scene that is spoken there.
  const key = new Set(opts.emphasis.map(plain));
  const word = near.find((w) => key.has(plain(w.text)) && free(w.startMs));
  return word ? show([word]) : zoomOnly;
}

const DEFAULT_FOLLOW = { en: "Follow for more facts", ne: "थप तथ्यका लागि फलो गर्नुहोस्" };
/** "Part 2", "part two", "भाग २", "दोस्रो भाग": no normal short has a next part (a series says "Nepal Fact #13"). */
const PART_PROMISE = /\bpart\s*(\d|two|three|ii)|\b(next|second) part\b|भाग\s*([\d०-९]|दुई|तीन)|(दोस्रो|अर्को)\s*भाग/i;

/** The words of the follow pill. A promise of a part that does not exist is replaced (test video of 2026-12-25). */
export function followPillText(text: string | undefined, language: "ne" | "en"): string {
  const said = (text ?? "").normalize("NFC").trim();
  return !said || PART_PROMISE.test(said) ? DEFAULT_FOLLOW[language] : said;
}

export async function prepareV2(input: V2Input): Promise<V2Props> {
  const { job, language, words, lines } = input;
  const t = input.text ?? {};
  const subjectOn = subjectRulesOn();

  const fx = { whoosh: whoosh(), pop: pop(), hit: hit(), riser: riser(), ding: ding() };
  for (const [name, s] of Object.entries(fx)) await writeFile(path.join(job.dir, `${name}.wav`), toWav(s));
  // A plain set of graphics (full facts / person video) is not a news video: normal music, no sting.
  const isNews = Boolean(input.news) && !input.news?.plain;
  // STORY MOOD: a stereo track that fits the feeling, with its own tune for each story. No mood = the old loop.
  const musicSeconds = input.durationMs / 1000 + 1;
  const mood = isNews ? null : input.mood;
  await writeFile(path.join(job.dir, "music.wav"), mood ? toStereoWav(moodMusic(mood.name, musicSeconds, mood.seed)) : toWav((isNews ? newsBed : musicBed)(musicSeconds)));
  if (isNews) await writeFile(path.join(job.dir, "sting.wav"), toWav(newsSting()));

  // Key words: only the ones really spoken (the AI sometimes changes a word).
  const spoken = new Set(words.map((w) => plain(w.text)));
  const emphasis = (t.emphasis ?? []).map(plain).filter((w) => w && spoken.has(w));

  const hookLines = (t.hookLines ?? []).filter(Boolean).slice(0, 2);
  const hook = hookLines.length
    ? { lines: hookLines, highlight: Math.min(hookLines.length - 1, Math.max(0, t.hookHighlight ?? 0)) }
    : { lines: [input.fallbackHook], highlight: 0 };

  const payoff = lines.find((l) => l.purpose === "payoff") ?? lines.at(-2);
  const loop = lines.find((l) => l.purpose === "open_loop") ?? lines[Math.floor(lines.length * 0.4)];
  // SHORT UPGRADES: a comparison says more than the single number of the same line.
  const graphicOrders = new Set(input.news?.overNumbers ? input.news.cards.map((c) => c.order) : []);
  const wanted = (t.cards?.length ? t.cards : t.numberCard ? [t.numberCard] : []).filter((c) => c.order > 0 && c.big && !graphicOrders.has(c.order));
  // Owner's rule (2026-12-15): a Nepali video shows ०-९. The script sometimes writes "355" on a card.
  const shownDigits = (text: string) => (language === "ne" ? nepaliDigits(text) : text);
  const used = new Set<number>();
  const cards: V2Card[] = [];
  for (const c of wanted.slice(0, input.maxCards ?? 3)) {
    const line = lines.find((l) => l.order === c.order);
    if (!line || used.has(line.order)) continue;
    // SUBJECT RULES (C): the card lands WHEN THE VOICE SAYS IT (it starts 0.15 s before the word),
    // not at the start of the line. Before (SUBJECT_RULES=off): 0.2 s after the line starts.
    const said = subjectOn ? cardSpokenAt(c.big, words, line) : undefined;
    const startMs = Math.max(said !== undefined ? said - 150 : line.startMs + 200, HOOK_GONE_MS); // never on top of the hook text
    if (startMs > line.endMs + 650) continue;
    used.add(line.order);
    const kind = subjectOn ? cardKindAuto(c.big, (c as { kind?: string }).kind) : cardKind(c.big, (c as { kind?: string }).kind);
    cards.push({ startMs, endMs: Math.max(line.endMs + 300, startMs + (kind === "number" ? 2200 : 2800)), big: shownDigits(c.big), small: shownDigits(c.small ?? ""), kind });
  }
  // Cards must not overlap: cut the earlier one short.
  cards.sort((a, b) => a.startMs - b.startMs);
  for (let i = 0; i + 1 < cards.length; i++) cards[i]!.endMs = Math.min(cards[i]!.endMs, cards[i + 1]!.startMs - 150);
  const emphasisSet = new Set(emphasis);

  const cine = input.cinema ?? null;
  let sfx: V2Props["sfx"];
  let cinema: V2Props["cinema"] = null;
  if (cine) {
    // CINEMATIC sound design: fewer, better-timed effects. A whoosh only where the picture really
    // moves (whip, zoom, flash), a soft pop on the first few key words, a bass impact (+ heartbeat
    // for nature topics) on the big reveal, and a quiet ambience of the place under everything.
    const kind = ambienceFor(cine.grade);
    for (const [name, s] of Object.entries({ impact: impact(), heartbeat: heartbeat() })) await writeFile(path.join(job.dir, `${name}.wav`), toWav(s));
    if (realSoundsOn()) for (const name of REAL_SOUNDS) await copyFile(path.join(SOUNDS, `${name}.wav`), path.join(job.dir, `${name}.wav`));
    if (kind) await writeFile(path.join(job.dir, "ambience.wav"), toWav(ambience(kind, input.durationMs / 1000 + 1)));
    const moving = new Set<TransitionKind>(["whip", "zoom", "flash"]);
    sfx = [
      isNews ? { atMs: 0, src: job.url("sting.wav"), volume: 0.5 } : { atMs: 0, src: job.url("impact.wav"), volume: 0.5 },
      ...input.shots.slice(1).filter((s) => moving.has(s.transition ?? "cut")).map((s) => ({ atMs: s.startMs - 120, src: job.url("whoosh.wav"), volume: s.transition === "zoom" ? 0.16 : 0.26 })),
      ...words.filter((w) => emphasisSet.has(plain(w.text)) && w.startMs > 2700).slice(0, 4).map((w) => ({ atMs: w.startMs, src: job.url("pop.wav"), volume: 0.18 })),
    ];
    for (const c of cards) sfx.push({ atMs: c.startMs, src: job.url("ding.wav"), volume: 0.22 });
    if (payoff && payoff.startMs > 3500) {
      if (["wildlife", "ocean", "sky", "mountain"].includes(cine.grade)) sfx.push({ atMs: payoff.startMs - 2100, src: job.url("heartbeat.wav"), volume: 0.4 });
      sfx.push({ atMs: payoff.startMs - 1200, src: job.url("riser.wav"), volume: 0.22 });
      sfx.push({ atMs: payoff.startMs, src: job.url("impact.wav"), volume: 0.42 });
    }
    cinema = { grade: cine.grade, ambienceFile: kind ? job.url("ambience.wav") : null, ambienceVolume: Number(process.env.AMBIENCE_VOLUME ?? 0.1) };
  } else {
    sfx = [
      isNews ? { atMs: 0, src: job.url("sting.wav"), volume: 0.5 } : { atMs: 0, src: job.url("hit.wav"), volume: 0.55 },
      ...input.shots.slice(1).map((s) => ({ atMs: s.startMs - 120, src: job.url("whoosh.wav"), volume: 0.35 })),
      ...words.filter((w) => emphasisSet.has(plain(w.text)) && w.startMs > 900).map((w) => ({ atMs: w.startMs, src: job.url("pop.wav"), volume: 0.3 })),
    ];
    for (const c of cards) sfx.push({ atMs: c.startMs, src: job.url("ding.wav"), volume: 0.3 });
    if (payoff && payoff.startMs > 3000) {
      sfx.push({ atMs: payoff.startMs - 1200, src: job.url("riser.wav"), volume: 0.3 });
      sfx.push({ atMs: payoff.startMs, src: job.url("hit.wav"), volume: 0.35 });
    }
  }

  const timedNews = input.news ? timeNewsCards(input.news.cards, lines, cards, words) : [];
  if (input.news?.overNumbers) for (const c of timedNews) sfx.push({ atMs: c.startMs, src: job.url("ding.wav"), volume: 0.22 });
  // MAP ZOOM: planned before the pop texts, so they keep away from it as from a card.
  const reveal = payoff ? [{ startMs: payoff.startMs - 300, endMs: payoff.startMs + 1500 }] : [];
  const pill = !isNews && loop?.purpose === "open_loop" ? [{ startMs: loop.startMs, endMs: loop.startMs + FOLLOW_MS }] : [];
  // VERSUS ENDING: nothing else is big on screen while the two choices are.
  const versus = cine && !input.wide && !isNews ? (input.versus ?? null) : null;
  const split = versus ? [{ startMs: versus.startMs, endMs: input.durationMs + 300 }] : [];
  if (versus) {
    for (const list of [cards, timedNews]) {
      const kept = list.filter((c) => versus.startMs - c.startMs >= 1200);
      for (const c of kept) c.endMs = Math.min(c.endMs, versus.startMs);
      list.splice(0, list.length, ...(kept as never[]));
    }
    sfx = sfx.filter((s) => s.atMs < versus.startMs - 200 || !/\/(whoosh|ding)\.wav$/.test(s.src));
    sfx.push(...versusSounds(versus, job.url("whoosh.wav"), job.url("impact.wav")));
  }
  const mapAt = cine && input.place && !input.wide && !isNews ? planMap({ place: input.place, words, durationMs: input.durationMs, busy: [...cards, ...timedNews, ...reveal, ...pill, ...(input.cutIns ?? []), ...split] }) : null;
  const map: V2Props["map"] = mapAt ? { ...mapAt, place: { ...placeLabel(input.place!, language), lat: input.place!.lat, lon: input.place!.lon } } : null;
  const overMap = [...cards, ...timedNews, ...(map ? [map] : [])];
  if (map) {
    // The picture changes under the map are not seen, so they are not heard either.
    sfx = sfx.filter((s) => s.src !== job.url("whoosh.wav") || s.atMs < map.startMs - 200 || s.atMs > map.endMs - 200);
    for (const name of MAP_SOUNDS) await copyFile(path.join(SOUNDS, `${name}.wav`), path.join(job.dir, `${name}.wav`));
    const at = (share: number) => map.startMs + share * (map.endMs - map.startMs);
    sfx.push(
      { atMs: at(0.17) - 440, src: job.url("map-zoom.wav"), volume: 0.5 },
      { atMs: at(0.2), src: job.url("map-line.wav"), volume: 0.55 },
      { atMs: at(0.59) - 440, src: job.url("map-zoom.wav"), volume: 0.55 },
      { atMs: at(0.72), src: job.url("map-pin.wav"), volume: 0.8 },
      { atMs: at(0.72), src: job.url("map-bass.wav"), volume: 0.35 },
    );
  }
  // FIX LIST: the 4-second beat (zoom + text pop) with a whoosh and a pop sound.
  const beat: V2Beat | null = input.beat && !input.wide && !isNews
    ? firstSecondsOn()
      ? planSpokenBeat({ durationMs: input.durationMs, popText: t.popText, words, emphasis, cards: overMap })
      : planBeat({ durationMs: input.durationMs, popText: t.popText, words, emphasis, cards: map ? overMap : cards })
    : null;
  if (beat) {
    const hidden = map && beat.atMs > map.startMs - 200 && beat.atMs < map.endMs; // nobody sees this zoom
    if (!hidden) sfx.push({ atMs: beat.atMs - 120, src: job.url("whoosh.wav"), volume: cine ? 0.2 : 0.3 });
    if (beat.text) sfx.push({ atMs: beat.textAtMs ?? beat.atMs, src: job.url("pop.wav"), volume: cine ? 0.24 : 0.32 });
  }
  // Owner's Sherpa sample: the payoff gets its own big text ("Carried by Sherpas"), unless a card is on screen then.
  // The pop text can now come later than 4 s, so it counts as a card here: never two big texts at once.
  const popped = beat?.text && beat.textAtMs !== undefined ? [{ startMs: beat.textAtMs, endMs: beat.textAtMs + BEAT_TEXT_MS }] : [];
  const shortPop = beat ? planPayoffPop({ payoffText: t.payoffText, payoff, words, cards: [...overMap, ...popped, ...split] }) : null;
  // FIRST 8 SECONDS: a short without an "open_loop" line showed the follow pill at 40% of the video, before the
  // payoff. Now it waits for the last seconds, when the viewer has seen what the video gives.
  const followAtEnd = Boolean(beat) && firstSecondsOn() && !lines.some((l) => l.purpose === "open_loop");
  const followAtMs = followAtEnd ? Math.max(0, (versus?.startMs ?? input.durationMs) - FOLLOW_MS) : (loop?.startMs ?? 0);



  // FULL VIDEO: chapter titles. Number cards and news graphics wait until the title has gone.
  const chapters = (input.chapters ?? [])
    .map((c) => ({ title: c.title.trim(), startMs: lines.find((l) => l.order === c.order)?.startMs ?? -1 }))
    .filter((c) => c.title && c.startMs >= 2800)
    .map((c, i) => ({ ...c, n: i + 1 }));
  const clear = <T extends { startMs: number; endMs: number }>(list: T[]) => keepClearOf(list, chapters.map((c) => ({ startMs: c.startMs, endMs: c.startMs + CHAPTER_MS })));
  const newsCards = clear(timedNews).map((c) =>
    // Owner's rule (2026-12-15): a Nepali video shows ०-९, also in the graphics of a full video. Bars do it while they grow.
    input.news?.plain ? { ...c, title: shownDigits(c.title), points: c.points.map((p) => ({ label: shownDigits(p.label), when: c.kind === "compare" ? p.when : shownDigits(p.when) })) } : c,
  );
  const shownCards = clear(cards);
  // FULL VIDEO (2027-01-01): the answer comes as big text when the voice says it, like in a short. Only on a line that the script calls the payoff.
  const big = [...chapters.map((c) => ({ startMs: c.startMs, endMs: c.startMs + CHAPTER_MS })), ...shownCards, ...newsCards];
  const answer = lines.find((l) => l.purpose === "payoff");
  const payoffPop = input.wide && !isNews ? planPayoffPop({ payoffText: t.payoffText, payoff: answer, words, cards: big }) : shortPop;
  const follow = input.follow && input.wide ? freeForPill(input.follow, lines, [...big, ...(payoffPop ? [{ startMs: payoffPop.atMs, endMs: payoffPop.atMs + PAYOFF_POP_MS }] : [])], input.durationMs) : input.follow;

  return {
    language,
    audioFile: input.audioFile,
    durationMs: input.durationMs,
    shots: input.shots,
    words: words.map((w) => ({ ...w, text: shownDigits(w.text) })),
    emphasis: emphasis.map(shownDigits),
    // The cards already showed ०-९ while the hook showed 0-9 (28 Dec).
    hook: { ...hook, lines: hook.lines.map(shownDigits) },
    topic: shownDigits(t.topicChip || hook.lines.join(" ")),
    cards: shownCards,
    // SUBJECT RULES (C): cards drawn in the caption style (no dark box).
    cardStyle: subjectOn ? "caption" : "box",
    look: input.wide || isNews ? "documentary" : (input.look ?? "documentary"),
    countUp: Boolean(cine) && countUpOn(),
    map,
    sfx,
    musicFile: job.url("music.wav"),
    // Cinematic: the music sits lower, so the voice is always clear.
    musicVolume: Number(process.env.MUSIC_VOLUME ?? (cine ? 0.22 : 0.28)),
    brand: input.brand,
    brandTag: input.brandTag,
    news: input.news ? { label: input.news.label, date: input.news.date, cards: newsCards, ...(input.news.plain ? { plain: true } : {}) } : null,
    source: input.source ?? "",
    series: input.seriesChip ?? "",
    // News videos have no "Part 2" promise (they end with a question for the comments).
    follow:
      follow !== undefined
        ? follow
        : !isNews && loop && followAtMs > 3000
          ? { atMs: followAtMs, text: followPillText(t.followText, language) }
          : null,
    wide: Boolean(input.wide),
    chapters,
    cinema,
    beat: beat && { ...beat, text: shownDigits(beat.text) },
    payoffPop: payoffPop && { ...payoffPop, text: shownDigits(payoffPop.text) },
    versus,
    hookFirstFrame: Boolean(input.hookFirstFrame),
  };
}

/** Most words of a big text that says a value ("UTC plus 5 hours and 45 minutes"). */
const VALUE_WORDS = 8;
const saysNumber = (text: string) => numbersIn(text).length + spokenNumbers(text).length + nepaliSpokenNumbers(text).length > 0;

/**
 * The first `max` words, but a value is never cut in the middle: on 2026-12-24 "UTC plus 5 hours and 45 minutes" was
 * shown as "UTC PLUS 5 HOURS". A longer text with a number is shown whole, or not at all when it does not fit.
 */
export function wholeValue(raw: string, max: number): string {
  const list = raw.normalize("NFC").trim().split(/\s+/).filter(Boolean);
  if (list.length <= max || !saysNumber(list.join(" "))) return list.slice(0, max).join(" ");
  return list.length <= VALUE_WORDS ? list.join(" ") : "";
}

/** A big text needs this long to be read. */
const POP_READ_MS = 1700;

/** When the voice says the words of `text` (the place where most of them stand close together), or null. */
function saidAt(text: string, words: VideoWord[]): number | null {
  const wanted = text.split(/\s+/).map(plain).filter(Boolean);
  const heard = words.map((w) => plain(w.text));
  let best = { count: 0, atMs: 0 };
  heard.forEach((h, i) => {
    if (!wanted.includes(h)) return;
    const near = new Set(heard.slice(i, i + wanted.length + 1));
    const count = wanted.filter((w) => near.has(w)).length;
    if (count > best.count) best = { count, atMs: words[i]!.startMs };
  });
  return best.count ? best.atMs : null;
}

/**
 * FIX LIST (owner's Sherpa sample, 2026-12-10): the text that pops when the payoff line starts
 * (at most 4 words, or one whole value; none before 6 s, so it never sits on the 4-second pop; none while a number card shows).
 * 2027-01-01: it waits until the voice says its words. "About 1 in 100" stood there 4 seconds before it was spoken, so the
 * answer was given away. Words the voice never says: from the start of the line, as before.
 */
export function planPayoffPop(opts: {
  payoffText?: string;
  payoff?: { startMs: number; endMs: number } | null;
  words?: VideoWord[];
  cards: { startMs: number; endMs: number }[];
}): { atMs: number; text: string } | null {
  const text = wholeValue(opts.payoffText ?? "", 4);
  const p = opts.payoff;
  if (!text || !p || p.startMs < 6000) return null;
  const said = saidAt(text, (opts.words ?? []).filter((w) => w.startMs >= p.startMs && w.startMs < p.endMs));
  // Said at the very end: still long enough on screen to read.
  const atMs = Math.max(p.startMs + 100, Math.min(said ?? 0, p.endMs - POP_READ_MS));
  if (opts.cards.some((c) => c.startMs < atMs + 1700 && c.endMs > atMs)) return null;
  return { atMs, text };
}

/**
 * FULL VIDEO: the "Subscribe" pill waits for a line with nothing else big on screen. On 1 January 2027 it would have come
 * together with the title of a chapter. No free line before the last 3 s = no pill.
 */
export function freeForPill(pill: { atMs: number; text: string }, lines: { startMs: number }[], busy: { startMs: number; endMs: number }[], durationMs: number): { atMs: number; text: string } | null {
  const free = (at: number) => at + FOLLOW_MS <= durationMs - 3000 && !busy.some((b) => b.startMs < at + FOLLOW_MS + 200 && b.endMs > at - 200);
  const atMs = [pill.atMs, ...lines.map((l) => l.startMs).filter((at) => at > pill.atMs)].find(free);
  return atMs === undefined ? null : { ...pill, atMs };
}

/** How long a chapter title stays on screen (VideoV2.tsx ChapterTitle). */
export const CHAPTER_MS = 3300;

/**
 * Keep cards out of the way of chapter titles: a card that starts during a title starts when the
 * title has gone; a card with less than 1.2 s left after that is dropped.
 */
export function keepClearOf<T extends { startMs: number; endMs: number }>(list: T[], blocked: { startMs: number; endMs: number }[]): T[] {
  const out: T[] = [];
  for (const item of list) {
    let { startMs } = item;
    for (const b of blocked) if (startMs < b.endMs && item.endMs > b.startMs) startMs = Math.max(startMs, b.endMs);
    if (item.endMs - startMs >= 1200) out.push({ ...item, startMs });
  }
  return out;
}

/**
 * Show each news graphic during its spoken line (from 2.8 s, after the hook text).
 * People photos come first: each one appears on the word where the narration says the
 * person's name (e.g. "Modi"), for about 3 seconds. They win over number cards and other
 * news graphics; the other graphics never overlap a photo or a number card.
 */
export function timeNewsCards(
  wanted: NewsCardInput[],
  lines: { order: number; startMs: number; endMs: number }[],
  numberCards: { startMs: number; endMs: number }[] = [],
  words: VideoWord[] = [],
): V2NewsCard[] {
  const out: V2NewsCard[] = [];
  const overlaps = (a: { startMs: number; endMs: number }, startMs: number, endMs: number) => a.startMs < endMs && a.endMs > startMs;
  const photos = wanted.filter((c) => c.kind === "photo");
  const others = wanted.filter((c) => c.kind !== "photo");
  for (const { order, say, ...c } of photos) {
    const line = lines.find((l) => l.order === order);
    if (!line) continue;
    const at = say ? nameSpokenAt(say, words, line) : null;
    const startMs = Math.max((at ?? line.startMs + 150) - 120, 1800);
    const endMs = startMs + 3000;
    if (startMs > line.endMs + 400) continue;
    if (out.some((o) => overlaps(o, startMs, endMs))) continue;
    out.push({ ...c, startMs, endMs });
  }
  for (const { order, say: _say, ...c } of others) {
    const line = lines.find((l) => l.order === order);
    if (!line) continue;
    const startMs = Math.max(line.startMs + 150, HOOK_GONE_MS);
    const endMs = Math.max(line.endMs + 250, startMs + 2600);
    if (startMs > line.endMs + 400) continue;
    if (numberCards.some((n) => overlaps(n, startMs, endMs))) continue;
    if (out.some((o) => overlaps(o, startMs, endMs))) continue;
    out.push({ ...c, startMs, endMs });
  }
  return out.sort((a, b) => a.startMs - b.startMs);
}

/**
 * When is `name` said inside this line? Matches the first word of the name that the voice
 * really spoke ("Modi" matches "Modi's"; Nepali "मोदी" matches "मोदीले"). Null = not found.
 */
export function nameSpokenAt(name: string, words: VideoWord[], line: { startMs: number; endMs: number }): number | null {
  const parts = name.split(/\s+/).map(plain).filter((p) => p.length > 1);
  if (parts.length === 0) return null;
  const inLine = words.filter((w) => w.startMs >= line.startMs - 200 && w.startMs <= line.endMs + 200);
  for (const w of inLine) {
    const said = plain(w.text);
    if (said && parts.some((p) => said.startsWith(p) || (said.length > 2 && p.startsWith(said)))) return w.startMs;
  }
  return null;
}

/**
 * FIX LIST (2026-12-10): the picture CHANGES at the 4-second beat (owner: "cut at 4s to the next shot").
 *   - a cut already within ±450 ms of 4 s is moved to exactly 4 s;
 *   - otherwise the shot that covers 4 s is cut there; the new piece is `extra: true` (another view of the line).
 * Both sides keep at least 900 ms, so no flash frames.
 */
export function cutAtBeat<T extends { startMs: number; endMs: number; extra: boolean }>(shots: T[], atMs = BEAT_MS): T[] {
  const out = shots.map((s) => ({ ...s }));
  const MIN = 900;
  const near = out.findIndex((s, i) => i > 0 && Math.abs(s.startMs - atMs) <= 450);
  if (near > 0) {
    const prev = out[near - 1]!;
    const cur = out[near]!;
    if (atMs - prev.startMs >= MIN && cur.endMs - atMs >= MIN) {
      prev.endMs = atMs;
      cur.startMs = atMs;
    }
    return out;
  }
  const i = out.findIndex((s) => s.startMs < atMs && s.endMs > atMs);
  if (i < 0) return out;
  const s = out[i]!;
  if (atMs - s.startMs < MIN || s.endMs - atMs < MIN) return out;
  out.splice(i, 1, { ...s, endMs: atMs }, { ...s, startMs: atMs, extra: true });
  return out;
}

/**
 * VARIETY: a shot that stays on screen too long feels "stuck". Cut every shot longer
 * than `maxMs` into pieces of about `pieceMs`. The first piece keeps the original
 * picture search; the extra pieces are marked `extra: true` so the caller can fill them
 * with other on-topic pictures (people, places, maps ... from the research "broll" list).
 */
export function splitLongShots<T extends { startMs: number; endMs: number }>(
  shots: T[],
  maxMs = 3200,
  pieceMs = 2200,
): (T & { extra: boolean })[] {
  const out: (T & { extra: boolean })[] = [];
  for (const s of shots) {
    const len = s.endMs - s.startMs;
    if (len <= maxMs) {
      out.push({ ...s, extra: false });
      continue;
    }
    const n = Math.max(2, Math.round(len / pieceMs));
    for (let i = 0; i < n; i++) {
      out.push({ ...s, startMs: Math.round(s.startMs + (len * i) / n), endMs: Math.round(s.startMs + (len * (i + 1)) / n), extra: i > 0 });
    }
  }
  return out;
}

/** SHORT UPGRADES: the first seconds, where most viewers leave, and the longest time one view may stay there. */
export const FAST_UNTIL_MS = 8000;
export const FAST_VIEW_MS = 2000;
/** A view a little over 2 s is not cut: two pieces of 1.05 s feel hectic. */
const FAST_SLACK_MS = 200;

/** Cut `shot` into equal pieces of at most FAST_VIEW_MS when it stays too long inside the first 8 seconds. */
function fastPieces<T extends { startMs: number; endMs: number }>(shot: T): T[] {
  const len = shot.endMs - shot.startMs;
  const early = Math.min(shot.endMs, FAST_UNTIL_MS) - shot.startMs;
  if (early <= FAST_VIEW_MS + FAST_SLACK_MS) return [shot];
  const n = Math.ceil((len - FAST_SLACK_MS) / FAST_VIEW_MS);
  const at = (i: number) => Math.round(shot.startMs + (len * i) / n);
  return Array.from({ length: n }, (_, i) => ({ ...shot, startMs: at(i), endMs: at(i + 1) }));
}

/** Before the pictures are searched: each extra piece (`extra: true`) asks for another view of the same line. */
export function fastStart<T extends { startMs: number; endMs: number; extra: boolean }>(shots: T[]): T[] {
  return shots.flatMap((s) => fastPieces(s).map((p, i) => (i ? { ...p, extra: true } : p)));
}

/** How much closer the second view of a held photo is. */
const CROP = 1.35;

/**
 * After the search: when no new picture was found, the photo before stays (never a wrong picture). In the first 8 seconds
 * such a photo is then shown closer, and wide again, every 2 seconds. A clip moves by itself and is left alone.
 */
export function reframeHeld(shots: V2Shot[]): V2Shot[] {
  return shots.flatMap((s) =>
    s.media?.kind !== "image"
      ? [s]
      : fastPieces(s).map((p, i): V2Shot => (i ? { ...p, transition: "cut", focusPull: false, move: i % 2 ? "push" : "pull", ...(i % 2 ? { crop: CROP } : {}) } : p)),
  );
}

/**
 * Make the sound as loud as other videos on the platforms (about -14 LUFS, peaks under -1.5 dB).
 * The picture is copied as it is (fast). Needs FFmpeg; without it the file stays as it was.
 */
export async function normaliseLoudness(input: string, output: string): Promise<boolean> {
  try {
    await promisify(execFile)("ffmpeg", ["-v", "error", "-y", "-i", input, "-c:v", "copy", "-af", "loudnorm=I=-14:TP=-1.5:LRA=11", "-c:a", "aac", "-b:a", "192k", output]);
    return true;
  } catch (err) {
    console.warn(`Loudness step skipped (${(err as Error).message.split("\n")[0]}).`);
    return false;
  }
}
