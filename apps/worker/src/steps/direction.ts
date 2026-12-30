/**
 * VIDEO IDEA OF A LOCKED SCRIPT (docs/video-ideas.md). The script project may say how fast the pictures change, what the camera
 * does on a line, how a picture comes in, and what the thumbnail shows. What it leaves out is chosen as before.
 * Stories written by DualFlow's own AI have no video idea: nothing changes for them.
 */
import type { CameraMove, TransitionKind } from "@dualflow/video";

export type Direction = { idea?: string; testing?: string; pace?: string; thumbnail?: { show: string; search: string } };

/** The video idea that the research step saved, or null. */
export function directionOf(research: unknown): Direction | null {
  return (research as { direction?: Direction | null } | null)?.direction ?? null;
}

/** [longest time one picture stays, length of the pieces] in ms, for splitLongShots. The first 8 seconds stay fast (fastStart). */
export function paceTimes(pace: string | undefined): [number, number] | [] {
  if (pace === "calm") return [4600, 3400];
  if (pace === "fast") return [2600, 1800];
  return []; // its own defaults
}

type Camera = { move: CameraMove; transition: TransitionKind; focusPull: boolean };
type Planned = { move?: string; transition?: string } | undefined;

/** Puts the planned camera on the FIRST picture of each line; other views of that line keep the automatic camera. */
export function directCamera(camera: Camera[], shots: { order: number }[], plan: Planned[]): Camera[] {
  return camera.map((c, i) => {
    const order = shots[i]!.order;
    const p = plan[order - 1];
    if (!p || shots[i - 1]?.order === order) return c;
    return {
      ...c,
      ...(p.move ? { move: p.move as CameraMove } : {}),
      // The video starts with a hard cut, always.
      ...(p.transition && i > 0 ? { transition: p.transition as TransitionKind } : {}),
      // "still" means still: no focus pull either.
      ...(p.move === "still" ? { focusPull: false } : {}),
    };
  });
}

/** A photo in the thumbnail's own shape first, then in the other shape. */
export async function inBothShapes<T>(tall: boolean, search: (upright: boolean) => Promise<T | null>): Promise<T | null> {
  return (await search(tall)) ?? (await search(!tall));
}
