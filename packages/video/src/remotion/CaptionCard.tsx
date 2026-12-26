/**
 * SUBJECT RULES (C), 2026-12-07: number / year / date / time cards in the CAPTION style.
 *
 * The owner found the old card (a dark box with a number that counts 0 -> 8849) old and blocky.
 * This card looks like part of the captions instead:
 *   - the same caption font, white / yellow text with a thick black outline and a hard shadow,
 *     no box behind it;
 *   - each digit ROLLS into place like a car's distance meter, left to right, with a little motion
 *     blur, so the number "lands" just as the voice says it (the card starts 0.15 s before the word);
 *   - a yellow swoosh line draws itself under the number, then the small label rises in;
 *   - a time turns the hands of a clock to that time, a date flips a desk calendar to that day
 *     (the clock and calendar drawings are shared with the old cards, without the dark box).
 * Nothing on screen is frozen: the card floats a little, then shrinks and fades away at the end.
 */
import { Easing, Sequence, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import type { V2Card } from "../v2types";
import { LOGO } from "./Logo";
import { WORD_POP_FONT } from "./WordPop";
import { CountNumber } from "./CountNumber";
import { landsAt } from "./count-roll";
import { CalendarFlip, ClockFace, digitsLike, parseDate, parseTime, toAscii, useLayout } from "./VideoV2";

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
/** The captions' highlight yellow and outline (see WordPop / VideoV2 captions). */
const YELLOW = "#FFE14D";
const OUTLINE = "#000";

/** Caption font for the words; Nepali digits (१९६२) read best in Mukta / Baloo. */
const captionFont = (language: "ne" | "en") => WORD_POP_FONT[language];

/** Text in the caption style: thick black outline drawn under the fill, hard shadow below. */
function outlined(size: number, color: string): React.CSSProperties {
  return {
    color,
    WebkitTextStroke: `${Math.round(size * 0.075)}px ${OUTLINE}`,
    paintOrder: "stroke fill",
    textShadow: `0 ${Math.round(size * 0.05)}px 0 rgba(0,0,0,0.9), 0 0 ${Math.round(size * 0.25)}px rgba(0,0,0,0.45)`,
  };
}

export function CaptionCard({ card, language, frames, count = false }: { card: V2Card; language: "ne" | "en"; frames: number; /** The better counting number (part 3). */ count?: boolean }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const layout = useLayout();
  const kind = card.kind ?? "number";
  // Pop in (a little overshoot), float, then shrink + fade in the last 7 frames.
  const inn = spring({ frame, fps, config: { damping: 12, mass: 0.55, stiffness: 170 } });
  const out = interpolate(frame, [frames - 7, frames], [1, 0], clamp);
  const float = Math.sin(frame / 12) * 6;

  let body: React.ReactNode = null;
  if (kind === "time" && parseTime(card.big)) body = <Lifted><ClockFace big={card.big} language={language} /></Lifted>;
  if (kind === "date" && parseDate(card.big)) body = <Lifted><CalendarFlip big={card.big} language={language} /></Lifted>;
  // A year is a name, not an amount: it stands still from the first frame (2026-12-26).
  const year = kind === "year";
  const counting = count && !body && !year;
  // The line and the label come in when the number has landed.
  const wait = counting ? landsAt(card.big) - 7 : 0;
  if (counting) {
    const size = card.big.length > 9 ? 164 : 210;
    body = (
      <div style={{ fontFamily: /[०-९]/.test(card.big) ? '"Mukta", "Baloo 2", "Noto Sans Devanagari", sans-serif' : captionFont(language), fontWeight: 800, letterSpacing: -2 }}>
        <CountNumber big={card.big} size={size} digit={outlined(size, YELLOW)} unitStyle={outlined(size * 0.62, "white")} />
      </div>
    );
  }
  if (count && year) {
    body = <div style={{ ...outlined(210, YELLOW), fontFamily: /[०-९]/.test(card.big) ? '"Mukta", "Baloo 2", "Noto Sans Devanagari", sans-serif' : captionFont(language), fontWeight: 800, fontSize: 210, lineHeight: 1.12, letterSpacing: -2 }}>{card.big}</div>;
  }
  body ??= <RollingNumber big={card.big} language={language} />;

  return (
    <div style={{ position: "absolute", top: layout.cardTop, left: 0, right: 0, display: "flex", justifyContent: "center", opacity: out }}>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          transformOrigin: "50% 40%",
          transform: `translateY(${float + (counting ? 0 : (1 - inn) * 50) - (1 - out) * 30}px) scale(${layout.cardScale * (counting ? 1 : 0.55 + 0.45 * inn) * (1 - 0.12 * (1 - out))})`,
        }}
      >
        {body}
        <Sequence from={wait} layout="none">
          <Swoosh language={language} />
          {card.small ? <Label text={card.small} language={language} /> : null}
        </Sequence>
      </div>
    </div>
  );
}

/** The clock / calendar drawings with a soft shadow, so they stand out on any picture without a box. */
function Lifted({ children }: { children: React.ReactNode }) {
  return <div style={{ filter: "drop-shadow(0 14px 18px rgba(0,0,0,0.6))" }}>{children}</div>;
}

