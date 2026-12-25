/**
 * COUNTING NUMBER (part 3): a better version of the rolling digits in CaptionCard.
 *
 *   - the number comes up from below while its digits already count, like a real meter: the first digit
 *     turns a little, each digit after it one turn more, and all slow down together
 *   - moving digits blur only up and down and fade at the edge of their window (before: cut off hard)
 *   - it lands left to right with a small push, a shine runs over it once, and only then the line,
 *     the unit and the label come in
 *
 * The look (colour, outline, font) comes from the caller, so every LOOK can use the same movement.
 */
import { useId } from "react";
import { Easing, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { digitsLike, toAscii } from "./VideoV2";

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
/** Frames until the first digit stands still; each next digit lands STEP frames later. */
const LAND = 20;
const STEP = 2;

/** When the whole number stands still (frames). Lines and labels wait for this. */
export function landsAt(big: string): number {
  const digits = (toAscii(big).match(/[0-9]/g) ?? []).length;
  return digits ? LAND + (digits - 1) * STEP : 6;
}

/** Where the strip of digits stands: fast at first, a long soft stop, and a tiny bounce. */
export function rollAt(frame: number, order: number, digit: number): number {
  const end = LAND + order * STEP;
  const p = interpolate(frame, [0, end], [0, 1], { ...clamp, easing: Easing.bezier(0.16, 0.72, 0.24, 1) });
  const bounce = frame > end ? 0.09 * Math.exp(-(frame - end) / 2.6) * Math.sin((frame - end) / 1.7) : 0;
  return p * (digit + 10 * order) + bounce;
}

export function CountNumber({ big, size, digit, unitScale = 0.62, unitStyle }: { big: string; size: number; /** Colour, outline and shadow of a character. */ digit: React.CSSProperties; unitScale?: number; unitStyle?: React.CSSProperties }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const land = landsAt(big);
  // A Nepali word stays whole: its vowel signs belong to the letter before them.
  const chars = toAscii(big).match(/[\u0900-\u097F]+|[A-Za-z%°]+|[^]/gu) ?? [];
  const rise = spring({ frame, fps, config: { damping: 15, mass: 0.6, stiffness: 120 } });
  const push = interpolate(frame, [land - 2, land + 1, land + 9], [0, 1, 0], { ...clamp, easing: Easing.out(Easing.quad) });
  const unit = interpolate(frame, [land - 5, land + 3], [0, 1], { ...clamp, easing: Easing.out(Easing.cubic) });
  const shine = interpolate(frame, [land + 1, land + 15], [-30, 130], clamp);
  let order = 0;
  const row = (light: boolean) => {
    order = 0;
    return chars.map((ch, i) => {
      if (!ch.trim()) return <span key={i} style={{ width: size * 0.24 }} />;
      const style = light ? { ...digit, color: "#fff", WebkitTextStroke: "0 transparent", textShadow: "none" } : digit;
      if (/[0-9]/.test(ch)) return <Window key={i} digit={Number(ch)} order={order++} size={size} sample={big} style={style} />;
      const mark = /^[^\p{L}\p{M}%°]$/u.test(ch); // a comma or a point belongs to the number
      return (
        <span key={i} style={{ ...style, ...(mark ? {} : unitStyle), fontSize: mark ? size : size * unitScale, whiteSpace: "pre", opacity: mark ? interpolate(frame, [3, 9], [0, 1], clamp) : unit, transform: mark ? undefined : `translateX(${(1 - unit) * -26}px)` }}>
          {digitsLike(big, ch)}
        </span>
      );
    });
  };
  const line: React.CSSProperties = { display: "flex", alignItems: "flex-end", lineHeight: 1 };
  return (
    <div style={{ position: "relative", fontSize: size, opacity: Math.min(1, rise * 2), transform: `translateY(${(1 - rise) * size * 0.75}px) scale(${1 + 0.07 * push})`, transformOrigin: "50% 80%" }}>
      <div style={line}>{row(false)}</div>
      {frame > land && shine < 130 ? (
        <div style={{ ...line, position: "absolute", inset: 0, opacity: 0.85, maskImage: `linear-gradient(105deg, transparent ${shine - 16}%, #000 ${shine}%, transparent ${shine + 16}%)` }}>{row(true)}</div>
      ) : null}
    </div>
  );
}

/** One digit of the meter. */
function Window({ digit, order, size, sample, style }: { digit: number; order: number; size: number; sample: string; style: React.CSSProperties }) {
  const frame = useCurrentFrame();
  const id = useId().replace(/[^\w]/g, "");
  const at = rollAt(frame, order, digit);
  const speed = Math.abs(rollAt(frame + 0.5, order, digit) - rollAt(frame - 0.5, order, digit));
  const blur = Math.min(size * 0.11, speed * size * 0.16);
  const tall = size * 1.12;
  const room = Math.round(size * 0.1); // the outline and shadow stick out
  const soft = Math.min(1, speed * 4); // soft window edges only while it moves
  const edge = `rgba(0,0,0,${1 - soft})`;
  const first = Math.max(0, Math.floor(at) - 1);
  return (
    <span style={{ display: "inline-block", position: "relative", height: tall, padding: `${room}px ${room}px`, margin: `${-room}px ${-room}px`, overflow: "hidden", maskImage: `linear-gradient(${edge} 0%, #000 26%, #000 74%, ${edge} 100%)` }}>
      <svg width={0} height={0} style={{ position: "absolute" }}>
        <filter id={id} x="-10%" y="-20%" width="120%" height="140%">
          <feGaussianBlur stdDeviation={`0 ${blur.toFixed(2)}`} />
        </filter>
      </svg>
      {/* An invisible digit keeps the width, so the number never jumps sideways. */}
      <span style={{ ...style, visibility: "hidden", lineHeight: `${tall}px` }}>{digitsLike(sample, "0")}</span>
      <span style={{ position: "absolute", inset: 0, filter: blur > 0.4 ? `url(#${id})` : undefined }}>
        {[0, 1, 2, 3].map((n) => (
          <span key={n} style={{ ...style, position: "absolute", left: 0, right: 0, textAlign: "center", top: room + (first + n - at) * tall, height: tall, lineHeight: `${tall}px` }}>
            {digitsLike(sample, String((first + n) % 10))}
          </span>
        ))}
      </span>
    </span>
  );
}
