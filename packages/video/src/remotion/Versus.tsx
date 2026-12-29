/** VERSUS ENDING (versus.ts): the two choices of the last question side by side, each one coming in on its own name. */
import { AbsoluteFill, Easing, Img, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { FPS } from "../types";
import type { V2Versus } from "../v2types";
import { CINEMA, CINEMA_FONT, Credit } from "./common";

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
/** The line between the sides leans: it is this far right of the middle at the top, and this far left at the bottom. */
const LEAN = 40;
const HALF_WIDTH = 540 + LEAN;
/** The names and "VS" stand under the topic chip and the captions stand low: lower names covered both faces (first sample). */
const NAMES_TOP = 285;
const VS_SIZE = 150;

export function Versus({ versus, language, filter, vsAfterMs }: { versus: V2Versus; language: "ne" | "en"; filter?: string; vsAfterMs: number }) {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const at = (ms: number) => Math.round(((ms - versus.startMs) / 1000) * FPS);
  const [, right] = versus.sides;
  const vsFrame = at(right.atMs + vsAfterMs);
  const pop = spring({ frame: frame - vsFrame, fps, config: { damping: 9, mass: 0.5, stiffness: 190 } });
  const flash = frame < vsFrame ? 0 : interpolate(frame - vsFrame, [0, 7], [0.3, 0], clamp);
  const en = language === "en";
  return (
    <AbsoluteFill>
      {versus.sides.map((side, i) => {
        const dir = i === 0 ? -1 : 1;
        const from = at(side.atMs);
        if (frame < from) return null;
        const p = interpolate(frame - from, [0, 8], [0, 1], { ...clamp, easing: Easing.bezier(0.16, 1, 0.3, 1) });
        const zoom = interpolate(frame, [from, durationInFrames], [1.02, 1.12], clamp);
        const size = Math.min(92, Math.round(600 / Math.max(4, [...side.label].length)) + 14);
        const label = spring({ frame: frame - from - 4, fps, config: { damping: 14, mass: 0.5, stiffness: 170 } });
        return (
          <div
            key={i}
            style={{
              position: "absolute",
              top: 0,
              bottom: 0,
              width: HALF_WIDTH,
              ...(i === 0 ? { left: 0 } : { right: 0 }),
              overflow: "hidden",
              transform: `translateX(${(1 - p) * 100 * dir}%)`,
              filter: p < 1 ? `blur(${(1 - p) * 16}px)` : undefined,
              clipPath: i === 0 ? `polygon(0 0, 100% 0, calc(100% - ${2 * LEAN}px) 100%, 0 100%)` : `polygon(${2 * LEAN}px 0, 100% 0, 100% 100%, 0 100%)`,
            }}
          >
            <Img src={side.media.src} style={{ width: "100%", height: "100%", objectFit: "cover", transform: `scale(${zoom})`, filter }} />
            <AbsoluteFill style={{ background: "linear-gradient(to bottom, rgba(0,0,0,0.5) 0%, rgba(0,0,0,0.4) 20%, rgba(0,0,0,0) 33%, rgba(0,0,0,0) 60%, rgba(0,0,0,0.55) 74%, rgba(0,0,0,0.5) 100%)" }} />
            <div
              style={{
                position: "absolute",
                top: NAMES_TOP,
                height: VS_SIZE,
                ...(i === 0 ? { left: 20, right: HALF_WIDTH - 540 + VS_SIZE / 2 + 5 } : { right: 20, left: HALF_WIDTH - 540 + VS_SIZE / 2 + 5 }),
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                textAlign: "center",
                fontFamily: CINEMA_FONT.headline[language],
                fontWeight: en ? 400 : 900,
                fontSize: size,
                lineHeight: en ? 1.02 : 1.2,
                textTransform: en ? "uppercase" : undefined,
                color: CINEMA.yellow,
                WebkitTextStroke: "4px rgba(0,0,0,0.65)",
                paintOrder: "stroke fill",
                textShadow: "0 4px 10px rgba(0,0,0,0.6)",
                opacity: Math.min(1, label * 1.5),
                transform: `translateY(${(1 - label) * 40}px)`,
              }}
            >
              {side.label}
            </div>
            {side.media.credit ? <Credit text={side.media.credit} /> : null}
          </div>
        );
      })}
      {frame >= at(right.atMs) + 4 ? (
        <>
          <svg width="1080" height="1920" viewBox="0 0 1080 1920" style={{ position: "absolute", opacity: interpolate(frame - at(right.atMs), [4, 8], [0, 1], clamp), filter: "drop-shadow(0 0 14px rgba(0,0,0,0.6))" }}>
            <line x1={540 + LEAN} y1={0} x2={540 - LEAN} y2={1920} stroke="white" strokeWidth={9} />
          </svg>
          {frame >= vsFrame ? (
            <div
              style={{
                position: "absolute",
                top: NAMES_TOP,
                left: 540 - VS_SIZE / 2,
                width: VS_SIZE,
                height: VS_SIZE,
                borderRadius: VS_SIZE,
                background: CINEMA.red,
                border: "7px solid white",
                boxSizing: "border-box",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontFamily: CINEMA_FONT.headline.en,
                fontSize: 76,
                lineHeight: 1,
                color: "white",
                boxShadow: "0 10px 34px rgba(0,0,0,0.55)",
                transform: `scale(${(1.9 - 0.9 * pop) * (1 + 0.035 * Math.sin((frame - vsFrame) / 6))})`,
                opacity: Math.min(1, pop * 2),
              }}
            >
              VS
            </div>
          ) : null}
        </>
      ) : null}
      <AbsoluteFill style={{ background: "white", opacity: flash }} />
    </AbsoluteFill>
  );
}
