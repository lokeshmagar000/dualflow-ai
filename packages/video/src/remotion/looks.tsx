/**
 * LOOKS (part 3): the same story in another design, so not every video has the same template.
 *
 *   documentary  the look from before (drawn by VideoV2 itself, not here)
 *   magazine     cream paper labels on the left, navy print, a paper frame that opens and closes
 *   cinema       film bars, thin gold lines, quiet capitals
 *   pop          big tilted yellow stickers, bright bands that sweep in and out
 *
 * What stays the same in every look, so people know the channel: the logo, the brand yellow / navy / red,
 * the fonts and the word-by-word subtitles the owner picked. The hook can be read from the first frame.
 */
import { AbsoluteFill, Easing, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import type { LookName, V2Card, V2Props } from "../v2types";
import { CINEMA, CINEMA_FONT } from "./common";
import { CountNumber } from "./CountNumber";
import { useLayout } from "./VideoV2";

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const out3 = Easing.out(Easing.cubic);
const PAPER = "#F6EEDF";
const INK = "#14213D";
const GOLD = "#E8C15A";
const HOLD = 2.6; // seconds of the big hook, as in VideoV2

type NewLook = Exclude<LookName, "documentary">;

/** How a key word looks in the subtitles. */
export const KEY_WORD: Record<NewLook, React.CSSProperties> = {
  magazine: { background: PAPER, color: INK, padding: "0 18px", borderRadius: 4, WebkitTextStroke: "0", textShadow: "none", boxShadow: "0 8px 22px rgba(0,0,0,0.4)" },
  cinema: { color: GOLD },
  pop: { background: CINEMA.yellow, color: "#111", padding: "0 18px", borderRadius: 12, WebkitTextStroke: "0", textShadow: "none", boxShadow: "7px 7px 0 #111" },
};

/** The opening and the ending of the picture (under all text). The end leads back into the start, so the short loops. */
export function LookFrame({ look }: { look: NewLook }) {
  const frame = useCurrentFrame();
  const { durationInFrames, width, height } = useVideoConfig();
  const open = interpolate(frame, [0, 18], [0, 1], { ...clamp, easing: out3 });
  const close = interpolate(frame, [durationInFrames - 12, durationInFrames - 1], [0, 1], { ...clamp, easing: Easing.in(Easing.cubic) });
  const shut = Math.max(1 - open, close);
  if (look === "magazine") {
    // A paper frame around the picture. It is thick at the start and the end, and thin in between.
    const side = 18 + 60 * shut;
    return <AbsoluteFill style={{ border: `${side}px solid ${PAPER}`, borderBottomWidth: side + 110 * shut, boxSizing: "border-box", boxShadow: "inset 0 0 40px rgba(0,0,0,0.45)" }} />;
  }
  if (look === "cinema") {
    const bar = height * (0.055 + 0.17 * shut);
    const line = { position: "absolute", left: 0, right: 0, height: bar, background: "#050505" } as const;
    return (
      <AbsoluteFill>
        <div style={{ ...line, top: 0, borderBottom: `2px solid ${GOLD}` }} />
        <div style={{ ...line, bottom: 0, borderTop: `2px solid ${GOLD}` }} />
      </AbsoluteFill>
    );
  }
  // Three bright bands. They leave to the right at the start and come in from the left at the end.
  if (frame > 24 && frame < durationInFrames - 14) return null;
  const long = Math.hypot(width, height) * 1.2;
  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      {[CINEMA.red, INK, CINEMA.yellow].map((color, i) => {
        const go = interpolate(frame, [0, 13 + i * 3], [0.62, 1.4], { ...clamp, easing: Easing.inOut(Easing.quad) });
        const back = interpolate(frame, [durationInFrames - 13 + i * 2, durationInFrames - 1], [-1.1, 0.62], { ...clamp, easing: out3 });
        const at = frame < durationInFrames / 2 ? go : back;
        return <div key={color} style={{ position: "absolute", width: width * 0.36, height: long, top: -long * 0.1, left: width * at + i * width * 0.2, background: color, transform: "rotate(16deg)" }} />;
      })}
    </AbsoluteFill>
  );
}

