/**
 * NEWS GRAPHICS for Nepal News & Politics videos (Style V2).
 *
 * Stock sites have no pictures of politicians, meetings or headlines, so these are drawn by code:
 *   headline  a real headline as a newspaper clipping (paper name + date)
 *   quote     words a person really said (only when the research has the quote)
 *   timeline  2-4 dates on a line that draws itself
 *   trip      city -> city with the two flags and a dashed flight path
 *   flags     the countries involved, gently waving
 *   photo     a free Wikimedia Commons photo of a public person, with the photo credit
 *   compare   (full videos) a record next to 1-2 others as bars that grow, the main record first
 *
 * Each card slides in, stays while its line is spoken, then fades out.
 */
import { AbsoluteFill, Easing, Img, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { nepaliDigits } from "@dualflow/shared";
import type { V2NewsCard } from "../v2types";
import { LOGO } from "./Logo";
import { WORD_POP_FONT } from "./WordPop";

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const SERIF = '"Noto Serif", "DejaVu Serif", Georgia, serif';
const PANEL = "rgba(13,22,44,0.92)";

type Lang = "ne" | "en";

/** Slide up + fade in, fade out at the end. `frames` = how long the card shows. */
function useEnter(frames: number) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const enter = spring({ frame, fps, config: { damping: 15, mass: 0.7 } });
  const leave = interpolate(frame, [frames - 8, frames], [1, 0], clamp);
  return { frame, fps, enter, opacity: Math.min(1, enter * 1.4) * leave };
}

export function NewsCardView({ card, language, frames }: { card: V2NewsCard; language: Lang; frames: number }) {
  const { enter, opacity } = useEnter(frames);
  // Full video (wide 16:9): the card sits higher and a bit smaller, above the captions.
  const { width, height } = useVideoConfig();
  const wide = width > height;
  const body = (() => {
    switch (card.kind) {
      case "headline":
        return <Headline card={card} />;
      case "quote":
        return <Quote card={card} language={language} />;
      case "timeline":
        return <Timeline card={card} language={language} />;
      case "trip":
        return <Trip card={card} language={language} />;
      case "flags":
        return <Flags card={card} language={language} />;
      case "photo":
        return <Photo card={card} language={language} />;
      case "compare":
        return <Compare card={card} language={language} />;
    }
  })();
  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      <div
        style={{
          position: "absolute",
          top: wide ? 190 : 420,
          left: 70,
          right: 70,
          display: "flex",
          justifyContent: "center",
          opacity,
          transformOrigin: "50% 0",
          transform: `translateY(${(1 - enter) * 120}px) scale(${(wide ? 0.74 : 1) * (0.92 + 0.08 * enter)})`,
        }}
      >
        {body}
      </div>
    </AbsoluteFill>
  );
}

