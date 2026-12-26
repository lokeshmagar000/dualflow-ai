/** The movement of the counting number (CountNumber.tsx). */
import { Easing, interpolate } from "remotion";

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
/** Frames until the first digit stands still; each next digit lands STEP frames later. */
const LAND = 20;
const STEP = 2;

/** When the whole number stands still (frames). Lines and labels wait for this. */
export function landsAt(big: string): number {
  const digits = (big.match(/[0-9०-९]/g) ?? []).length;
  return digits ? LAND + (digits - 1) * STEP : 6;
}

/** Where the strip of digits stands: fast at first, a long soft stop, and a tiny bounce. */
export function rollAt(frame: number, order: number, digit: number): number {
  const end = LAND + order * STEP;
  const p = interpolate(frame, [0, end], [0, 1], { ...clamp, easing: Easing.bezier(0.16, 0.72, 0.24, 1) });
  const bounce = frame > end ? 0.09 * Math.exp(-(frame - end) / 2.6) * Math.sin((frame - end) / 1.7) : 0;
  return p * (digit + 10 * order) + bounce;
}
