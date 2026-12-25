/**
 * MAP ZOOM (part 3): from above South Asia down to one place in Nepal.
 *
 *   ground   made from free elevation data (Terrain Tiles: SRTM, GMTED, ETOPO1), shaded like real mountains
 *   border   Nepal with Limpiyadhura, Kalapani and Lipulekh, like the government map of 2020
 *            (nepalboundariespy, MIT, see docs). Only Nepal's own border is drawn, never a border
 *            between other countries.
 *
 * All positions are "world pixels" at map zoom 10 (Web Mercator), counted from ORIGIN.
 */
import { AbsoluteFill, Easing, Img, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { CINEMA, CINEMA_FONT, useFonts } from "./common";
import nepal from "./map/nepal.json";
import wideJpg from "./map/wide.jpg";
import midJpg from "./map/mid.jpg";
import nepalJpg from "./map/nepal.jpg";

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const ORIGIN = { x: 188672, y: 107264 };
const WORLD = 1024 * 256;
/** The pictures of the ground, from far to near. */
const GROUND = [
  { src: wideJpg, x: 176128, y: 94208, w: 36864, h: 36864 },
  { src: midJpg, x: 186368, y: 102400, w: 11264, h: 14336 },
  { src: nepalJpg, x: 188672, y: 107264, w: 7168, h: 4352 },
];

export function mapPoint(lat: number, lon: number) {
  const r = (lat * Math.PI) / 180;
  return { x: ((lon + 180) / 360) * WORLD - ORIGIN.x, y: ((1 - Math.asinh(Math.tan(r)) / Math.PI) / 2) * WORLD - ORIGIN.y };
}

const CENTER = mapPoint(28.35, 84.13);
/** How much of the map is as wide as the screen: South Asia, Nepal, the place. */
const WIDTHS = { asia: 17500, nepal: 6700, place: 1750 };

export type MapPlace = { name: string; area: string; lat: number; lon: number };

export function MapZoom({ place, language, frames }: { place: MapPlace; language: "ne" | "en"; frames: number }) {
  useFonts();
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const target = mapPoint(place.lat, place.lon);
  // Each step is a share of the scene, so a short scene is only faster, never cut off.
  const at = (share: number) => share * frames;
  const ease = Easing.inOut(Easing.cubic);
  const first = interpolate(frame, [0, at(0.34)], [0, 1], { ...clamp, easing: ease });
  const second = interpolate(frame, [at(0.44), at(0.74)], [0, 1], { ...clamp, easing: ease });
  const drift = interpolate(frame, [at(0.74), frames], [0, 1], clamp);

  // A zoom feels even when the width changes by the same FACTOR each frame.
  const log = (a: number, b: number, t: number) => Math.exp(Math.log(a) + (Math.log(b) - Math.log(a)) * t);
  const span = log(log(WIDTHS.asia, WIDTHS.nepal, first), WIDTHS.place, second) * (1 - 0.08 * drift);
  // The camera moves to the place faster than it zooms, so the place stays in the picture.
  const move = 1 - (1 - second) ** 1.8;
  const cam = { x: CENTER.x + (target.x - CENTER.x) * move, y: CENTER.y + (target.y - CENTER.y) * move };
  const scale = width / span;
  const tilt = 44 * second;

  const border = interpolate(frame, [at(0.2), at(0.42)], [0, 1], { ...clamp, easing: Easing.inOut(Easing.quad) });
  const outside = interpolate(frame, [at(0.24), at(0.42)], [0, 0.56], clamp);
  const country = interpolate(frame, [at(0.26), at(0.34), at(0.46), at(0.53)], [0, 1, 1, 0], clamp);
  const pin = spring({ frame: frame - at(0.7), fps, config: { damping: 11, mass: 0.6, stiffness: 150 } });
  const en = language === "en";

  // The tilted ground is bigger than the screen, so its edges never show.
  const [pw, ph] = [width * 2.4, height * 2.2];
  const lineWidth = (px: number) => px / scale;
  return (
    <AbsoluteFill style={{ background: "#0b1a2c", overflow: "hidden" }}>
      <AbsoluteFill style={{ perspective: 1900, perspectiveOrigin: "50% 42%" }}>
        <div
          style={{
            position: "absolute",
            left: (width - pw) / 2,
            top: (height - ph) / 2 + height * 0.06 * second,
            width: pw,
            height: ph,
            overflow: "hidden",
            transform: `rotateX(${tilt}deg)`,
          }}
        >
          {GROUND.map((g) => (
            <Img
              key={g.x}
              src={g.src}
              style={{
                position: "absolute",
                left: 0,
                top: 0,
                width: g.w * scale,
                height: g.h * scale,
                maxWidth: "none",
                transform: `translate(${(g.x - ORIGIN.x - cam.x) * scale + pw / 2}px, ${(g.y - ORIGIN.y - cam.y) * scale + ph / 2}px)`,
                filter: "saturate(1.15) contrast(1.05)",
                // The nearer pictures have soft edges, so no line shows where they start.
                maskImage: g.w > 20000 ? undefined : "linear-gradient(90deg, transparent, #000 7%, #000 93%, transparent), linear-gradient(transparent, #000 7%, #000 93%, transparent)",
                maskComposite: "intersect",
              }}
            />
          ))}
          <svg width={pw} height={ph} style={{ position: "absolute", inset: 0 }} viewBox={`${cam.x - pw / 2 / scale} ${cam.y - ph / 2 / scale} ${pw / scale} ${ph / scale}`}>
            <path d={`M-20000 -20000H40000V40000H-20000Z${nepal.border}`} fillRule="evenodd" fill="#071324" opacity={outside} />
            <path d={nepal.provinces} fill="none" stroke="#fff" strokeWidth={lineWidth(2)} opacity={0.4 * border} />
            {[
              { w: 26, o: 0.22, c: CINEMA.yellow },
              { w: 13, o: 0.4, c: CINEMA.yellow },
              { w: 6, o: 1, c: "#fff3b8" },
            ].map((l) => (
              <path key={l.w} d={nepal.border} pathLength={1} strokeDasharray="1 1" strokeDashoffset={1 - border} fill="none" stroke={l.c} strokeWidth={lineWidth(l.w)} strokeLinejoin="round" opacity={border > 0 ? l.o * (1 - 0.35 * second) : 0} />
            ))}
            {[0, 1].map((n) => {
              const t = ((frame - at(0.76)) / fps / 1.5 + n * 0.5) % 1;
              return t > 0 && frame > at(0.76) ? <circle key={n} cx={target.x} cy={target.y} r={lineWidth(30 + 190 * t)} fill="none" stroke={CINEMA.yellow} strokeWidth={lineWidth(9)} opacity={(1 - t) * 0.9} /> : null;
            })}
          </svg>
        </div>
      </AbsoluteFill>
      {/* Haze at the horizon + dark edges, so the words are easy to read. */}
      <AbsoluteFill style={{ background: "linear-gradient(#0b1a2c 0%, rgba(26,54,88,0.75) 14%, rgba(60,100,140,0) 42%)", opacity: second }} />
      <AbsoluteFill style={{ background: "radial-gradient(ellipse at 50% 50%, transparent 52%, rgba(3,10,20,0.6) 100%)" }} />

      <div style={{ position: "absolute", top: height * 0.262, left: 0, right: 0, textAlign: "center", opacity: country, transform: `scale(${1.12 - 0.12 * country})`, ...words(en ? 190 : 170, language) }}>{en ? "NEPAL" : "नेपाल"}</div>
      <Pin show={pin} lift={Math.sin(frame / 9) * 5} height={height} place={place} language={language} />
    </AbsoluteFill>
  );
}

const words = (size: number, language: "ne" | "en"): React.CSSProperties => ({
  fontFamily: CINEMA_FONT.headline[language],
  fontWeight: language === "en" ? 400 : 900,
  fontSize: size,
  lineHeight: 1.25,
  letterSpacing: language === "en" ? size * 0.05 : 0,
  color: CINEMA.white,
  textShadow: "0 6px 14px rgba(0,0,0,0.6), 0 14px 50px rgba(0,0,0,0.7)",
});

/** The pin stands on the place (the camera always ends there, a little under the middle) with its name above. */
function Pin({ show, lift, height, place, language }: { show: number; lift: number; height: number; place: MapPlace; language: "ne" | "en" }) {
  const size = place.name.length > 14 ? 96 : 124;
  return (
    <div style={{ position: "absolute", left: 40, right: 40, bottom: height * 0.44 - 0, display: "flex", flexDirection: "column", alignItems: "center", opacity: Math.min(1, show * 1.5) }}>
      <div style={{ ...words(size, language), textAlign: "center", textTransform: language === "en" ? "uppercase" : undefined, transform: `translateY(${(1 - show) * 40}px)` }}>{place.name}</div>
      <div style={{ fontFamily: CINEMA_FONT.label[language], fontWeight: language === "en" ? 400 : 800, fontSize: 50, lineHeight: 1.25, color: "#10203c", background: CINEMA.yellow, padding: "4px 26px 0", borderRadius: 8, marginBottom: 22, letterSpacing: language === "en" ? 2 : 0 }}>{place.area}</div>
      <svg width={120} height={160} viewBox="0 0 120 160" style={{ transform: `translateY(${-(1 - show) * 420 + lift}px)`, filter: "drop-shadow(0 16px 12px rgba(0,0,0,0.55))" }}>
        <path d="M60 156C34 112 8 88 8 56a52 52 0 0 1 104 0c0 32-26 56-52 100Z" fill={CINEMA.red} stroke="#fff" strokeWidth={6} />
        <circle cx={60} cy={56} r={21} fill="#fff" />
      </svg>
    </div>
  );
}
