/**
 * STYLE V2 (sample only): what the new-style video needs to know.
 * The real pipeline still uses VideoProps (types.ts) until the owner confirms the new style.
 */
import type { Media, VideoWord } from "./types";

/**
 * CINEMATIC (documentary look). What kind of shot a scene needs, like a film-maker's shot list:
 *   wide        establishes the place (landscape, city, habitat)
 *   close       a face, an animal, an emotional or dramatic moment
 *   macro       tiny details: eyes, skin, fur, insects, textures
 *   aerial      from above (drone): mountains, rivers, cities
 *   underwater  under the sea or a lake
 *   tracking    the camera follows something that moves
 *   detail      an object or a part of something
 *   map         a map, the globe, the earth from space
 *   archive     a real old photo, painting or document (history)
 */
export type ShotType = "wide" | "close" | "macro" | "aerial" | "underwater" | "tracking" | "detail" | "map" | "archive";
/** The camera move on a shot (see Background in common.tsx). */
export type CameraMove = "push" | "pull" | "panLeft" | "panRight" | "rise" | "dolly" | "still";
/**
 * How a shot starts (chosen by the story, never at random; see cinema.ts planCamera):
 *   cut    hard cut, the documentary default inside one idea
 *   blur   short directional blur in the camera's direction (motion match between ideas)
 *   zoom   smooth zoom-through: another view of the SAME subject
 *   whip   fast whip pan: a NEW part of the story ("but that's not all")
 *   light  warm light flash: a jump in time (a year, history)
 *   flash  white flash + bass hit: the big reveal (payoff)
 */
export type TransitionKind = "cut" | "blur" | "zoom" | "whip" | "light" | "flash";
/** The documentary colour grade of the whole video (one per video, so it stays consistent). */
export type Grade = "wildlife" | "ocean" | "mountain" | "sky" | "history" | "culture" | "city" | "science";

export type V2Shot = {
  startMs: number;
  endMs: number;
  media?: Media | null;
  /** CINEMATIC: camera move, how the shot starts, and a soft focus pull at the start (macro / close-ups). */
  move?: CameraMove;
  transition?: TransitionKind;
  focusPull?: boolean;
  /** SHORT UPGRADES: how much closer this photo is shown (1.35 = 35%), so a photo that stays changes its view. */
  crop?: number;
  /** CLIP FLOW: how fast this clip plays (1 = as filmed). */
  speed?: number;
  /** CLIP FLOW: a framed photo over the clip, which runs on softly behind it. */
  inset?: Media;
};

/**
 * CINEMATIC look settings (null = the older Style V2 look).
 * Remotion fills a missing prop from Root.tsx's example, so always send it.
 */
export type V2Cinema = {
  grade: Grade;
  /** Quiet nature / city sound under everything (code-made, so we own it). */
  ambienceFile: string | null;
  ambienceVolume: number;
};

/** LOOKS (part 3): the design of the hook, cards, topic label, opening and ending (see remotion/looks.tsx). */
export const LOOKS = ["documentary", "magazine", "cinema", "pop"] as const;
export type LookName = (typeof LOOKS)[number];

/** What kind of animation a card gets. */
export type V2CardKind = "number" | "year" | "date" | "time";

/**
 * A big number or short fact that pops up on screen.
 *   number  "1 / 193" + "countries"   -> counts up (0, 1, 2 ... 193)
 *   year    "1962"                    -> digits roll like a car's distance meter
 *   date    "16 December 1962"        -> calendar page flips to the day
 *   time    "10:30"                   -> clock hands turn to that time
 */
export type V2Card = { startMs: number; endMs: number; big: string; small: string; kind?: V2CardKind };

/** A news graphic (Nepal News & Politics videos). Pictures are file URLs in the job folder. */
export type V2NewsCard = {
  startMs: number;
  endMs: number;
  kind: "headline" | "quote" | "timeline" | "trip" | "flags" | "photo" | "compare";
  title: string;
  by: string;
  date: string;
  from: string;
  to: string;
  /** Flag pictures, in order. */
  flags: string[];
  points: { when: string; label: string }[];
  photo?: { src: string; credit: string } | null;
  /** compare only: show the unit after the number ("m", "मिटर"). Left out = no unit, as in full videos. */
  unit?: string;
};

/** News look: the red bar at the top ("NEWS EXPLAINED · 23 Nov 2026") and the graphics. */
export type V2News = {
  label: string;
  date: string;
  cards: V2NewsCard[];
  /**
   * FULL VIDEO V2 (FULL_CARDS): a facts / person full video uses the graphics WITHOUT the news look
   * (no red news bar, no news music). Politics videos leave it out.
   */
  plain?: boolean;
};

/** FULL VIDEO: a chapter title that slides in when that part of the video starts ("2 · What was signed"). */
export type V2Chapter = { startMs: number; n: number; title: string };

/** One sound effect: which file, when, how loud (0-1). */
export type V2Sfx = { atMs: number; src: string; volume: number };

/** MAP ZOOM (part 3): from space down to the place of the story. */
export type V2Map = { startMs: number; endMs: number; place: { name: string; area: string; lat: number; lon: number } };

