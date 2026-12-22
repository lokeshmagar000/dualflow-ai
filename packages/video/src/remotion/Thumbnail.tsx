/**
 * The thumbnail (owner's new design system, 2026-11-29): one question, one feeling, one strong photo.
 *
 * 5 styles, rotated from video to video (see ../thumbstyle.ts):
 *   cinematic  big real photo on the right, bold headline on the left, deep blue light
 *   number     red number box + yellow key word, mysterious dark photo
 *   question   2-4 word question, giant glowing "?", the photo with a soft blur behind the text
 *   map        a glowing map of Nepal with the photo inside it, red / blue / gold light
 *   closeup    the subject zoomed in (60% of the picture), text on the other 40%
 *
 * The same rules in every style:
 *   - few words, very big; the key word 25% bigger in golden yellow
 *   - white text + thick black outline and shadow (readable on a small phone)
 *   - two fonts: Anton (English) / Mukta ExtraBold (Nepali) for the headline,
 *     League Spartan / Noto Sans Devanagari for the small labels
 *   - cinematic picture: colour grading, light rays, glow and a vignette, never a flat gradient
 *   - the logo is small (top left), so most of the attention goes to the subject
 *   - the series ribbon ("NEPAL FACT #12") bottom left, like a red brush stroke
 *
 * SMALL TEXT (owner, 2026-12-11, props.compact): the words were covering the photo. Now:
 *   - the headline is about 35% smaller and sits low on the text side, so the photo stays clear
 *   - the photo gets more room (wide: 74% of the width, tall: the top 74%) and less dark shading
 *   - number style: just the number in yellow, left of the words, no red box, smaller than the old box
 *   - Nepali headline in Noto Sans Devanagari (open letters, clean conjuncts) with a thinner outline,
 *     so letters like क्ष, त्र, ङ्ग and the matras stay sharp when small
 *   compact off (THUMB_TEXT=big) = the big-text look below, exactly as before.
 *
 * One drawing, three sizes (see THUMBNAIL_SIZES): wide 1280x720 (YouTube), tall 1080x1920 (Shorts),
 * 1080x1350 (feed). Wide: text left, photo right. Tall: photo on top, text below.
 */
import { useEffect, useMemo, useState } from "react";
import { AbsoluteFill, Img, OffthreadVideo, continueRender, delayRender, useVideoConfig } from "remotion";
import type { Media, ThumbnailProps } from "../types";
import { pickThumbnailStyle, splitHeadline, type ThumbnailStyle } from "../thumbstyle";
import { Brand } from "./common";
import { LOGO, SparkIcon } from "./Logo";
import { ThumbnailFull } from "./ThumbnailFull";

/** The design system's colours. */
export const THUMB = {
  white: "#FFFFFF",
  yellow: "#FFD21F", // golden yellow highlight
  red: "#E3192F", // accent
  deepBlue: "#071A4A",
  black: "#000000",
};

/** Headline font (big words) and label font (ribbon, small text): two fonts that go together. */
export const HEADLINE = { en: '"Anton", "Baloo 2", sans-serif', ne: '"Mukta", "Noto Sans Devanagari", sans-serif' } as const;
const HEADLINE_WEIGHT = { en: 400, ne: 800 } as const;
const LABEL = { en: '"League Spartan", "Baloo 2", sans-serif', ne: '"Noto Sans Devanagari", "Baloo 2", sans-serif' } as const;
const LINE_HEIGHT = { en: 1.0, ne: 1.18 } as const;
/** SMALL TEXT: the Nepali headline font. Noto Sans Devanagari is built for screens: open shapes,
 * correct half-letters and conjuncts, readable at small sizes. Taller line height keeps the matras
 * (ि ी ु ू ृ) from touching the next line. */
export const CLEAN_NE = { font: '"Noto Sans Devanagari", "Mukta", sans-serif', weight: 800, lineHeight: 1.34 } as const;
/** SMALL TEXT: biggest headline size (before 175 wide / 230 tall) and the plain number size (no box). */
const COMPACT_MAX = { wide: 112, tall: 150 } as const;
const COMPACT_NUMBER = { wide: 150, tall: 210 } as const;

/** The key word is this much bigger than the other words. */
export const KEY_SCALE = 1.25;

