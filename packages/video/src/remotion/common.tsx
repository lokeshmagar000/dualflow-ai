/**
 * Pieces shared by the video and the thumbnail: fonts and backgrounds.
 */
import { useEffect, useState } from "react";
import {
  AbsoluteFill,
  Img,
  Loop,
  OffthreadVideo,
  Easing,
  continueRender,
  delayRender,
  interpolate,
  useCurrentFrame, useVideoConfig,
} from "remotion";
import type { Media } from "../types";
import { aimX } from "../thumbstyle";
import type { CameraMove } from "../v2types";
import { LOGO, Logo } from "./Logo";

/** Noto Sans Devanagari draws Nepali AND English letters correctly (joined letters too). */
export const FONT = '"Noto Sans Devanagari", sans-serif';

/** The logo font (Baloo 2): Latin and Devanagari letters, so both channel names match the logo. */
export const BRAND_FONT = '"Baloo 2", "Noto Sans Devanagari", sans-serif';

/** Thumbnail headline fonts: tall, heavy and easy to read small. Anton for English, Khand for Nepali. */
export const HEADLINE_FONT = {
  en: '"Anton", "Baloo 2", sans-serif',
  ne: '"Khand", "Baloo 2", "Noto Sans Devanagari", sans-serif',
} as const;

/** Wait until the font has loaded, so no frame is drawn with the wrong letters. */
export function useFonts() {
  const [handle] = useState(() => delayRender("Loading fonts"));
  useEffect(() => {
    Promise.all([
      document.fonts.load(`800 64px "Noto Sans Devanagari"`, "नमस्ते Hello"),
      document.fonts.load(`500 64px "Noto Sans Devanagari"`, "नमस्ते Hello"),
      document.fonts.load(`800 64px "Poppins"`, "Hello"),
      document.fonts.load(`800 64px "Mukta"`, "नमस्ते क्षेत्र"),
      document.fonts.load(`800 64px "Baloo 2"`, "नमस्ते फ्याक्ट्स Namaste Facts"),
      document.fonts.load(`600 64px "Baloo 2"`, "सानो तथ्य, ठूलो अचम्म Small facts"),
      document.fonts.load(`400 64px "Anton"`, "EVEREST 4 MM"),
      document.fonts.load(`700 64px "Khand"`, "सगरमाथा ४ मिमि बढ्छ"),
      // Cinematic typography: Bebas Neue + League Spartan (English), Noto Sans Devanagari Black (Nepali).
      document.fonts.load(`400 64px "Bebas Neue"`, "EVEREST 4 MM"),
      document.fonts.load(`800 64px "League Spartan"`, "EVEREST 4 MM"),
      document.fonts.load(`900 64px "Noto Sans Devanagari"`, "सगरमाथा ४ मिमि बढ्छ"),
    ])
      .catch(() => undefined) // still draw, with the fallback font
      .then(() => continueRender(handle));
  }, [handle]);
}

/**
 * CINEMATIC fonts (owner's master prompt):
 *   headline  hook text and chapter titles: Anton (English) / Noto Sans Devanagari Black (Nepali)
 *   caption   word-by-word subtitles: League Spartan ExtraBold (English) / Mukta ExtraBold (Nepali)
 *   label     topic chip, cards' small text: Bebas Neue (English) / Mukta ExtraBold (Nepali)
 */
export const CINEMA_FONT = {
  headline: { en: '"Anton", sans-serif', ne: '"Noto Sans Devanagari", "Mukta", sans-serif' },
  caption: { en: '"League Spartan", "Anton", sans-serif', ne: '"Mukta", "Noto Sans Devanagari", sans-serif' },
  label: { en: '"Bebas Neue", "Anton", sans-serif', ne: '"Mukta", "Noto Sans Devanagari", sans-serif' },
} as const;
/** Cinematic palette: navy, gold, white, red. */
export const CINEMA = { navy: "#0E1A36", gold: "#FFC72C", yellow: "#FFD93D", red: "#E63946", white: "#FFFFFF" } as const;

/**
 * A documentary camera move on a picture, over the whole shot (t = 0..1, eased):
 *   push / pull     slow push-in / pull-out
 *   panLeft/Right   sideways tracking move
 *   rise            slow tilt up (underwater, tall things)
 *   dolly           2.5D: a gentle push with a small perspective turn, so a still photo feels like
 *                   the camera moves past it (subtle parallax)
 *   still           almost still (a tiny drift, never frozen)
 * Photos move a bit more than clips (a clip already moves by itself).
 */
