/**
 * What the video maker needs to know. Everything is plain data (JSON),
 * because Remotion sends it into a web page that draws the video.
 *
 * Files (audioFile, media.src) are web addresses. While rendering, render.ts runs
 * a tiny local web server for the job folder, so they look like
 * http://127.0.0.1:PORT/job-123/voice.wav
 */
export type VideoFormat = "SHORT" | "LONG";

export type Media = {
  src: string;
  kind: "video" | "image";
  /** For clips in a thumbnail: which second of the clip to show (default 0). */
  atSec?: number;
  /** Clip length in seconds: a clip shorter than its scene loops instead of freezing on its last frame. */
  durationSec?: number;
  /** Small credit line shown on the picture, e.g. "Photo: PIB, GODL-India, Wikimedia Commons". */
  credit?: string;
  /** "contain": show the WHOLE photo (news photos: no cut-off heads) on a blurred copy of itself. */
  fit?: "contain";
  /**
   * CINEMATIC: where the main subject (a face, an animal, the landmark) sits in the frame, from the
   * picture check. Captions move to the other part of the screen so they never cover it.
   */
  subjectZone?: "top" | "middle" | "bottom";
  /** Where the subject is from left (0) to right (100), so a tall crop of a wide photo keeps it. */
  subjectX?: number;
  /** PHOTO DEPTH: a clip of this photo where the camera moves through it (photo-depth.ts). Shown instead of the flat photo. */
  depthSrc?: string;
  /** CINEMATIC: the picture passed the AI picture check (false = tags only). Used by the quality check. */
  checked?: boolean;
};

export type VideoScene = {
  startMs: number;
  endMs: number;
  text: string;
  media?: Media | null;
};

/** One spoken word and when it is said (from the voice step). Word Pop subtitles use these. */
export type VideoWord = {
  startMs: number;
  endMs: number;
  text: string;
};

/**
 * The short animated intro at the very start (channel name + optional tagline + sound).
 * The voice starts right after it, so nothing in the story is cut.
 */
export type IntroProps = {
  /** Big text, e.g. the channel name. */
  text: string;
  /** Small red label after the name, e.g. "नेपाली" (optional). */
  tag?: string;
  /** Small line under it (optional), e.g. "Daily facts". */
  tagline?: string;
  /** How long the intro lasts, in milliseconds (about 2000). */
  durationMs: number;
  /** Web address of the intro sound, or null for a silent intro. */
  soundFile?: string | null;
};

/** "word-pop": big words, the spoken one turns yellow (default). "classic": one full line. */
export type SubtitleStyle = "word-pop" | "classic";

/** One subtitle line on screen. */
export type VideoCue = {
  startMs: number;
  endMs: number;
  text: string;
};

export type VideoProps = {
  format: VideoFormat;
  language: "ne" | "en";
  title: string;
  audioFile: string;
  durationMs: number;
  scenes: VideoScene[];
  cues: VideoCue[];
  /** Word timings for Word Pop subtitles. If empty, words are spread evenly over each cue. */
  words?: VideoWord[];
  subtitleStyle?: SubtitleStyle;
  /** The animated intro, or null/missing for no intro. */
  intro?: IntroProps | null;
  /** Channel name in the video's language ("Namaste Facts" / "नमस्ते फ्याक्ट्स"), shown with the logo in the corner. */
  brand: string;
  /** Small red label after the channel name ("नेपाली" in Nepali videos, "" in English ones). Always send it. */
  brandTag?: string;
  /** Highlight colour for the title and progress bar (the logo's marigold by default). */
  accent: string;
  /**
   * When the "like and follow" card appears (ms from the start of the story), or null for none.
   * It stays until the end of the video. Always send it (null = no card), see Root.tsx.
   */
  ctaStartMs?: number | null;
};

/**
 * Thumbnail sizes, one per kind of platform:
 *   shorts   1080x1920  YouTube Shorts, TikTok, Instagram Reels, Facebook Reels cover
 *   youtube  1280x720   normal YouTube videos
 *   feed     1080x1350  Facebook and Instagram feed posts (4:5)
 */