/** The hook text, then the small topic label for the rest of the video. */
export function LookHook({ look, props }: { look: NewLook; props: V2Props }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const layout = useLayout();
  const { language, hook, topic } = props;
  const en = language === "en";
  const leave = interpolate(frame, [fps * HOLD, fps * HOLD + 8], [0, 1], { ...clamp, easing: Easing.in(Easing.cubic) });
  const headline: React.CSSProperties = { fontFamily: CINEMA_FONT.headline[language], fontWeight: en ? 400 : 900, lineHeight: en ? 1.12 : 1.32, textTransform: en ? "uppercase" : undefined };
  const label: React.CSSProperties = { fontFamily: CINEMA_FONT.label[language], fontWeight: en ? 400 : 800, fontSize: layout.chipSize * (en ? 1.05 : 0.88), lineHeight: 1.25, textTransform: en ? "uppercase" : undefined };
  // Long lines get smaller, so they always stay on one line.
  const longest = Math.max(...hook.lines.map((l) => [...l].length), 1);
  const fit = Math.min(1, (en ? 15 : 17) / longest) * layout.hookScale;

  if (leave >= 1) {
    const inn = interpolate(frame, [fps * HOLD + 8, fps * HOLD + 18], [0, 1], { ...clamp, easing: out3 });
    if (look === "magazine") {
      return (
        <div style={{ position: "absolute", top: layout.chipTop, left: 48, ...label, background: PAPER, color: INK, padding: "8px 26px 4px 20px", borderLeft: `14px solid ${CINEMA.red}`, clipPath: `inset(0 ${(1 - inn) * 100}% 0 0)` }}>{topic}</div>
      );
    }
    if (look === "cinema") {
      return (
        <div style={{ position: "absolute", top: layout.chipTop + 10, left: 0, right: 0, display: "flex", justifyContent: "center", alignItems: "center", gap: 22, opacity: inn, ...label, color: CINEMA.white, letterSpacing: en ? 7 : 0, textShadow: "0 3px 14px rgba(0,0,0,0.9)" }}>
          <span style={{ width: 90 * inn, height: 2, background: GOLD }} />
          {topic}
          <span style={{ width: 90 * inn, height: 2, background: GOLD }} />
        </div>
      );
    }
    return (
      <div style={{ position: "absolute", top: layout.chipTop, left: 0, right: 0, display: "flex", justifyContent: "center" }}>
        <div style={{ ...label, background: CINEMA.yellow, color: "#111", padding: "8px 30px 4px", borderRadius: 14, boxShadow: "7px 7px 0 #111", transform: `scale(${inn}) rotate(-2deg)` }}>{topic}</div>
      </div>
    );
  }

  if (look === "magazine") {
    return (
      <div style={{ position: "absolute", top: layout.hookTop, left: 78, right: 40, transform: `translateX(${-leave * 1100}px)` }}>
        {hook.lines.map((line, i) => {
          const key = i === hook.highlight;
          const slide = interpolate(frame, [0, 12 + i * 4], [40, 0], { ...clamp, easing: out3 });
          return (
            <div key={i} style={{ marginTop: i ? -6 : 0 }}>
              <span style={{ ...headline, display: "inline-block", whiteSpace: "nowrap", fontSize: (en ? 128 : 108) * fit * (key ? 1.08 : 0.9), background: key ? CINEMA.red : PAPER, color: key ? "#fff" : INK, padding: en ? "8px 28px 4px" : "4px 28px 0", transform: `translateX(${slide}px)`, boxShadow: "0 14px 34px rgba(0,0,0,0.42)" }}>{line}</span>
            </div>
          );
        })}
      </div>
    );
  }
  if (look === "cinema") {
    const spread = interpolate(frame, [0, fps * HOLD], [0, 1], { ...clamp, easing: out3 });
    const line = { width: `${34 + 34 * spread}%`, height: 3, background: GOLD, margin: "18px auto" };
    return (
      <div style={{ position: "absolute", top: layout.hookTop + 60, left: 50, right: 50, textAlign: "center", opacity: 1 - leave, filter: leave ? `blur(${leave * 10}px)` : undefined }}>
        <div style={line} />
        {hook.lines.map((text, i) => {
          const key = i === hook.highlight;
          return (
            <div key={i} style={{ ...headline, fontFamily: en ? CINEMA_FONT.label.en : CINEMA_FONT.headline.ne, whiteSpace: "nowrap", fontSize: (en ? 138 : 104) * fit * (key ? 1.06 : 0.82), letterSpacing: en ? 6 + 8 * spread : 0, color: key ? GOLD : CINEMA.white, transform: `scale(${1 + 0.05 * spread})`, WebkitTextStroke: "5px rgba(0,0,0,0.6)", paintOrder: "stroke fill", textShadow: "0 4px 18px rgba(0,0,0,0.85), 0 0 60px rgba(0,0,0,0.7)" }}>{text}</div>
          );
        })}
        <div style={line} />
      </div>
    );
  }
  return (
    <div style={{ position: "absolute", top: layout.hookTop - 10, left: 30, right: 30, textAlign: "center", transform: `scale(${1 - leave}) rotate(${-leave * 12}deg)` }}>
      {hook.lines.map((line, i) => {
        const key = i === hook.highlight;
        const slam = spring({ frame: frame + 4 - i * 2, fps, config: { damping: 9, mass: 0.5, stiffness: 190 } });
        return (
          <div key={i} style={{ marginTop: i ? 6 : 0 }}>
            <span
              style={{
                ...headline,
                display: "inline-block",
                whiteSpace: "nowrap",
                fontSize: (en ? 146 : 120) * fit * (key ? 1.08 : 0.9),
                color: key ? "#111" : "#fff",
                background: key ? CINEMA.yellow : undefined,
                padding: key ? (en ? "8px 34px 2px" : "2px 34px 0") : 0,
                borderRadius: 18,
                boxShadow: key ? "12px 12px 0 #111" : undefined,
                WebkitTextStroke: key ? undefined : "16px #111",
                paintOrder: "stroke fill",
                transform: `rotate(${key ? -4 : 2}deg) scale(${1.25 - 0.25 * slam})`,
              }}
            >
              {line}
            </span>
          </div>
        );
      })}
    </div>
  );
}