export function cameraTransform(move: CameraMove, t: number, photo: boolean): string {
  const k = photo ? 1 : 0.55;
  switch (move) {
    case "push":
      return `scale(${1.03 + 0.13 * k * t})`;
    case "pull":
      return `scale(${1.03 + 0.13 * k * (1 - t)})`;
    case "panLeft":
      return `scale(${1.1 + 0.02 * t}) translateX(${(3 - 6 * t) * k}%)`;
    case "panRight":
      return `scale(${1.1 + 0.02 * t}) translateX(${(-3 + 6 * t) * k}%)`;
    case "rise":
      return `scale(${1.1}) translateY(${(2.5 - 5 * t) * k}%)`;
    case "dolly":
      return `perspective(1600px) scale(${1.08 + 0.06 * k * t}) rotateY(${(1.6 - 3.2 * t) * k}deg) translateX(${(-1.5 + 3 * t) * k}%)`;
    default:
      return `scale(${1.03 + 0.02 * t})`;
  }
}

/** A closer view of the same picture. `scale` is its own CSS property, so the camera move (`transform`) still runs. */
function closer(crop: number, media?: Media | null) {
  const y = { top: 30, middle: 50, bottom: 70 }[media?.subjectZone ?? "middle"];
  return { scale: String(crop), transformOrigin: `50% ${y}%` };
}

/** Colour pairs for scenes without a picture. */
const GRADIENTS: [string, string][] = [
  ["#1d2b64", "#f8cdda"],
  ["#0f2027", "#2c5364"],
  ["#42275a", "#734b6d"],
  ["#134e5e", "#71b280"],
  ["#232526", "#414345"],
  ["#3a1c71", "#d76d77"],
];

/**
 * The background of one scene: a stock video, a photo (slowly zooming in),
 * or a moving colour gradient when we have no picture.
 */
export function Background({
  media,
  index,
  frames,
  move,
  focusPull,
  crop = 1,
  speed,
}: {
  media?: Media | null;
  index: number;
  frames: number;
  /** CINEMATIC: the planned camera move (left out = the older Ken Burns move). */
  move?: CameraMove;
  /** CINEMATIC: start a little out of focus and pull into focus (macro / close-up shots). */
  focusPull?: boolean;
  /** Show the picture this much closer, around its subject (1 = as it is). */
  crop?: number;
  /** CLIP FLOW: how fast a clip plays (1 = as filmed). */
  speed?: number;
}) {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  // Slow, smooth camera move ("Ken Burns" effect) on photos AND clips, so nothing feels frozen.
  // Even scenes zoom in, odd scenes zoom out, and each drifts a little sideways.
  const t = Easing.inOut(Easing.sin)(Math.min(1, frame / Math.max(1, frames)));
  const zoomIn = index % 2 === 0;
  // Photos move more than clips (a still photo must never look frozen).
  const photo = media?.kind === "image";
  const amount = photo ? 0.2 : 0.06;
  const zoom = zoomIn ? 1.04 + amount * t : 1.04 + amount * (1 - t);
  const drift = (index % 3 === 0 ? 1 : index % 3 === 1 ? -1 : 0) * (photo ? 4 : 2.5) * t; // percent
  const lift = photo ? (index % 2 === 0 ? -1.5 : 1.5) * t : 0; // percent, a slow tilt up or down
  const turn = photo ? (index % 2 === 0 ? 0.8 : -0.8) * t : 0; // degrees
  const focus = focusPull ? interpolate(frame, [0, 14], [7, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.out(Easing.cubic) }) : 0;
  const fill = {
    width: "100%",
    height: "100%",
    objectFit: "cover" as const,
    transform: move ? cameraTransform(move, t, photo) : `scale(${zoom}) translate(${drift}%, ${lift}%) rotate(${turn}deg)`,
    ...(crop > 1 ? closer(crop, media) : {}),
    ...(focus > 0.05 ? { filter: `blur(${focus}px)` } : {}),
  };

  if (media?.kind === "video") {
    const start = Math.round((media.atSec ?? 0) * 30);
    // CLIP FLOW: a wide clip in a tall video is cropped around its subject (stock clips are 16:9), not around the middle.
    const aim = speed !== undefined && media.subjectX !== undefined ? { objectPosition: `${aimX(media.subjectX, 16 / 9, width / height)}% 50%` } : {};
    const clip = <OffthreadVideo src={media.src} muted style={{ ...fill, ...aim }} startFrom={start} playbackRate={speed ?? 1} />;
    // A clip shorter than its scene loops (instead of stopping on its last frame).
    const usable = media.durationSec ? Math.floor((media.durationSec * 30 - start - 2) / (speed ?? 1)) : 0;
    return <AbsoluteFill>{usable > 15 && usable < frames ? <Loop durationInFrames={usable}>{clip}</Loop> : clip}</AbsoluteFill>;
  }
  if (media?.kind === "image" && media.fit === "contain") {
    // A real news photo: the whole photo (nobody's head cut off), with a soft zoom, on a blurred
    // and darkened copy of itself that fills the rest of the screen.
    return (
      <AbsoluteFill>
        <Img src={media.src} style={{ ...fill, transform: "scale(1.15)", filter: "blur(28px) brightness(0.55)" }} />
        <AbsoluteFill style={{ padding: "4%" }}>
          <Img src={media.src} style={{ ...fill, objectFit: "contain", transform: `scale(${zoomIn ? 1 + 0.08 * t : 1.08 - 0.08 * t})`, ...(crop > 1 ? closer(crop, media) : {}) }} />
        </AbsoluteFill>
        {media.credit ? <Credit text={media.credit} /> : null}
      </AbsoluteFill>
    );
  }
  if (media?.kind === "image") {
    return (
      <AbsoluteFill>
        {media.depthSrc ? (
          // The clip adds the depth (near things move more); the usual camera move stays on top of it.
          <OffthreadVideo src={media.depthSrc} muted style={fill} />
        ) : (
          <Img src={media.src} style={fill} />
        )}
        {media.credit ? <Credit text={media.credit} /> : null}
      </AbsoluteFill>
    );
  }
  const [a, b] = GRADIENTS[index % GRADIENTS.length]!;
  const angle = 135 + interpolate(frame, [0, Math.max(1, frames)], [0, 40]);
  return <AbsoluteFill style={{ background: `linear-gradient(${angle}deg, ${a}, ${b})` }} />;
}