/** VERSUS ENDING (versus.ts): the last question's two choices side by side, from `startMs` to the end of the video. */
/** "VS" lands when the second side has arrived. */
export const VS_AFTER_MS = 230;
export type V2Side = { media: Media; label: string; atMs: number };
export type V2Versus = { startMs: number; sides: [V2Side, V2Side] };

export type V2Props = {
  language: "ne" | "en";
  audioFile: string;
  /** Length of the voice in ms. The video lasts this + 300 ms. */
  durationMs: number;
  shots: V2Shot[];
  words: VideoWord[];
  /** Key words (lower case, no punctuation): they get the marigold "sticker" box and a camera punch. */
  emphasis: string[];
  /** The hook text on the very first frame: 1-2 short lines. `highlight` = which line is marigold. */
  hook: { lines: string[]; highlight: number };
  /** SHORT UPGRADES: the whole hook can be read on frame 1, on a soft shade. Always send it (see beat). */
  hookFirstFrame?: boolean;
  /** Short topic chip at the top after the hook (so late viewers know what this is about). */
  topic: string;
  cards: V2Card[];
  /**
   * How number / year / date / time cards look. "caption" (SUBJECT RULES, 2026-12-07) = in the caption
   * style: yellow rolling digits with a black outline, no dark box. "box" / left out = the old card box.
   */
  cardStyle?: "box" | "caption";
  /** LOOKS: the design of this video. Left out = "documentary", the look from before. */
  look?: LookName;
  /** COUNT UP (part 3): the better counting number on number and year cards. Left out = the rolling digits from before. */
  countUp?: boolean;
  /** MAP ZOOM: covers the pictures for about 4 s. Always send it (null = none), see beat. */
  map?: V2Map | null;
  sfx: V2Sfx[];
  musicFile: string | null;
  /** Music loudness while nobody talks (0-1). While the voice talks it drops to about 40% of this. */
  musicVolume: number;
  brand: string;
  brandTag: string;
  /** Politics videos: small "Source: ..." line under the topic chip ("" = none). */
  source?: string;
  /** Politics videos: series label above the topic chip, e.g. "PM Files" ("" = none). */
  series?: string;
  /** News / politics videos: news bar + news graphics (null = a normal facts video). */
  news?: V2News | null;
  /** A small "follow for part 2" pill in the middle of the video (not at the end). */
  follow: { atMs: number; text: string } | null;
  /**
   * FULL VIDEO (4-5 minutes): a wide 16:9 picture (1920x1080) for YouTube instead of a tall short.
   * Remotion fills a missing prop from Root.tsx's example, so always send it (false = tall short).
   */
  wide?: boolean;
  /** FULL VIDEO: chapter titles ([] = none). */
  chapters?: V2Chapter[];
  /** CINEMATIC documentary look (null = Style V2 look). Always send it (see V2Cinema). */
  cinema?: V2Cinema | null;
  /**
   * FIX LIST (2026-12-10): the "4-second beat". Viewers dropped most at 0:04-0:06, so at about 4 s the camera
   * zooms in and (when there is one) a short text pops big on screen. null = no beat (the old video).
   * Always send it (Remotion fills a missing prop from Root.tsx's example).
   */
  beat?: V2Beat | null;
  /** FIX LIST (owner's Sherpa sample): a short text that pops when the payoff line starts ("Carried by Sherpas"). null = none. */
  payoffPop?: { atMs: number; text: string } | null;
  /** VERSUS ENDING. Always send it (null = the video ends as before), see beat. */
  versus?: V2Versus | null;
};

/** The zoom at `atMs`, and its text (popping at `textAtMs` when the voice says it later than the zoom). */
export type V2Beat = { atMs: number; text: string; textAtMs?: number };

/** How long the pop text stays on screen (also used to keep it away from number cards). */
export const BEAT_TEXT_MS = 1700;
/** How long the payoff text stays on screen. */
export const PAYOFF_POP_MS = 2000;

/** When a big text (number card, 4-second pop, payoff pop) is on the upper part of the screen. */
export function bigTextTimes(p: Pick<V2Props, "cards" | "beat" | "payoffPop" | "news" | "map">): { startMs: number; endMs: number }[] {
  const out = p.cards.map((c) => ({ startMs: c.startMs, endMs: c.endMs }));
  // A documentary graphic sits there too: captions placed high (subject at the bottom) were drawn over it.
  if (p.news?.plain) out.push(...p.news.cards.map((c) => ({ startMs: c.startMs, endMs: c.endMs })));
  // The place name stands there.
  if (p.map) out.push({ startMs: p.map.startMs, endMs: p.map.endMs });
  if (p.beat?.text) {
    const at = p.beat.textAtMs ?? p.beat.atMs;
    out.push({ startMs: at, endMs: at + BEAT_TEXT_MS });
  }
  if (p.payoffPop?.text) out.push({ startMs: p.payoffPop.atMs, endMs: p.payoffPop.atMs + PAYOFF_POP_MS });
  return out;
}

/** Lower case, no punctuation: used to match key words. */
export const plain = (w: string) => w.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu, "");
