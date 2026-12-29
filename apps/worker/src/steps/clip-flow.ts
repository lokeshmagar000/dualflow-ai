/**
 * CLIP FLOW in a real short (CLIP_FLOW=off = before; docs/clip-flow.md): finds the clips and cut-in pictures, asks
 * planClipFlow for the timing, and puts the result between the shots made the way from before.
 * Every search is handed in, so the picture check, the right-place rule and the 30-day no-repeat stay the caller's.
 */
import { planClipFlow, type CutIn, type FlowLine, type FoundMedia, type V2Shot, type V2Text } from "@dualflow/video";
import type { WordTiming } from "@dualflow/voice";

export type Mention = NonNullable<V2Text["mentions"]>[number];
/** What a flow shot adds to a normal shot. `inset` = a framed photo over the clip; `cutIn` = this shot belongs to a spoken word. */
export type FlowLook = Pick<V2Shot, "move" | "transition" | "speed" | "crop"> & { focusPull: false; inset?: FoundMedia; cutIn: boolean };
export type FlowResult = {
  shots: { order: number; startMs: number; endMs: number; flow: FlowLook }[];
  media: FoundMedia[];
  /** The lines the clips carry. */
  orders: Set<number>;
  /** One clip per carried line, so the searches for the other lines know what stands next to them. */
  clipOf: Map<number, FoundMedia>;
  /** Every clip and photo shown (credits, no-repeat). */
  shown: FoundMedia[];
};

/** Most base clips of one short, and most searches for them: each search costs picture checks. */
const MAX_CLIPS = 4;
const MAX_TRIES = 6;
/** A subject that fills more of the picture than this gets no closer view: only fur would be left. */
const BIG_SUBJECT = 60;
/** And one that fills less than this may be shown much closer. */
const SMALL_SUBJECT = 40;
/** A big number needs this much free picture above the subject. */
const ROOM_ABOVE = 34;
/** A shorter clip cannot carry a line. */
const MIN_CLIP_SEC = 4;

export type FlowSearch = {
  lines: FlowLine[];
  words: WordTiming[];
  /** Lines that keep their own picture (your pictures, news photos, a named place). */
  keep: ReadonlySet<number>;
  mentions: Mention[];
  /** A moving clip of the subject that fits this line, or null. */
  clip: (line: FlowLine, k: number) => Promise<FoundMedia | null>;
  /** A clip found for another line may also stand under line 1 (false when frame 1 has stricter rules). */
  anyClipFirst: boolean;
  /** The checked picture of a mention, or null when none is sure. */
  picture: (m: Mention, k: number) => Promise<FoundMedia | null>;
};

/** The lines to search a clip for, best first: the hook, the reveal, then the middle. */
function searchOrder(lines: FlowLine[]): FlowLine[] {
  const payoff = lines.find((l) => l.purpose === "payoff");
  const rest = lines.slice(1).filter((l) => l !== payoff);
  return [lines[0], rest[0], payoff, ...rest.slice(1)].filter((l): l is FlowLine => Boolean(l));
}