/** The photo's credit (its licence asks for it): small, bottom right, readable on any picture. */
export function Credit({ text }: { text: string }) {
  return (
    <div
      style={{
        position: "absolute",
        right: 18,
        bottom: 14,
        maxWidth: "60%",
        fontFamily: FONT,
        fontSize: 22,
        color: "rgba(255,255,255,0.85)",
        background: "rgba(0,0,0,0.45)",
        padding: "3px 10px",
        borderRadius: 6,
        whiteSpace: "nowrap",
        overflow: "hidden",
        textOverflow: "ellipsis",
      }}
    >
      {text}
    </div>
  );
}

/** Dark shading at the top and bottom, so white text is easy to read on any picture. */
export function Shade() {
  return (
    <AbsoluteFill
      style={{
        background:
          "linear-gradient(to bottom, rgba(0,0,0,0.55) 0%, rgba(0,0,0,0) 22%, rgba(0,0,0,0) 50%, rgba(0,0,0,0.75) 100%)",
      }}
    />
  );
}

/**
 * The channel name in logo colours: the last word in marigold,
 * like the logo ("Namaste Facts" / "नमस्ते फ्याक्ट्स").
 */
export function BrandName({ name, color = "white" }: { name: string; color?: string }) {
  const words = name.trim().split(/\s+/);
  const last = words.length > 1 ? words.pop()! : null;
  return (
    <span style={{ color, whiteSpace: "nowrap" }}>
      {words.join(" ")}
      {last ? <span style={{ color: LOGO.marigold }}> {last}</span> : null}
    </span>
  );
}

/**
 * The channel badge in the top-left corner: logo + channel name on a dark pill.
 * Always on screen, so a clip shared anywhere still shows where it came from.
 */
/** The small red label after the channel name ("नेपाली"), like in the final logo files. */
export function BrandTag({ text, size }: { text: string; size: number }) {
  return (
    <span
      style={{
        display: "inline-block",
        marginLeft: size * 0.35,
        padding: `${size * 0.04}px ${size * 0.42}px 0`,
        borderRadius: 999,
        background: LOGO.crimson,
        color: "#fff",
        fontFamily: BRAND_FONT,
        fontWeight: 800,
        fontSize: size,
        lineHeight: 1.35,
        verticalAlign: "middle",
        boxShadow: `0 ${size * 0.08}px ${size * 0.3}px rgba(0,0,0,0.35)`,
      }}
    >
      {text}
    </span>
  );
}

export function Brand({ name, tag, scale, opacity = 0.95, top }: { name: string; tag?: string; scale: number; opacity?: number; top?: number }) {
  return (
    <div
      style={{
        position: "absolute",
        top: top ?? 44 * scale,
        left: 40 * scale,
        display: "flex",
        alignItems: "center",
        gap: 10 * scale,
        padding: `${6 * scale}px ${26 * scale}px ${6 * scale}px ${10 * scale}px`,
        borderRadius: 999,
        background: "rgba(19,32,63,0.72)",
        border: `${2 * scale}px solid rgba(245,166,35,0.55)`,
        boxShadow: `0 ${6 * scale}px ${24 * scale}px rgba(0,0,0,0.35), 0 0 ${18 * scale}px rgba(200,16,46,0.35)`,
        opacity,
      }}
    >
      <Logo size={64 * scale} glow={0.6} />
      <div style={{ fontFamily: BRAND_FONT, fontWeight: 800, fontSize: 38 * scale, lineHeight: 1.1, paddingTop: 4 * scale }}>
        <BrandName name={name} />
      </div>
      {tag ? <BrandTag text={tag} size={28 * scale} /> : null}
    </div>
  );
}