/** A big number or a short fact. */
export function LookCard({ look, card, language, frames }: { look: NewLook; card: V2Card; language: "ne" | "en"; frames: number }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const layout = useLayout();
  const en = language === "en";
  const inn = spring({ frame, fps, config: { damping: look === "pop" ? 9 : 17, mass: 0.6, stiffness: 150 } });
  const bye = interpolate(frame, [frames - 8, frames], [1, 0], clamp);
  const fit = Math.min(1, 9 / Math.max(1, [...card.big].length));
  const number: React.CSSProperties = { fontFamily: en ? CINEMA_FONT.headline.en : '"Mukta", "Noto Sans Devanagari", sans-serif', fontWeight: en ? 400 : 800, lineHeight: 1.12, whiteSpace: "nowrap" };
  const small: React.CSSProperties = { fontFamily: CINEMA_FONT.label[language], fontWeight: en ? 400 : 800, fontSize: 56, lineHeight: 1.25, textTransform: en ? "uppercase" : undefined };
  if (look === "magazine") {
    const wipe = interpolate(frame, [0, 10], [100, 0], { ...clamp, easing: out3 });
    const rule = interpolate(frame, [8, 20], [0, 1], { ...clamp, easing: out3 });
    return (
      <div style={{ position: "absolute", top: layout.cardTop, left: 48, opacity: bye, clipPath: `inset(-40px ${wipe}% -60px -40px)` }}>
        <div style={{ background: PAPER, color: INK, padding: "22px 48px 20px 40px", boxShadow: "0 20px 44px rgba(0,0,0,0.45)", transform: `scale(${layout.cardScale}) rotate(-1.2deg)`, transformOrigin: "0 0" }}>
          <div style={number}>
            <CountNumber big={card.big} size={230 * fit} digit={{ color: INK }} />
          </div>
          <div style={{ height: 12, width: `${rule * 100}%`, background: CINEMA.red, margin: "2px 0 14px" }} />
          <div style={{ ...small, maxWidth: 760 }}>{card.small}</div>
        </div>
      </div>
    );
  }
  if (look === "cinema") {
    const glow = "0 4px 20px rgba(0,0,0,0.85), 0 0 70px rgba(0,0,0,0.7)";
    return (
      <div style={{ position: "absolute", top: layout.cardTop, left: 40, right: 40, textAlign: "center", opacity: Math.min(inn, bye), transform: `scale(${layout.cardScale * (1 + 0.05 * (frame / Math.max(1, frames)))})` }}>
        <div style={{ ...number, fontFamily: en ? CINEMA_FONT.label.en : number.fontFamily, display: "flex", justifyContent: "center", marginBottom: 14 }}>
          <CountNumber big={card.big} size={290 * fit} digit={{ color: CINEMA.white, WebkitTextStroke: "5px rgba(0,0,0,0.55)", paintOrder: "stroke fill", textShadow: glow }} />
        </div>
        <div style={{ display: "flex", justifyContent: "center", alignItems: "center", gap: 24, ...small, fontSize: 68, color: GOLD, WebkitTextStroke: "6px rgba(0,0,0,0.65)", paintOrder: "stroke fill", letterSpacing: en ? 6 : 0, textShadow: glow }}>
          <span style={{ width: 110 * inn, height: 3, background: GOLD }} />
          {card.small}
          <span style={{ width: 110 * inn, height: 3, background: GOLD }} />
        </div>
      </div>
    );
  }
  const rays = Array.from({ length: 32 }, (_, i) => {
    const r = i % 2 ? 40 : 50;
    const a = (i / 32) * Math.PI * 2;
    return `${50 + r * Math.cos(a)}% ${50 + r * Math.sin(a)}%`;
  }).join(",");
  return (
    <div style={{ position: "absolute", top: layout.cardTop - 90, left: 0, right: 0, display: "flex", justifyContent: "center", opacity: bye }}>
      <div style={{ position: "relative", width: 860, height: 620, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", transform: `scale(${layout.cardScale * inn}) rotate(-3deg)` }}>
        <div style={{ position: "absolute", inset: 0, background: CINEMA.red, clipPath: `polygon(${rays})`, transform: `rotate(${frame * 0.4}deg) scale(1.08)` }} />
        <div style={{ ...number, position: "relative", marginBottom: 14 }}>
          <CountNumber big={card.big} size={215 * fit} digit={{ color: CINEMA.yellow, WebkitTextStroke: "18px #111", paintOrder: "stroke fill" }} />
        </div>
        <div style={{ ...small, position: "relative", background: "#111", color: "#fff", padding: "6px 26px 2px", borderRadius: 12 }}>{card.small}</div>
      </div>
    </div>
  );
}
