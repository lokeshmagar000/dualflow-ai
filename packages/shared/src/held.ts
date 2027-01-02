/**
 * FIX A HELD VIDEO (owner, 2027-01-02; docs/fix-held-video.md): the Scripts page says which line got the wrong picture and what
 * was searched for, and the owner changes the picture of that line only. The spoken words are never changed here: they were
 * checked and locked. Everything in this file is plain data, so the API, the worker and the tests share it.
 */
import { HELD_MARK } from "./index";

export type HeldFault = { atMs: number; kind: "overlap" | "wrong_picture" | "wrong_number"; why: string };

const KINDS: Record<string, HeldFault["kind"]> = { "text over text": "overlap", "wrong picture": "wrong_picture", "wrong number": "wrong_number" };
const HEAD = /(text over text|wrong picture|wrong number) at (\d+):(\d\d)/g;

/** Reads the saved reason of a held video (the text of faultText in packages/video/src/video-check.ts). For videos held before the exact times were kept. */
export function readHeldReason(reason: string | null | undefined): HeldFault[] {
  if (!reason?.startsWith(HELD_MARK)) return [];
  const heads = [...reason.matchAll(HEAD)];
  return heads.map((m, i) => ({
    kind: KINDS[m[1]!]!,
    // The text has whole seconds, rounded down: the middle of that second is the best guess.
    atMs: (Number(m[2]) * 60 + Number(m[3])) * 1000 + 500,
    why: reason
      .slice(m.index + m[0].length, heads[i + 1]?.index)
      .trim()
      .replace(/^\(/, "")
      .replace(/[\s;.]+$/, "")
      .replace(/\)$/, "")
      .trim(),
  }));
}

/** One line of a story's picture plan (the parts used here). `fixedAt` = the owner changed this picture. */
export type PlanLine = { visualQuery?: string; altQuery?: string; backupQuery?: string; mustShow?: string; named?: string; newsPhoto?: string; fixedAt?: string };
export type HeroShot = { query?: string; mustShow?: string } | null | undefined;
/** Frame 1 has its own picture idea (the opening), on screen for about this long. */
const OPENING_MS = 2000;

export type FaultLine = HeldFault & { /** 1 = the first line, 0 = not found */ order: number; line: string; wanted: string; searched: string[] };

/** Says which spoken line stood at the moment of each fault, and what its picture had to be. */
export function faultLines(faults: HeldFault[], scenes: { order: number; text: string; startMs: number | null; endMs: number | null }[], plan: PlanLine[], hero?: HeroShot): FaultLine[] {
  const lines = [...scenes].sort((a, b) => a.order - b.order);
  return faults.map((f) => {
    const line = [...lines].reverse().find((s) => (s.startMs ?? 0) <= f.atMs) ?? lines[0];
    const p = plan[(line?.order ?? 0) - 1];
    const opening = line && line === lines[0] && f.atMs < OPENING_MS && hero?.query?.trim() ? hero : null;
    const searched = opening ? [opening.query] : [p?.named, p?.visualQuery, p?.altQuery, p?.backupQuery];
    return {
      ...f,
      order: line?.order ?? 0,
      line: line?.text ?? "",
      wanted: (opening ? opening.mustShow : p?.mustShow)?.trim() ?? "",
      searched: [...new Set(searched.map((q) => q?.trim() ?? "").filter(Boolean))],
    };
  });
}

/** What the owner typed for one line. No `show` = only the owner's own photo changes, the words stay. */
export type PictureFix = { order: number; show?: string; search?: string[] };

/** The plan with the owner's pictures in it. Line 1 also changes the opening, because frame 1 belongs to it. */
export function fixPlan<P extends PlanLine, H extends HeroShot>(plan: P[], hero: H, fixes: PictureFix[], fixedAt: string): { plan: P[]; hero: H } {
  let newHero = hero;
  const out = plan.map((p, i) => {
    const fix = fixes.find((f) => f.order === i + 1);
    if (!fix) return p;
    if (!fix.show || !fix.search?.length) return { ...p, fixedAt };
    const [first, second = "", third = ""] = fix.search;
    if (i === 0 && hero) newHero = { ...hero, query: first, mustShow: fix.show };
    // The exact name and the news photo are asked for before the search words, so the old ones must go.
    return { ...p, mustShow: fix.show, visualQuery: first, altQuery: second, backupQuery: third, named: "", newsPhoto: "", fixedAt };
  });
  return { plan: out, hero: newHero };
}

/** "Try again" copies the approved script once more: the pictures the owner changed stay. */
export function keepFixedPictures<P extends PlanLine>(fresh: P[], old: PlanLine[]): P[] {
  return fresh.map((p, i) => {
    const was = old[i];
    if (!was?.fixedAt) return p;
    const { mustShow, visualQuery, altQuery, backupQuery, named, newsPhoto, fixedAt } = was;
    return { ...p, mustShow, visualQuery, altQuery, backupQuery, named, newsPhoto, fixedAt };
  });
}

/** Where the worker keeps the good pictures of a held video (apps/worker/src/steps/kept-pictures.ts). */
export const keptFolder = (storyId: string, language: string) => `stories/${storyId}/${language}/kept/`;

const isFault = (f: unknown): f is HeldFault => Boolean(f && typeof (f as HeldFault).atMs === "number" && typeof (f as HeldFault).why === "string" && Object.values(KINDS).includes((f as HeldFault).kind));

/** The faults of one video: the saved ones with exact times, or for an older video the ones in its reason. Not held = none. */
export function heldFaults(video: { lastError: string | null; style: unknown }): HeldFault[] {
  if (!video.lastError?.startsWith(HELD_MARK)) return [];
  const saved = (video.style as { held?: unknown } | null)?.held;
  const good = Array.isArray(saved) ? saved.filter(isFault) : [];
  return good.length ? good : readHeldReason(video.lastError);
}