/**
 * NUMBER / YEAR: every digit rolls from 0 to its value, one after the other (left to right).
 * Commas, units and words around the number ("8,849 m", "७५२ गैंडा") stay still and fade in.
 */
function RollingNumber({ big, language }: { big: string; language: "ne" | "en" }) {
  const frame = useCurrentFrame();
  const size = big.length > 9 ? 150 : 190;
  const font = /[०-९]/.test(big) ? '"Mukta", "Baloo 2", "Noto Sans Devanagari", sans-serif' : captionFont(language);
  // Digits one by one, but a Nepali word stays WHOLE: its vowel signs belong to the letter before them
  // ("सेमी" cut into single characters showed dotted circles).
  const chars = toAscii(big).match(/[\u0900-\u097F]+|[^]/gu) ?? [];
  let digitNo = 0;
  return (
    <div style={{ display: "flex", alignItems: "flex-end", fontFamily: font, fontWeight: 800, fontSize: size, lineHeight: 1, letterSpacing: -2 }}>
      {chars.map((ch, i) => {
        if (/[0-9]/.test(ch)) {
          const n = digitNo++;
          return <Digit key={i} digit={Number(ch)} delay={1 + n * 2} size={size} sample={big} />;
        }
        // Not a digit: shown as it is, in the caption style.
        const show = interpolate(frame, [2, 8], [0, 1], clamp);
        // A space needs its own width: the thick outlines covered the small one ("50MILLION", 2026-12-25).
        if (!ch.trim()) return <span key={i} style={{ width: size * 0.26 }} />;
        return (
          <span key={i} style={{ ...outlined(size, ch.trim() ? YELLOW : "transparent"), opacity: show, fontSize: /[,.]/.test(ch) ? size : size * 0.62, whiteSpace: "pre" }}>
            {digitsLike(big, ch)}
          </span>
        );
      })}
    </div>
  );
}

/** One digit window: a strip 0-9 (+ the digit) scrolls up and stops on the digit, with a small bounce. */
function Digit({ digit, delay, size, sample }: { digit: number; delay: number; size: number; sample: string }) {
  const frame = useCurrentFrame();
  const p = interpolate(frame, [delay, delay + 16], [0, 1], { ...clamp, easing: Easing.bezier(0.15, 0.85, 0.3, 1.12) });
  const steps = 10 + digit; // one full turn, then on to the digit
  const pos = p * steps;
  const blur = Math.min(5, Math.abs(1 - p) * 9);
  const strip = Array.from({ length: steps + 2 }, (_, i) => i % 10);
  const pad = Math.round(size * 0.08); // room for the outline, so it is not cut off
  return (
    <span style={{ display: "inline-block", height: size * 1.08, overflow: "hidden", padding: `0 ${pad}px`, margin: `0 ${-pad}px`, verticalAlign: "bottom" }}>
      <span style={{ display: "flex", flexDirection: "column", transform: `translateY(${-pos * size * 1.08}px)`, filter: `blur(${blur}px)` }}>
        {strip.map((d, i) => (
          <span key={i} style={{ height: size * 1.08, lineHeight: `${size * 1.08}px`, ...outlined(size, YELLOW) }}>
            {digitsLike(sample, String(d))}
          </span>
        ))}
      </span>
    </span>
  );
}

/** A yellow brush line that draws itself under the number (left to right). */
function Swoosh({ language }: { language: "ne" | "en" }) {
  const frame = useCurrentFrame();
  const w = interpolate(frame, [8, 18], [0, 1], { ...clamp, easing: Easing.out(Easing.cubic) });
  void language;
  return (
    <div style={{ width: 420, height: 18, marginTop: 4, display: "flex", justifyContent: "center" }}>
      <div
        style={{
          width: `${w * 100}%`,
          height: "100%",
          borderRadius: 999,
          background: `linear-gradient(90deg, ${LOGO.marigold}, ${YELLOW})`,
          border: `4px solid ${OUTLINE}`,
          boxShadow: "0 6px 0 rgba(0,0,0,0.85)",
          transform: "rotate(-2deg)",
        }}
      />
    </div>
  );
}

/** The small words under the number ("metres high"), white caption style, rising in. */
function Label({ text, language }: { text: string; language: "ne" | "en" }) {
  const frame = useCurrentFrame();
  const show = interpolate(frame, [10, 17], [0, 1], { ...clamp, easing: Easing.out(Easing.cubic) });
  const size = text.length > 22 ? 52 : 62;
  return (
    <div
      style={{
        marginTop: 14,
        maxWidth: 900,
        textAlign: "center",
        fontFamily: captionFont(language),
        fontWeight: 800,
        fontSize: size,
        lineHeight: 1.15,
        textTransform: language === "en" ? "uppercase" : undefined,
        opacity: show,
        transform: `translateY(${(1 - show) * 24}px)`,
        ...outlined(size, "white"),
      }}
    >
      {text}
    </div>
  );
}
