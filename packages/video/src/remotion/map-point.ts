/** Where a place is on the map of MapZoom.tsx: "world pixels" at map zoom 10 (Web Mercator), counted from ORIGIN. */
export const ORIGIN = { x: 188672, y: 107264 };
const WORLD = 1024 * 256;

export function mapPoint(lat: number, lon: number) {
  const r = (lat * Math.PI) / 180;
  return { x: ((lon + 180) / 360) * WORLD - ORIGIN.x, y: ((1 - Math.asinh(Math.tan(r)) / Math.PI) / 2) * WORLD - ORIGIN.y };
}