export const THUMBNAIL_SIZES = {
  shorts: { width: 1080, height: 1920 },
  youtube: { width: 1280, height: 720 },
  feed: { width: 1080, height: 1350 },
} as const;
export type ThumbnailSize = keyof typeof THUMBNAIL_SIZES;

export type ThumbnailProps = {
  format: VideoFormat;
  /** Which size to draw. Leave out to use the video's own shape (shorts or youtube). */
  size?: ThumbnailSize;
  language: "ne" | "en";
  headline: string;
  media?: Media | null;
  /** Channel name ("Namaste Facts"). */
  brand: string;
  /** Small red label after the name ("नेपाली" for the Nepali channel). */
  brandTag?: string;
  accent: string;
  /** Growth series: a coloured badge like "NEPAL FACT #12", the same on every episode. */
  series?: { label: string; color: string; ink: string } | null;
  /** Which of the 5 thumbnail styles (see thumbstyle.ts). Leave out to pick from the headline. */
  style?: import("./thumbstyle").ThumbnailStyle;
  /**
   * SUBJECT RULES (2026-12-07): tall thumbnails keep the logo, the subject and the words inside the
   * middle 3:4 part (profile grids cut 240 px at the top and bottom), and the photo is moved so the
   * top of the subject (a head, a peak) is never cut. Leave out = the layout before.
   */
  safe?: boolean;
  /**
   * SMALL TEXT (owner, 2026-12-11): smaller words so the photo stays clearly visible, the number
   * without its red box, and a clean Devanagari font for Nepali. Leave out = the big text before
   * (THUMB_TEXT=big in the worker).
   */
  compact?: boolean;
  /** PHOTO DEPTH: this number stands behind the subject; `src` = the subject cut out (1080x1920), the rest in px of 1080x1920. */
  behind?: { number: string; src: string; top: number; size: number; height: number } | null;
  /** FULL PHOTO (owner, 2026-12-22): one sharp photo edge to edge, no blur bands (see ThumbnailFull.tsx). */
  fullPhoto?: boolean;
  /** FULL PHOTO: a light blur + half the dark shade behind the words (owner picked this, 2026-12-22). */
  textBlur?: boolean;
};

export const FPS = 30;

/** The story starts this much before the intro ends, while the intro fades away. */
export const INTRO_OVERLAP_MS = 300;

/** Length of the intro in frames (0 = no intro). */
export function introFrames(props: Pick<VideoProps, "intro">): number {
  const ms = props.intro?.durationMs ?? 0;
  return ms > 0 ? Math.round((ms / 1000) * FPS) : 0;
}

/** The frame where the story (voice, pictures, subtitles) starts. */
export function storyStartFrame(props: Pick<VideoProps, "intro">): number {
  const intro = introFrames(props);
  return intro ? Math.max(0, intro - Math.round((INTRO_OVERLAP_MS / 1000) * FPS)) : 0;
}

/** Frames of the story part: the voice plus half a second of quiet at the end. */
export function storyFrames(props: Pick<VideoProps, "durationMs">): number {
  return Math.max(1, Math.ceil(((props.durationMs + 500) / 1000) * FPS));
}

/** Size in pixels: Shorts are tall (phone), long videos are wide (TV). */
export function sizeFor(format: VideoFormat) {
  return format === "SHORT" ? { width: 1080, height: 1920 } : { width: 1920, height: 1080 };
}

/** The thumbnail size that matches the video's shape. */
export function mainThumbnailSize(format: VideoFormat): ThumbnailSize {
  return format === "SHORT" ? "shorts" : "youtube";
}

/** Thumbnail size in pixels (YouTube wants 1280x720 for wide videos). */
export function thumbnailSizeFor(format: VideoFormat, size?: ThumbnailSize) {
  return { ...THUMBNAIL_SIZES[size ?? mainThumbnailSize(format)] };
}