/** Wait for the fonts, then say "ready" so the text can be measured with the real letters. */
export function useFontsReady(): boolean {
  const [handle] = useState(() => delayRender("Loading thumbnail fonts"));
  const [ready, setReady] = useState(false);
  useEffect(() => {
    Promise.all([
      document.fonts.load(`400 100px "Anton"`, "NEPAL 3 ?"),
      document.fonts.load(`800 100px "Mukta"`, "सगरमाथाका ३ रहस्य?"),
      document.fonts.load(`800 100px "League Spartan"`, "NEPAL FACT #12"),
      document.fonts.load(`800 100px "Noto Sans Devanagari"`, "नेपाल तथ्य #१२"),
      document.fonts.load(`800 64px "Baloo 2"`, "नमस्ते फ्याक्ट्स Namaste Facts"),
    ])
      .catch(() => undefined)
      .then(() => setReady(true));
  }, []);
  useEffect(() => {
    if (ready) continueRender(handle);
  }, [ready, handle]);
  return ready;
}

/** Width of a text at font size 100, measured with the real font (canvas). */
export function measurer(font: string, weight: number, upper: boolean) {
  const ctx = typeof document !== "undefined" ? document.createElement("canvas").getContext("2d") : null;
  return (text: string) => {
    const t = upper ? text.toUpperCase() : text;
    if (!ctx) return [...t].length * 50;
    ctx.font = `${weight} 100px ${font}`;
    return ctx.measureText(t).width;
  };
}

type Layout = { size: number; lines: { words: number[] }[] };

/**
 * The biggest font size where every line fits the box width and all lines fit its height.
 * The words before the key word are wrapped into lines; the key word gets its own line, 25% bigger.
 */
export function fitHeadline(
  words: string[],
  key: number,
  box: { width: number; height: number },
  maxSize: number,
  widthAt100: (t: string) => number,
  lineHeight: number,
): Layout {
  const space = widthAt100(" ");
  const before = words.map((_, i) => i).filter((i) => i !== key);
  for (let size = maxSize; size > 30; size *= 0.96) {
    const s = size / 100;
    const lines: { words: number[] }[] = [];
    let used = 0;
    for (const i of before) {
      const w = widthAt100(words[i]!) * s;
      const last = lines.at(-1);
      if (last && used + space * s + w <= box.width) {
        last.words.push(i);
        used += space * s + w;
      } else {
        lines.push({ words: [i] });
        used = w;
      }
    }
    const tooWide = lines.some((l) => l.words.length === 1 && widthAt100(words[l.words[0]!]!) * s > box.width);
    const keyFits = words.length === 0 || widthAt100(words[key]!) * s * KEY_SCALE <= box.width;
    const height = (lines.length * size + (words.length ? size * KEY_SCALE : 0)) * lineHeight;
    if (!tooWide && keyFits && height <= box.height) return { size: Math.floor(size), lines: [...lines, { words: [key] }] };
  }
  return { size: 30, lines: [...before.map((i) => ({ words: [i] })), { words: [key] }] };
}

/** FULL PHOTO look (2026-12-22) when there is a photo; otherwise the 5 styles below, as before. */
export function Thumbnail(props: ThumbnailProps) {
  return props.fullPhoto && props.media ? <ThumbnailFull {...props} media={props.media} /> : <StyledThumbnail {...props} />;
}