export async function findClipFlow(s: FlowSearch): Promise<FlowResult | null> {
  const open = s.lines.filter((l) => !s.keep.has(l.order));
  if (!open.length) return null;
  const needSec = open.reduce((sum, l) => sum + l.endMs - l.startMs, 0) / 1000;

  const clips: { found: FoundMedia; order: number }[] = [];
  let tries = 0;
  for (const line of searchOrder(open)) {
    const seconds = clips.reduce((sum, c) => sum + c.found.durationSec! - (c.found.atSec ?? 0), 0);
    if (clips.length >= MAX_CLIPS || tries >= MAX_TRIES || (clips.length >= 3 && seconds >= needSec * 1.2)) break;
    if (tries >= 3 && !clips.length) break; // no moving pictures of this subject: do not spend more checks
    const found = await s.clip(line, tries++);
    if (found?.kind === "video" && (found.durationSec ?? 0) - (found.atSec ?? 0) >= MIN_CLIP_SEC) clips.push({ found, order: line.order });
  }
  if (!clips.length) return null;

  // Only now the cut-ins: without a clip to go back to, they are not needed. The same thing is searched once.
  const pictures = new Map<string, FoundMedia | null>();
  const cutIns: CutIn[] = [];
  const byFile = new Map<string, FoundMedia>(clips.map((c) => [c.found.file, c.found]));
  for (const m of s.mentions.filter((x) => !s.keep.has(x.order))) {
    const key = m.name.toLowerCase();
    if (!pictures.has(key)) pictures.set(key, await s.picture(m, pictures.size));
    const found = pictures.get(key);
    if (!found) {
      console.log(`[flow] no sure picture of "${m.name}": the clip goes on.`);
      continue;
    }
    byFile.set(found.file, found);
    const person = m.kind === "person";
    cutIns.push({ order: m.order, word: m.word, media: asMedia(found), style: person ? "card" : "full", hold: person ? "word" : "line" });
  }

  const all = open.map((l) => l.order);
  const first = s.lines[0]!.order;
  const planned = planClipFlow({
    lines: open,
    words: s.words,
    clips: clips.map(({ found, order }) => ({
      media: asMedia(found),
      orders: all.filter((o) => o !== first || order === first || s.anyClipFirst),
      best: [order],
      canCloser: (found.subjectSize ?? 50) <= BIG_SUBJECT,
      small: (found.subjectSize ?? 50) <= SMALL_SUBJECT,
      ...(found.subjectTop !== undefined ? { room: found.subjectTop >= ROOM_ABOVE } : {}),
    })),
    cutIns,
  });
  if (!planned.length) return null;

  const baseFiles = new Set(clips.map((c) => c.found.file));
  const media = planned.map((p) => ({ ...byFile.get(p.media!.src)!, ...(p.media!.atSec !== undefined ? { atSec: p.media!.atSec } : {}) }));
  const clipOf = new Map<number, FoundMedia>();
  planned.forEach((p) => baseFiles.has(p.media!.src) && !clipOf.has(p.order) && clipOf.set(p.order, byFile.get(p.media!.src)!));
  const files = new Set(planned.flatMap((p) => [p.media!.src, ...(p.inset ? [p.inset.src] : [])]));
  return {
    shots: planned.map(({ order, startMs, endMs, media: shown, move, transition, speed, crop, inset }) => ({
      order,
      startMs,
      endMs,
      flow: { move, transition, speed, crop, focusPull: false, cutIn: Boolean(inset) || !baseFiles.has(shown!.src), ...(inset ? { inset: byFile.get(inset.src)! } : {}) },
    })),
    media,
    orders: new Set(planned.map((p) => p.order)),
    clipOf,
    shown: [...files].map((f) => byFile.get(f)!),
  };
}

/** The planner knows a clip by its file name; the real address is made later, with every other picture. */
const asMedia = (m: FoundMedia) => ({
  src: m.file,
  kind: m.kind,
  durationSec: m.durationSec ?? 0,
  ...(m.atSec ? { atSec: m.atSec } : {}),
});

/** Put the flow shots in place of the shots of their lines. No moment is left without a picture. */
export function joinFlow<S extends { order: number; startMs: number; endMs: number }>(
  shots: S[],
  media: (FoundMedia | null)[],
  flow: FlowResult,
  make: (shot: FlowResult["shots"][number]) => S,
): { shots: (S & { flow?: FlowLook })[]; media: (FoundMedia | null)[] } {
  const all = [
    ...shots.flatMap((shot, i) => (flow.orders.has(shot.order) ? [] : [{ shot: { ...shot } as S & { flow?: FlowLook }, media: media[i] ?? null }])),
    ...flow.shots.map((f, i) => ({ shot: { ...make(f), flow: f.flow } as S & { flow?: FlowLook }, media: flow.media[i]! as FoundMedia | null })),
  ].sort((a, b) => a.shot.startMs - b.shot.startMs);
  const start = Math.min(...shots.map((s) => s.startMs));
  const end = Math.max(...shots.map((s) => s.endMs));
  all.forEach((x, i) => {
    if (i === 0) x.shot.startMs = start;
    x.shot.endMs = all[i + 1]?.shot.startMs ?? end;
  });
  return { shots: all.map((x) => x.shot), media: all.map((x) => x.media) };
}
