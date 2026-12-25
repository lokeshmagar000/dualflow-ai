/**
 * 3D NUMBER (part 3): real solid gold digits that turn into place, with light moving over them.
 *
 * The digit shapes come from the same fonts as the rest of the video (digits3d.json: Mukta for Nepali,
 * Anton for English). Units and words stay normal text: joined Nepali letters need the browser's own shaping.
 * One small canvas, not the full screen, so it stays fast without a graphics card.
 */
import { useMemo } from "react";
import { ThreeCanvas } from "@remotion/three";
import { useThree } from "@react-three/fiber";
import { Easing, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { ExtrudeGeometry, PMREMGenerator, ShapePath, SRGBColorSpace, type BufferGeometry } from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import type { V2Card } from "../v2types";
import { CINEMA, CINEMA_FONT } from "./common";
import digits from "./digits3d.json";

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
type Glyph = { w: number; d: (string | number)[][] };

/** "8,849 m" -> the number and the words around it. Null = no digit, so there is nothing to show in 3D. */
export function splitNumber(big: string): { number: string; unit: string } | null {
  const m = /[0-9०-९][0-9०-९,.:/-]*%?/.exec(big);
  if (!m) return null;
  const number = m[0].replace(/[,.:/-]+$/, "");
  return { number, unit: `${big.slice(0, m.index)} ${big.slice(m.index + number.length)}`.replace(/\s+/g, " ").trim() };
}

function geometryOf(ch: string, font: Record<string, Glyph>): { geometry: BufferGeometry; w: number } | null {
  const glyph = font[ch];
  if (!glyph) return null;
  const path = new ShapePath();
  for (const [op, ...n] of glyph.d as [string, ...number[]][]) {
    if (op === "m") path.moveTo(n[0]!, n[1]!);
    if (op === "l") path.lineTo(n[0]!, n[1]!);
    if (op === "q") path.quadraticCurveTo(n[0]!, n[1]!, n[2]!, n[3]!);
    if (op === "c") path.bezierCurveTo(n[0]!, n[1]!, n[2]!, n[3]!, n[4]!, n[5]!);
  }
  const geometry = new ExtrudeGeometry(path.toShapes(false), { depth: 0.2, bevelEnabled: true, bevelThickness: 0.035, bevelSize: 0.02, bevelSegments: 5, curveSegments: 14 });
  geometry.translate(-glyph.w / 2, 0, -0.1);
  return { geometry, w: glyph.w };
}

/** Soft studio light for the metal to mirror. */
function Studio() {
  const { gl, scene } = useThree();
  useMemo(() => {
    const maker = new PMREMGenerator(gl);
    scene.environment = maker.fromScene(new RoomEnvironment(), 0.03).texture;
    scene.environmentIntensity = 1;
    maker.dispose();
  }, [gl, scene]);
  return null;
}

export function Number3D({ card, language, frames }: { card: V2Card; language: "ne" | "en"; frames: number }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const parts = splitNumber(card.big);
  const number = parts?.number ?? "";
  const nepali = /[०-९]/.test(number);
  const glyphs = useMemo(() => {
    const font = (nepali ? digits.ne : digits.en) as unknown as Record<string, Glyph>;
    return [...number].map((ch) => geometryOf(ch, font)).filter((g) => g !== null);
  }, [number, nepali]);
  const gap = nepali ? 0.0 : 0.045;
  const total = glyphs.reduce((sum, g) => sum + g.w + gap, -gap);
  const [w, h] = [1080, 520];
  // World units that fit the canvas height; long numbers get smaller.
  const view = 1.5;
  const size = Math.min(1.12, ((view * w) / h) * 0.86 / Math.max(0.1, total));
  const out = interpolate(frame, [frames - 8, frames], [1, 0], { ...clamp, easing: Easing.in(Easing.cubic) });
  const text = interpolate(frame, [12, 20], [0, 1], { ...clamp, easing: Easing.out(Easing.cubic) });
  const cap = nepali ? 0.56 : 0.86; // height of a digit in the font
  const distance = 5;
  let x = -total / 2;
  const en = language === "en";
  return (
    <div style={{ width: w, display: "flex", flexDirection: "column", alignItems: "center", opacity: out, transform: `translateY(${-(1 - out) * 40}px)` }}>
      <div style={{ filter: "drop-shadow(0 0 5px rgba(0,0,0,0.75)) drop-shadow(0 20px 18px rgba(0,0,0,0.6))" }}>
        <ThreeCanvas width={w} height={h} dpr={1} gl={{ antialias: true, alpha: true, outputColorSpace: SRGBColorSpace }} camera={{ position: [0, 0, distance], fov: (2 * Math.atan(view / 2 / distance) * 180) / Math.PI }}>
          <Studio />
          <ambientLight intensity={0.55} />
          <directionalLight position={[interpolate(frame, [0, frames], [-5, 5]), 3, 5]} intensity={3.2} color="#fff4d6" />
          <directionalLight position={[3, -3, 2]} intensity={0.8} color="#ff9d3c" />
          <group scale={size * (0.94 + 0.06 * out)} rotation={[0.1 + 0.05 * Math.sin(frame / 22), 0.34 * Math.cos((Math.PI * frame) / Math.max(1, frames)), 0]}>
            {glyphs.map((g, i) => {
              const inn = spring({ frame: frame - i * 2.5, fps, config: { damping: 13, mass: 0.7, stiffness: 130 } });
              const at = x + g.w / 2;
              x += g.w + gap;
              return (
                <mesh key={i} geometry={g.geometry} position={[at, -cap / 2 + (1 - inn) * -0.5, (1 - inn) * 1.2]} rotation={[0, (1 - inn) * -Math.PI * 0.95, 0]} scale={Math.max(0.001, Math.min(1, inn * 1.4))}>
                  <meshStandardMaterial attach="material-0" color="#ffd23a" metalness={0.85} roughness={0.2} emissive="#9a6200" emissiveIntensity={0.6} />
                  <meshStandardMaterial attach="material-1" color="#c97a10" metalness={0.85} roughness={0.32} />
                </mesh>
              );
            })}
          </group>
        </ThreeCanvas>
      </div>
      {[parts?.unit, card.small].filter(Boolean).map((line, i) => (
        <div
          key={i}
          style={{
            marginTop: i ? 4 : -34,
            fontFamily: CINEMA_FONT.caption[language],
            fontWeight: 800,
            fontSize: i || !parts?.unit ? 62 : 96,
            lineHeight: 1.2,
            textTransform: en && (i || !parts?.unit) ? "uppercase" : undefined,
            color: i || !parts?.unit ? CINEMA.white : CINEMA.yellow,
            WebkitTextStroke: "7px #000",
            paintOrder: "stroke fill",
            textShadow: "0 5px 0 rgba(0,0,0,0.85), 0 0 24px rgba(0,0,0,0.5)",
            opacity: text,
            transform: `translateY(${(1 - text) * 26}px)`,
          }}
        >
          {line}
        </div>
      ))}
    </div>
  );
}