function StyledThumbnail(props: ThumbnailProps) {
  const ready = useFontsReady();
  const { width, height } = useVideoConfig();
  const wide = width > height;
  const ne = props.language === "ne";
  const u = width / (wide ? 1280 : 1080); // sizes below are for 1280 (wide) or 1080 (tall) px
  // SUBJECT RULES: tall thumbnails keep everything inside the middle 3:4 (see TALL_SAFE).
  const safe = Boolean(props.safe) && !wide;
  const safeTop = (TALL_SAFE.top / TALL_SAFE.height) * height;
  const style: ThumbnailStyle =
    props.style ?? pickThumbnailStyle({ headline: props.headline, seed: props.headline, hasPicture: Boolean(props.media) });
  const { number, words, key } = splitHeadline(props.headline, style);
  const compact = Boolean(props.compact);
  const font = ne && compact ? CLEAN_NE.font : HEADLINE[props.language];
  const weight = ne && compact ? CLEAN_NE.weight : HEADLINE_WEIGHT[props.language];
  const lineHeight = ne && compact ? CLEAN_NE.lineHeight : LINE_HEIGHT[props.language];

  // Where the headline goes.
  const numberBox = number && !compact ? (wide ? 230 : 300) * u : 0;
  // SMALL TEXT: the plain number stands left of the words (one row), so the words keep their full height.
  const numberSize = number && compact ? (wide ? COMPACT_NUMBER.wide : COMPACT_NUMBER.tall) * u : 0;
  const numberFont = ne ? CLEAN_NE.font : HEADLINE.en;
  const numberWeight = ne ? CLEAN_NE.weight : 400;
  const numberGap = numberSize * 0.22;
  const numberWidth = useMemo(
    () => (number && compact ? measurer(numberFont, numberWeight, false)(number) * (numberSize / 100) + numberGap : 0),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ready, number, compact, numberSize],
  );
  const box = compact
    ? compactBox({ style, wide, safe, u, height, series: Boolean(props.series), hasNumber: Boolean(number) })
    : wide
    ? {
        left: (style === "number" ? 48 + numberBox + 22 : 52) * u,
        top: 108 * u,
        width: (style === "closeup" ? 560 : style === "number" ? 700 - numberBox : style === "question" ? 660 : 640) * u,
        height: (props.series ? 470 : 540) * u,
      }
    : safe
      ? {
          // SAFE: the words end above the 240 px that profile grids cut off at the bottom
          // (and above the series ribbon, which moves up too).
          left: 56 * u,
          top: height * (style === "number" ? 0.6 : 0.55),
          width: 968 * u,
          height: height * (style === "number" ? 0.255 : 0.29) - (props.series ? 70 * u : 0),
        }
      : {
          left: 56 * u,
          top: height * (style === "number" ? 0.6 : 0.54),
          width: 968 * u,
          height: height * (style === "number" ? 0.27 : 0.33) - (props.series ? 40 * u : 0),
        };
  const maxSize = (compact ? (wide ? COMPACT_MAX.wide : COMPACT_MAX.tall) : wide ? 175 : 230) * u;
  const layout = useMemo(
    () => fitHeadline(words, key, { width: box.width - numberWidth, height: box.height }, maxSize, measurer(font, weight, !ne), lineHeight),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ready, props.headline, style, width, height, compact, numberWidth],
  );
  const size = layout.size;
  const frame = ne ? LOGO.crimson : LOGO.marigold;

  return (
    <AbsoluteFill style={{ backgroundColor: "#050914", overflow: "hidden" }}>
      <Scene style={style} media={props.media ?? null} wide={wide} width={width} height={height} safe={safe} compact={compact} />

      {/* Small logo, top left. */}
      <Brand name={props.brand} tag={props.brandTag} scale={u * (wide ? 0.78 : 1.1)} opacity={1} top={safe ? safeTop + 24 * u : undefined} />

      {/* Number style: the red number box. */}
      {number && !compact && (
        <NumberBox
          text={number}
          ne={ne}
          size={numberBox}
          style={
            wide
              ? { left: 44 * u, top: box.top + (box.height - numberBox * 1.1) / 2 }
              : { left: (width - numberBox) / 2, top: box.top - numberBox * 1.12 }
          }
        />
      )}

      {/* The headline. */}
      <div
        style={{
          position: "absolute",
          ...box,
          display: "flex",
          flexDirection: number && compact ? "row" : "column",
          justifyContent: number && compact ? (wide ? "flex-start" : "center") : compact ? "flex-end" : "center",
          alignItems: number && compact ? "center" : wide ? "flex-start" : "center",
          gap: numberGap,
          transform: `rotate(${compact ? (wide ? -2 : -1) : wide ? -3 : -2}deg)`,
          opacity: ready ? 1 : 0,
        }}
      >
        {/* SMALL TEXT: number style shows just the number, in yellow, left of the words (no box). */}
        {number && compact && (
          <div
            style={{
              fontFamily: numberFont,
              fontWeight: numberWeight,
              fontSize: numberSize,
              lineHeight: ne ? 1.2 : 1.02,
              whiteSpace: "nowrap",
              transform: ne ? undefined : "skewX(-7deg)",
            }}
          >
            <BigText text={number} size={numberSize} color={THUMB.yellow} outline={ne ? 0.05 : 0.07} />
          </div>
        )}
        <div style={{ display: "flex", flexDirection: "column", alignItems: wide || (number && compact) ? "flex-start" : "center" }}>
          {layout.lines.map((line, li) => {
            const isKey = line.words.includes(key) && li === layout.lines.length - 1;
            const s = isKey ? size * KEY_SCALE : size;
            return (
              <div
                key={li}
                style={{
                  fontFamily: font,
                  fontWeight: weight,
                  fontSize: s,
                  lineHeight,
                  whiteSpace: "nowrap",
                  textTransform: ne ? undefined : "uppercase",
                  letterSpacing: ne ? 0 : s * 0.005,
                  transform: ne ? undefined : "skewX(-7deg)",
                  marginTop: isKey && style === "cinematic" ? s * 0.06 : 0,
                }}
              >
                {isKey && style === "cinematic" ? (
                  <BrushWord text={words[key] ?? ""} size={s} ne={ne} />
                ) : (
                  <BigText
                    text={line.words.map((i) => words[i]).join(" ")}
                    size={s}
                    color={isKey ? THUMB.yellow : THUMB.white}
                    outline={compact ? (ne ? 0.05 : 0.07) : undefined}
                  />
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Question style: a giant glowing question mark next to the words. */}
      {style === "question" && (
        <div
          style={{
            position: "absolute",
            ...(compact
              ? wide
                ? { left: box.left + box.width - 10 * u, top: box.top - 70 * u }
                : { right: 70 * u, top: box.top - 290 * u }
              : wide
                ? { left: 735 * u, top: 60 * u }
                : { right: 60 * u, top: box.top - 470 * u }),
            fontFamily: HEADLINE.en,
            fontSize: (compact ? (wide ? 230 : 260) : wide ? 470 : 440) * u,
            lineHeight: 1,
            color: THUMB.yellow,
            opacity: 0.92,
            transform: "rotate(12deg)",
            WebkitTextStroke: `${(compact ? 7 : 10) * u}px #000`,
            paintOrder: "stroke fill",
            filter: `drop-shadow(0 0 ${30 * u}px rgba(255,210,31,0.75)) drop-shadow(0 ${14 * u}px 0 rgba(0,0,0,0.85))`,
          }}
        >
          ?
        </div>
      )}

      {/* A few sparks (the logo's energy). */}
      <div style={{ position: "absolute", ...(wide ? { left: box.left + box.width - 20 * u, top: compact ? box.top - 40 * u : 96 * u } : { right: 70 * u, top: box.top - 60 * u }) }}>
        <SparkIcon size={(compact ? (wide ? 32 : 50) : wide ? 44 : 70) * u} color={THUMB.yellow} />
      </div>

      {/* Growth series: a brush-stroke ribbon, bottom left ("— NEPAL FACT #12 —"). */}
      {props.series && <SeriesRibbon label={props.series.label} color={props.series.color} ne={ne} u={u} wide={wide} bottom={safe ? safeTop + 20 * u : undefined} />}

      {/* Thin frame in the channel colour: gold for English, red for Nepali. */}
      <AbsoluteFill style={{ boxShadow: `inset 0 0 0 ${(wide ? 5 : 8) * u}px ${frame}, inset 0 0 ${30 * u}px ${frame}88` }} />
    </AbsoluteFill>
  );
}

/**
 * SMALL TEXT: the headline box. Low on the text side (bottom left of a wide picture, under the
 * photo on a tall one), so the subject keeps most of the picture.
 * Tall + safe: the words still end above the series ribbon and the 240 px that profile grids cut.
 */
export function compactBox(o: {
  style: ThumbnailStyle;
  wide: boolean;
  safe: boolean;
  u: number;
  height: number;
  series: boolean;
  hasNumber: boolean;
}): { left: number; top: number; width: number; height: number } {
  const { u, height } = o;
  if (o.wide) {
    const boxH = (o.hasNumber ? 330 : 290) * u;
    const bottomRoom = (o.series ? 108 : 52) * u;
    return { left: 52 * u, top: height - bottomRoom - boxH, width: (o.style === "closeup" ? 470 : 520) * u, height: boxH };
  }
  const extra = o.hasNumber ? 0.03 : 0; // the number row is taller than two small lines
  if (o.safe) return { left: 56 * u, top: height * (0.66 - extra), width: 968 * u, height: height * (0.16 + extra) };
  return { left: 56 * u, top: height * (0.69 - extra), width: 968 * u, height: height * (0.19 + extra) - (o.series ? 60 * u : 0) };
}

/** Big white (or yellow) words with a thick black outline and a hard black shadow. */
export function BigText({ text, size, color, outline }: { text: string; size: number; color: string; outline?: number }) {
  // outline = stroke width as a part of the font size. SMALL TEXT uses a thinner one (Devanagari
  // conjuncts fill up and blur under a thick stroke).
  const stroke = outline === undefined ? Math.max(5, size * 0.085) : Math.max(3, size * outline);
  return (
    <span
      style={{
        color,
        WebkitTextStroke: `${stroke}px #000`,
        paintOrder: "stroke fill",
        textShadow: `0 ${size * 0.06}px 0 #000, 0 ${size * 0.1}px ${size * 0.22}px rgba(0,0,0,0.85)${
          color === THUMB.yellow ? `, 0 0 ${size * 0.35}px rgba(255,180,0,0.45)` : ""
        }`,
      }}
    >
      {text}
    </span>
  );
}

/** Cinematic style: the key word on a yellow paint stroke, in dark ink (like "UNIQUE" in the reference). */
function BrushWord({ text, size, ne }: { text: string; size: number; ne: boolean }) {
  return (
    <span style={{ position: "relative", display: "inline-block", padding: `0 ${size * 0.18}px` }}>
      <span
        style={{
          position: "absolute",
          left: -size * 0.05,
          right: -size * 0.12,
          top: ne ? size * 0.12 : size * 0.06,
          bottom: ne ? size * 0.02 : size * 0.02,
          background: `linear-gradient(180deg, #FFE45C 0%, ${THUMB.yellow} 45%, #F2B800 100%)`,
          clipPath:
            "polygon(2% 18%, 8% 4%, 30% 9%, 55% 2%, 80% 7%, 98% 0%, 100% 30%, 97% 62%, 100% 92%, 76% 96%, 50% 100%, 24% 94%, 5% 100%, 0% 70%, 3% 45%)",
          boxShadow: `0 ${size * 0.06}px 0 #000`,
          filter: `drop-shadow(0 ${size * 0.07}px 0 rgba(0,0,0,0.9))`,
        }}
      />
      <span style={{ position: "relative", color: "#111", textShadow: "none" }}>{text}</span>
    </span>
  );
}

function NumberBox({ text, ne, size, style }: { text: string; ne: boolean; size: number; style: React.CSSProperties }) {
  return (
    <div
      style={{
        position: "absolute",
        ...style,
        width: size,
        height: size * 1.1,
        borderRadius: size * 0.16,
        background: `linear-gradient(160deg, #FF4A4A 0%, ${THUMB.red} 45%, #9E0B1C 100%)`,
        border: `${size * 0.035}px solid #fff`,
        boxShadow: `0 ${size * 0.06}px 0 #000, 0 ${size * 0.08}px ${size * 0.25}px rgba(0,0,0,0.8), 0 0 ${size * 0.3}px rgba(227,25,47,0.6)`,
        transform: "rotate(-5deg)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        fontFamily: ne ? HEADLINE.ne : HEADLINE.en,
        fontWeight: ne ? 800 : 400,
        fontSize: size * (text.length > 2 ? 0.62 : text.length > 1 ? 0.8 : 1.0),
        lineHeight: 1,
        paddingTop: ne ? size * 0.08 : 0,
        color: "#fff",
        WebkitTextStroke: `${size * 0.03}px #000`,
        paintOrder: "stroke fill",
        textShadow: `0 ${size * 0.05}px 0 #000`,
      }}
    >
      {text}
    </div>
  );
}

function SeriesRibbon({ label, color, ne, u, wide, bottom }: { label: string; color: string; ne: boolean; u: number; wide: boolean; bottom?: number }) {
  const fs = (wide ? 34 : 50) * u;
  return (
    <div style={{ position: "absolute", left: (wide ? 40 : 40) * u, bottom: bottom ?? (wide ? 34 : 70) * u, transform: "rotate(-3deg)" }}>
      <div
        style={{
          position: "relative",
          padding: `${fs * 0.3}px ${fs * 1.1}px ${fs * 0.22}px`,
          fontFamily: LABEL[ne ? "ne" : "en"],
          fontWeight: 800,
          fontSize: fs,
          lineHeight: 1.15,
          color: "#fff",
          textTransform: ne ? undefined : "uppercase",
          letterSpacing: ne ? 0 : fs * 0.04,
          textShadow: `0 ${fs * 0.06}px 0 rgba(0,0,0,0.7)`,
          whiteSpace: "nowrap",
        }}
      >
        <span
          style={{
            position: "absolute",
            inset: 0,
            background: `linear-gradient(90deg, transparent 0%, ${color} 9%, ${color} 88%, transparent 100%)`,
            clipPath:
              "polygon(0% 40%, 5% 8%, 22% 14%, 45% 0%, 70% 10%, 92% 2%, 100% 35%, 96% 70%, 100% 100%, 75% 90%, 50% 100%, 26% 88%, 6% 98%, 2% 72%)",
            filter: `drop-shadow(0 ${4 * u}px ${8 * u}px rgba(0,0,0,0.6))`,
          }}
        />
        <span style={{ position: "relative" }}>— {label} —</span>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------------------------------
 * THE PICTURE: photo (or a clip frame), colour grading and light effects, per style.
 * ---------------------------------------------------------------------------------------- */

function Picture({ media, style }: { media: Media; style: React.CSSProperties }) {
  const fill: React.CSSProperties = { width: "100%", height: "100%", objectFit: "cover", ...style };
  if (media.kind === "video") return <OffthreadVideo src={media.src} muted style={fill} startFrom={Math.round((media.atSec ?? 0) * 30)} />;
  return <Img src={media.src} style={fill} />;
}

/** Colour grade used on every photo: richer colours and contrast, like a film still. */
const GRADE = "saturate(1.35) contrast(1.15) brightness(1.03)";

function Scene({
  style,
  media,
  wide,
  width,
  height,
  safe = false,
  compact = false,
}: {
  style: ThumbnailStyle;
  media: Media | null;
  wide: boolean;
  width: number;
  height: number;
  safe?: boolean;
  compact?: boolean;
}) {
  if (style === "map") return <MapScene media={media} wide={wide} width={width} height={height} safe={safe} compact={compact} />;

  // Where the sharp subject sits: right side (wide) or top (tall).
  // SAFE (tall): the sharp picture starts BELOW the 240 px that profile grids cut off, so a head or a
  // peak is never lost; the blurred copy of the same photo fills the very top.
  // SMALL TEXT: the photo gets more of the picture, because the words need less room.
  const subject: React.CSSProperties = compact
    ? wide
      ? { left: style === "closeup" ? "30%" : "26%", top: 0, width: style === "closeup" ? "70%" : "74%", height: "100%" }
      : safe
        ? { left: 0, top: "11%", width: "100%", height: "60%" }
        : { left: 0, top: 0, width: "100%", height: "74%" }
    : wide
      ? { left: style === "closeup" ? "40%" : "34%", top: 0, width: style === "closeup" ? "60%" : "66%", height: "100%" }
      : safe
        ? { left: 0, top: "11%", width: "100%", height: style === "closeup" ? "55%" : "52%" }
        : { left: 0, top: 0, width: "100%", height: style === "closeup" ? "64%" : "60%" };
  const fade = wide
    ? `linear-gradient(to right, transparent 0%, #000 ${compact ? 16 : 22}%, #000 100%)`
    : safe
      ? `linear-gradient(to bottom, transparent 0%, #000 7%, #000 ${compact ? 80 : 74}%, transparent 100%)`
      : `linear-gradient(to bottom, #000 0%, #000 ${compact ? 80 : 72}%, transparent 100%)`;
  // SAFE: a gentle zoom only, centred on where the picture check saw the subject (top / middle / bottom).
  const zoom = safe ? (style === "closeup" ? 1.15 : 1.03) : style === "closeup" ? (compact ? 1.3 : 1.45) : style === "number" ? 1.1 : 1.04;
  const focusY = media?.subjectZone === "top" ? "18%" : media?.subjectZone === "bottom" ? "78%" : "45%";
  const aim: React.CSSProperties = safe ? { objectPosition: `50% ${focusY}`, transformOrigin: `50% ${focusY}` } : {};
  const tint =
    style === "number"
      ? "rgba(10,8,30,0.35)" // darker, mysterious
      : style === "question"
        ? "rgba(30,15,5,0.15)"
        : "rgba(0,0,0,0)";

  return (
    <AbsoluteFill>
      {/* 1. Backdrop: the same picture, big, blurred and dark (or a rich light when there is no picture). */}
      {media ? (
        <AbsoluteFill style={{ filter: `blur(${(wide ? 26 : 34)}px) brightness(0.5) ${GRADE}`, transform: "scale(1.2)" }}>
          <Picture media={media} style={{}} />
        </AbsoluteFill>
      ) : (
        <AbsoluteFill
          style={{
            background: `radial-gradient(ellipse at 75% 30%, #2C5BD8 0%, ${THUMB.deepBlue} 45%, #02040C 100%)`,
          }}
        />
      )}
      {/* 2. Deep blue cinematic light from the text side. */}
      <AbsoluteFill
        style={{
          // SMALL TEXT: lighter and lower, so less of the photo is darkened.
          background: compact
            ? wide
              ? `linear-gradient(to right, rgba(4,14,52,0.92) 0%, rgba(7,26,74,0.6) 24%, rgba(7,26,74,0) 46%)`
              : `linear-gradient(to top, rgba(4,14,52,0.96) 0%, rgba(7,26,74,0.7) 24%, rgba(7,26,74,0) 40%)`
            : wide
              ? `linear-gradient(to right, rgba(4,14,52,0.96) 0%, rgba(7,26,74,0.75) 30%, rgba(7,26,74,0) 60%)`
              : `linear-gradient(to top, rgba(4,14,52,0.98) 0%, rgba(7,26,74,0.8) 36%, rgba(7,26,74,0) 55%)`,
        }}
      />
      {/* 3. The sharp subject, a little zoomed, with soft edges into the backdrop. */}
      {media && (
        <div
          style={{
            position: "absolute",
            ...subject,
            overflow: "hidden",
            WebkitMaskImage: fade,
            maskImage: fade,
          }}
        >
          <Picture media={media} style={{ filter: GRADE, transform: `scale(${zoom})`, ...aim }} />
          <AbsoluteFill style={{ background: tint }} />
          {/* Teal shadows + warm highlights (the "film look"). */}
          <AbsoluteFill
            style={{
              background: "linear-gradient(135deg, rgba(255,170,60,0.22) 0%, rgba(0,0,0,0) 45%, rgba(0,90,140,0.28) 100%)",
              mixBlendMode: "soft-light",
            }}
          />
        </div>
      )}
      {/* 4. Light: sun flare and soft rays from the top of the picture. */}
      <AbsoluteFill
        style={{
          background: wide
            ? `radial-gradient(circle at 78% 8%, rgba(255,236,190,0.55) 0%, rgba(255,190,90,0.22) 12%, transparent 34%)`
            : `radial-gradient(circle at 70% 6%, rgba(255,236,190,0.5) 0%, rgba(255,190,90,0.2) 12%, transparent 32%)`,
          mixBlendMode: "screen",
        }}
      />
      <AbsoluteFill
        style={{
          background: `repeating-conic-gradient(from 195deg at ${wide ? "80% -8%" : "70% -4%"}, rgba(255,240,200,0.07) 0deg 3deg, transparent 3deg 8deg)`,
          WebkitMaskImage: `radial-gradient(circle at ${wide ? "80% 0%" : "70% 0%"}, #000 0%, transparent ${wide ? 70 : 60}%)`,
          maskImage: `radial-gradient(circle at ${wide ? "80% 0%" : "70% 0%"}, #000 0%, transparent ${wide ? 70 : 60}%)`,
          mixBlendMode: "screen",
        }}
      />
      {/* 5. A red glow behind the words (the logo's energy) and a dark vignette at the edges. */}
      <AbsoluteFill
        style={{
          background: wide
            ? `radial-gradient(ellipse at 22% 62%, rgba(200,16,46,${style === "number" ? 0.4 : 0.28}) 0%, transparent 45%)`
            : `radial-gradient(ellipse at 50% 76%, rgba(200,16,46,${style === "number" ? 0.4 : 0.28}) 0%, transparent 50%)`,
        }}
      />
      <AbsoluteFill style={{ background: "radial-gradient(ellipse at 55% 45%, transparent 55%, rgba(0,0,0,0.6) 100%)" }} />
      {style === "closeup" && (
        // Dramatic light: a warm rim light on the subject's edge.
        <AbsoluteFill
          style={{
            background: wide
              ? "radial-gradient(ellipse at 42% 50%, rgba(255,150,40,0.35) 0%, transparent 30%)"
              : "radial-gradient(ellipse at 50% 62%, rgba(255,150,40,0.35) 0%, transparent 35%)",
            mixBlendMode: "screen",
          }}
        />
      )}
    </AbsoluteFill>
  );
}

/**
 * Nepal's outline (simplified, from longitude / latitude). Drawn in a 1000 x 560 box.
 * West tip on the left, the eastern border on the right.
 */
const NEPAL_LONLAT: [number, number][] = [
  [80.06, 28.84], [80.3, 29.35], [80.55, 29.8], [80.9, 30.12], [81.25, 30.25], [81.55, 30.43],
  [81.95, 30.25], [82.35, 30.05], [82.8, 29.75], [83.25, 29.5], [83.6, 29.2], [84.1, 29.25],
  [84.45, 28.95], [84.85, 28.6], [85.2, 28.55], [85.45, 28.25], [85.9, 28.2], [86.15, 27.98],
  [86.5, 28.05], [86.85, 27.95], [87.2, 27.85], [87.6, 27.85], [88.1, 27.88], [88.18, 27.45],
  [88.05, 27.0], [88.15, 26.65], [88.08, 26.42], [87.6, 26.4], [87.15, 26.42], [86.7, 26.48],
  [86.2, 26.62], [85.8, 26.6], [85.35, 26.78], [84.9, 26.95], [84.62, 27.25], [84.2, 27.48],
  [83.75, 27.45], [83.35, 27.35], [82.95, 27.48], [82.55, 27.62], [82.1, 27.82], [81.75, 27.95],
  [81.35, 28.15], [80.95, 28.42], [80.55, 28.62], [80.25, 28.72],
];
function nepalPath(): string {
  const x = (lon: number) => ((lon - 80.0) / 8.25) * 1000;
  const y = (lat: number) => ((30.5 - lat) / 4.2) * 560;
  return NEPAL_LONLAT.map(([lon, lat], i) => `${i ? "L" : "M"}${x(lon).toFixed(1)},${y(lat).toFixed(1)}`).join(" ") + " Z";
}
const NEPAL = nepalPath();

/** Profile grids show only the middle 3:4 of a 9:16 cover: 240 px of 1920 are cut at the top and bottom
 * (same numbers as TALL_SAFE in @dualflow/shared; kept here so the browser bundle needs no extra package). */
const TALL_SAFE = { top: 240, height: 1920 } as const;

// (The map already sits inside the safe middle part of a tall thumbnail, so `safe` changes nothing here.)
function MapScene({
  media,
  wide,
  width,
  height,
  compact = false,
}: {
  media: Media | null;
  wide: boolean;
  width: number;
  height: number;
  safe?: boolean;
  compact?: boolean;
}) {
  // Map box: right side (wide) or upper middle (tall).
  // SMALL TEXT: a bigger map (more photo), since the words take less room.
  const mapW = wide ? width * (compact ? 0.74 : 0.66) : width * (compact ? 1.08 : 1.02);
  const mapH = mapW * 0.56;
  const left = wide ? width * (compact ? 0.25 : 0.33) : (width - mapW) / 2;
  const top = wide ? (height - mapH) / 2 + height * (compact ? 0 : 0.04) : height * (compact ? 0.24 : 0.2);
  const src = media?.kind === "image" ? media.src : null;
  return (
    <AbsoluteFill>
      {/* Smoky red and blue light on a deep night sky. */}
      <AbsoluteFill
        style={{
          background: `radial-gradient(ellipse at ${wide ? "70% 25%" : "70% 18%"}, rgba(40,90,255,0.55) 0%, transparent 45%),
            radial-gradient(ellipse at ${wide ? "60% 80%" : "30% 50%"}, rgba(220,20,50,0.55) 0%, transparent 45%),
            radial-gradient(ellipse at 15% 40%, rgba(20,40,120,0.7) 0%, transparent 55%),
            linear-gradient(160deg, #0A1240 0%, #060818 60%, #12051A 100%)`,
        }}
      />
      {media && (
        <AbsoluteFill style={{ opacity: 0.25, filter: "blur(30px) saturate(1.4)", transform: "scale(1.2)" }}>
          <Picture media={media} style={{}} />
        </AbsoluteFill>
      )}
      <svg
        viewBox="-30 -30 1060 620"
        style={{ position: "absolute", left, top, width: mapW, height: mapH * (620 / 560), overflow: "visible" }}
      >
        <defs>
          <clipPath id="nepal">
            <path d={NEPAL} />
          </clipPath>
          <linearGradient id="nepalFill" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#2453C9" />
            <stop offset="55%" stopColor="#7A1A6E" />
            <stop offset="100%" stopColor="#C8102E" />
          </linearGradient>
        </defs>
        {/* Outer glow: red, then blue, then a white-hot line. */}
        <path d={NEPAL} fill="none" stroke="#FF2A3D" strokeWidth={34} strokeLinejoin="round" opacity={0.55} style={{ filter: "blur(14px)" }} />
        <path d={NEPAL} fill="none" stroke="#3D7BFF" strokeWidth={18} strokeLinejoin="round" opacity={0.6} style={{ filter: "blur(6px)" }} />
        <g clipPath="url(#nepal)">
          <rect x={-30} y={-30} width={1060} height={620} fill="url(#nepalFill)" />
          {src ? (
            <image href={src} x={0} y={0} width={1000} height={560} preserveAspectRatio="xMidYMid slice" style={{ filter: GRADE }} />
          ) : media ? (
            <foreignObject x={0} y={0} width={1000} height={560}>
              <Picture media={media} style={{ filter: GRADE }} />
            </foreignObject>
          ) : null}
          {/* Golden light inside the map. */}
          <rect x={0} y={0} width={1000} height={560} fill="url(#nepalFill)" opacity={src || media ? 0.15 : 0} />
        </g>
        <path d={NEPAL} fill="none" stroke="#FFFFFF" strokeWidth={5} strokeLinejoin="round" />
        <path d={NEPAL} fill="none" stroke="#FFD21F" strokeWidth={2} strokeLinejoin="round" opacity={0.9} />
      </svg>
      {/* Readable text area: dark on the left (wide) or the bottom (tall). */}
      <AbsoluteFill
        style={{
          background: compact
            ? wide
              ? "linear-gradient(to right, rgba(3,6,24,0.8) 0%, rgba(3,6,24,0.3) 26%, transparent 42%)"
              : "linear-gradient(to top, rgba(3,6,24,0.9) 0%, rgba(3,6,24,0.5) 24%, transparent 38%)"
            : wide
              ? "linear-gradient(to right, rgba(3,6,24,0.85) 0%, rgba(3,6,24,0.4) 35%, transparent 55%)"
              : "linear-gradient(to top, rgba(3,6,24,0.92) 0%, rgba(3,6,24,0.55) 35%, transparent 52%)",
        }}
      />
      <AbsoluteFill style={{ background: "radial-gradient(ellipse at 55% 45%, transparent 55%, rgba(0,0,0,0.55) 100%)" }} />
    </AbsoluteFill>
  );
}