/** A real headline as a newspaper clipping: paper name, red rule, big serif headline, date. */
function Headline({ card }: { card: V2NewsCard }) {
  const frame = useCurrentFrame();
  return (
    <div
      style={{
        width: 900,
        background: "#FAF6EC",
        color: "#151515",
        padding: "34px 40px 30px",
        borderRadius: 6,
        boxShadow: "0 24px 60px rgba(0,0,0,0.55)",
        transform: `rotate(${-1.6 + Math.sin(frame / 40) * 0.3}deg)`,
        fontFamily: SERIF,
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", fontSize: 30, fontWeight: 700, letterSpacing: 1.5, textTransform: "uppercase" }}>
        <span>{card.by || "News"}</span>
        <span style={{ fontWeight: 400, fontSize: 26, color: "#555", letterSpacing: 0.5, textTransform: "none" }}>{card.date}</span>
      </div>
      <div style={{ height: 5, background: LOGO.crimson, margin: "14px 0 20px" }} />
      <div style={{ fontSize: card.title.length > 70 ? 50 : 58, lineHeight: 1.15, fontWeight: 800 }}>{card.title}</div>
    </div>
  );
}

/** A quote: big marigold quote mark, the words, and who said them. */
function Quote({ card, language }: { card: V2NewsCard; language: Lang }) {
  return (
    <div style={{ width: 900, background: PANEL, borderLeft: `12px solid ${LOGO.marigold}`, borderRadius: 18, padding: "30px 40px 34px", boxShadow: "0 24px 60px rgba(0,0,0,0.5)" }}>
      <div style={{ fontFamily: SERIF, fontSize: 150, lineHeight: 0.8, color: LOGO.marigold, height: 80 }}>“</div>
      <div style={{ fontFamily: WORD_POP_FONT[language], fontWeight: 700, fontSize: 54, lineHeight: 1.3, color: "white" }}>{card.title}</div>
      <div style={{ marginTop: 20, fontFamily: WORD_POP_FONT[language], fontWeight: 700, fontSize: 34, color: LOGO.marigold }}>— {card.by}</div>
      {card.date ? <div style={{ marginTop: 4, fontFamily: WORD_POP_FONT[language], fontSize: 26, color: "rgba(255,255,255,0.7)" }}>{card.date}</div> : null}
    </div>
  );
}

/** A timeline that draws itself from left to right; each date pops in when the line reaches it. */
function Timeline({ card, language }: { card: V2NewsCard; language: Lang }) {
  const frame = useCurrentFrame();
  const n = card.points.length;
  const draw = interpolate(frame, [6, 6 + 14 * n], [0, 1], { ...clamp, easing: Easing.out(Easing.cubic) });
  const width = 820;
  const inset = 110; // first and last dates sit inside the card, so their labels are never cut
  return (
    <div style={{ width: 920, background: PANEL, borderRadius: 18, padding: "28px 50px 36px", boxShadow: "0 24px 60px rgba(0,0,0,0.5)" }}>
      {card.title ? <div style={{ fontFamily: WORD_POP_FONT[language], fontWeight: 800, fontSize: 40, color: LOGO.marigold, marginBottom: 26, textTransform: language === "en" ? "uppercase" : undefined }}>{card.title}</div> : null}
      <div style={{ position: "relative", height: 190, width }}>
        <div style={{ position: "absolute", top: 60, left: inset, height: 8, borderRadius: 4, width: (width - 2 * inset) * draw, background: LOGO.marigold }} />
        {card.points.map((p, i) => {
          const x = n === 1 ? width / 2 : inset + ((width - 2 * inset) * i) / (n - 1);
          const at = i / Math.max(1, n - 1);
          const pop = interpolate(draw, [at - 0.1, at], [0, 1], clamp); // ends AT the point: `draw` stops at 1, so a later end left the last date half see-through
          // Poppins draws ०-९ as 0-9, so Nepali digits need the Nepali font.
          return (
            <div key={i} style={{ position: "absolute", left: x, top: 0, transform: `translateX(-50%) scale(${0.6 + 0.4 * pop})`, opacity: pop, textAlign: "center", width: 220 }}>
              <div style={{ fontFamily: WORD_POP_FONT[/[०-९]/.test(p.when) ? "ne" : "en"], fontWeight: 800, fontSize: 40, color: "white", height: 46, ...(/[०-९]/.test(p.when) ? { lineHeight: "42px" } : {}) }}>{p.when}</div>
              <div style={{ margin: "4px auto 0", width: 30, height: 30, borderRadius: 15, background: LOGO.crimson, border: "5px solid white" }} />
              <div style={{ marginTop: 14, fontFamily: WORD_POP_FONT[language], fontWeight: 700, fontSize: 32, lineHeight: 1.2, color: "rgba(255,255,255,0.92)" }}>{p.label}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** A flag that waves a little (a soft skew and a moving shine). */
function Flag({ src, size, phase = 0 }: { src: string; size: number; phase?: number }) {
  const frame = useCurrentFrame();
  const wave = Math.sin(frame / 9 + phase);
  return (
    <div style={{ position: "relative", width: size, height: size * 0.75, display: "flex", alignItems: "center", justifyContent: "center", transform: `skewY(${wave * 2}deg) rotate(${wave * 1.2}deg)` }}>
      <Img src={src} style={{ maxWidth: "100%", maxHeight: "100%", filter: "drop-shadow(0 10px 20px rgba(0,0,0,0.5))" }} />
    </div>
  );
}

/** City -> city: two flags, a dashed flight path that draws itself, and a little plane dot. */
function Trip({ card, language }: { card: V2NewsCard; language: Lang }) {
  const frame = useCurrentFrame();
  const p = interpolate(frame, [8, 38], [0, 1], { ...clamp, easing: Easing.inOut(Easing.cubic) });
  const w = 760;
  // Quadratic curve from (0, 150) to (w, 150) through (w/2, 0).
  const point = (t: number) => ({ x: w * t, y: 150 - 4 * 120 * t * (1 - t) });
  const dot = point(p);
  const path = Array.from({ length: 41 }, (_, i) => point((i / 40) * p))
    .map((pt, i) => `${i ? "L" : "M"}${pt.x.toFixed(1)},${pt.y.toFixed(1)}`)
    .join(" ");
  return (
    <div style={{ width: 920, background: PANEL, borderRadius: 18, padding: "28px 40px 34px", boxShadow: "0 24px 60px rgba(0,0,0,0.5)", textAlign: "center" }}>
      <div style={{ fontFamily: WORD_POP_FONT[language], fontWeight: 800, fontSize: 40, color: LOGO.marigold, textTransform: language === "en" ? "uppercase" : undefined }}>{card.title}</div>
      {card.date ? <div style={{ fontFamily: WORD_POP_FONT[language], fontSize: 30, color: "rgba(255,255,255,0.8)", marginTop: 4 }}>{card.date}</div> : null}
      <div style={{ position: "relative", width: w, height: 300, margin: "20px auto 0" }}>
        <svg width={w} height={190} style={{ position: "absolute", top: 0, left: 0, overflow: "visible" }}>
          <path d={path} fill="none" stroke="white" strokeWidth={6} strokeDasharray="18 14" strokeLinecap="round" />
          <circle cx={dot.x} cy={dot.y} r={14} fill={LOGO.marigold} stroke="white" strokeWidth={4} />
        </svg>
        {[
          { x: 0, name: card.from, flag: card.flags[0] },
          { x: w, name: card.to, flag: card.flags[1] },
        ].map((c, i) => (
          <div key={i} style={{ position: "absolute", left: c.x, top: 110, transform: "translateX(-50%)", width: 300, display: "flex", flexDirection: "column", alignItems: "center" }}>
            {c.flag ? <Flag src={c.flag} size={140} phase={i * 2} /> : <div style={{ width: 40, height: 40, borderRadius: 20, background: LOGO.crimson, border: "6px solid white", marginTop: 30 }} />}
            <div style={{ marginTop: 6, fontFamily: WORD_POP_FONT[language], fontWeight: 800, fontSize: 40, color: "white" }}>{c.name}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

/** The countries involved: their flags side by side, waving, with a label. */
function Flags({ card, language }: { card: V2NewsCard; language: Lang }) {
  const size = card.flags.length > 2 ? 230 : 320;
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 20 }}>
      <div style={{ display: "flex", gap: 50, alignItems: "center" }}>
        {card.flags.map((f, i) => <Flag key={i} src={f} size={size} phase={i * 1.7} />)}
      </div>
      {card.title ? (
        <div style={{ background: PANEL, borderRadius: 999, padding: "10px 34px 6px", fontFamily: WORD_POP_FONT[language], fontWeight: 800, fontSize: 44, color: "white", border: `3px solid ${LOGO.marigold}` }}>
          {card.title}
        </div>
      ) : null}
    </div>
  );
}

/** A photo of a public person (Wikimedia Commons), name, role and the photo credit. */
function Photo({ card, language }: { card: V2NewsCard; language: Lang }) {
  const frame = useCurrentFrame();
  if (!card.photo) return null;
  const zoom = 1 + frame * 0.0012;
  return (
    <div style={{ width: 620, background: PANEL, borderRadius: 22, overflow: "hidden", boxShadow: "0 24px 60px rgba(0,0,0,0.55)", border: `5px solid ${LOGO.marigold}` }}>
      <div style={{ width: "100%", height: 560, overflow: "hidden", position: "relative" }}>
        <Img src={card.photo.src} style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: "50% 22%", transform: `scale(${zoom})` }} />
        <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, padding: "6px 12px", background: "rgba(0,0,0,0.55)", color: "rgba(255,255,255,0.9)", fontFamily: WORD_POP_FONT.en, fontSize: 18, lineHeight: 1.25 }}>
          {card.photo.credit}
        </div>
      </div>
      <div style={{ padding: "16px 24px 20px", textAlign: "center" }}>
        <div style={{ fontFamily: WORD_POP_FONT[language], fontWeight: 800, fontSize: 46, color: "white", lineHeight: 1.15 }}>{card.by}</div>
        {card.title ? <div style={{ fontFamily: WORD_POP_FONT[language], fontWeight: 600, fontSize: 32, color: LOGO.marigold, marginTop: 4 }}>{card.title}</div> : null}
      </div>
    </div>
  );
}

/** The number in a bar's value ("32", "8,849 m", "३२"), or 0. */
function barValue(text: string): number {
  const m = text.replace(/[०-९]/g, (d) => String("०१२३४५६७८९".indexOf(d))).match(/\d[\d,]*(?:\.\d+)?/);
  return m ? Number(m[0].replace(/,/g, "")) || 0 : 0;
}

/** The number at the end of a bar, while it grows (`grow` 0 to 1). */
const written = (value: number, grow = 1) => (Number.isInteger(value) ? Math.round(value * grow).toLocaleString("en-US") : (value * grow).toFixed(1));

/**
 * A record comparison (full videos and, with a unit, normal shorts): 2-3 bars that grow from the left one after another and
 * count up to their number. The first bar is the story's record (marigold), the others are white.
 */
function Compare({ card, language }: { card: V2NewsCard; language: Lang }) {
  const frame = useCurrentFrame();
  const bars = card.points.slice(0, 3);
  const top = Math.max(1, ...bars.map((b) => barValue(b.when)));
  const { width, height } = useVideoConfig();
  // FULL VIDEO: a wider panel, so the names stay on one line and can be read on a phone.
  const size = width > height ? { panel: 1240, name: 400, nameFont: 38, value: 50 } : { panel: 960, name: 230, nameFont: 32, value: 42 };
  // The longest bar ends where the longest number still fits inside the panel (2 x 44 padding, 22 gap, 14 before the number).
  const longest = Math.max(...bars.map((b) => written(barValue(b.when)).length));
  const full = card.unit === undefined ? size.panel - 88 - size.name - 22 - 14 - Math.ceil(longest * size.value * 0.62) : 400;
  const text = (n: string) => (language === "ne" ? nepaliDigits(n) : n) + (card.unit ? `${/^[%°]/.test(card.unit) ? "" : " "}${card.unit}` : "");
  return (
    <div style={{ width: size.panel, background: PANEL, borderRadius: 18, padding: "28px 44px 34px", boxShadow: "0 24px 60px rgba(0,0,0,0.5)" }}>
      {card.title ? (
        <div style={{ fontFamily: WORD_POP_FONT[language], fontWeight: 800, fontSize: 40, color: LOGO.marigold, marginBottom: 22, textTransform: language === "en" ? "uppercase" : undefined }}>{card.title}</div>
      ) : null}
      {bars.map((b, i) => {
        const value = barValue(b.when);
        const grow = interpolate(frame, [8 + i * 10, 34 + i * 10], [0, 1], { ...clamp, easing: Easing.out(Easing.cubic) });
        const shown = written(value, grow);
        const main = i === 0;
        return (
          <div key={i} style={{ display: "flex", alignItems: "center", gap: 22, marginTop: i ? 18 : 0 }}>
            <div style={{ width: size.name, flexShrink: 0, textAlign: "right", fontFamily: WORD_POP_FONT[language], fontWeight: main ? 800 : 600, fontSize: size.nameFont, lineHeight: 1.15, color: main ? "white" : "rgba(255,255,255,0.8)" }}>{b.label}</div>
            <div style={{ position: "relative", width: full, height: 58 }}>
              <div
                style={{
                  position: "absolute",
                  left: 0,
                  top: 0,
                  height: "100%",
                  width: Math.max(8, (full * value * grow) / top),
                  borderRadius: 10,
                  background: main ? LOGO.marigold : "rgba(255,255,255,0.75)",
                  boxShadow: main ? `0 0 24px ${LOGO.marigold}66` : undefined,
                }}
              />
              <div
                style={{
                  position: "absolute",
                  top: language === "ne" ? -4 : 0, // Nepali digits sit lower in their line
                  height: "100%",
                  display: "flex",
                  alignItems: "center",
                  left: Math.max(8, (full * value * grow) / top) + 14,
                  fontFamily: WORD_POP_FONT[language],
                  fontWeight: 800,
                  fontSize: size.value,
                  color: "white",
                  whiteSpace: "nowrap",
                }}
              >
                {text(shown)}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
