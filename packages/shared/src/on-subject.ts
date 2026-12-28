/**
 * ON SUBJECT (step C of the views note, owner's OK 2026-12-22). Two problems in normal V3 shorts:
 *   1. A line with no good picture of the subject got ANY picture that fitted its words (a stupa in the fern video).
 *      Now another view of the subject is searched first, and the picture before may stay a little longer.
 *   2. Every script had the same shape. Now the topic picks one of 4 shapes (the same one for Nepali and English).
 * Plain code, no AI call. ON_SUBJECT=off = pictures and prompts as before; SCRIPT_SHAPES=off = always the "why" shape.
 */
import { hashOf, namesSubject, retentionRulesOn, subjectWords } from "./content-rules";

type Env = Record<string, string | undefined>;
const envOf = (): Env => (globalThis as { process?: { env: Env } }).process?.env ?? {};
const off = (v: string | undefined) => (v ?? "").trim().toLowerCase() === "off";

/** ON_SUBJECT setting: on by default. Needs RETENTION_RULES (normal V3 shorts). */
export function onSubjectOn(env: Env = envOf()): boolean {
  return retentionRulesOn(env) && !off(env.ON_SUBJECT);
}

/** CLIP FLOW (2026-12-28): a moving clip is the base of a short, a picture cuts in on its word. Needs ON_SUBJECT. CLIP_FLOW=off = before. */
export function clipFlowOn(env: Env = envOf()): boolean {
  return onSubjectOn(env) && !off(env.CLIP_FLOW);
}

/* ------------------------------------------------------------- pictures */

/** Longest time one picture may stay when the next line has no picture of the subject. */
export const MAX_HOLD_MS = 5000;

/** "Nepal and Chile", "Everest vs K2": both sides are the subject, so one side alone is a right picture too. */
export function isComparisonSubject(subject: string): boolean {
  return /\b(and|vs\.?|versus|or)\b|[&,/]/i.test(subject);
}

/** Searches that show the subject itself, best first: the hero shot, then its other views, then only its name. */
export function subjectViews(subject: string, heroQuery: string | undefined, broll: { query: string }[], nepal: boolean): string[] {
  const words = subjectWords(subject);
  const name = subject.replace(/^(the|a|an)\s+/i, "").trim();
  const own = [heroQuery ?? "", ...broll.map((b) => b.query)].map((q) => q.trim()).filter((q) => q && namesSubject(q, words));
  return [...new Set([...own, nepal && !/nepal/i.test(name) ? `${name} nepal` : name, name].filter(Boolean))];
}

/** Would the picture before shot `at` stay on screen too long if this shot stays empty? (No picture yet = yes.) */
export function heldTooLong(shots: { startMs: number; endMs: number }[], media: unknown[], at: number, maxMs = MAX_HOLD_MS): boolean {
  let last = at - 1;
  while (last >= 0 && !media[last]) last--;
  return last < 0 || shots[at]!.endMs - shots[last]!.startMs > maxMs;
}

/* ------------------------------------------------------------- script shapes */

export type ScriptShape = {
  id: "why" | "contrast" | "turn" | "moment";
  /** The order of the story in a few words. */
  flow: string;
  /** What scene 2, the middle and the payoff do (the hook and the last question are the same in every shape). */
  second: string;
  middle: string;
  payoff: string;
};

/** No example facts here on purpose: the AI copies them. */
export const SCRIPT_SHAPES: readonly ScriptShape[] = [
  {
    id: "why",
    flow: "Hook > Why > Payoff > Question",
    second: "the reason, at once: WHY or HOW the hook is true",
    middle: "the next step of that reason, one idea per scene",
    payoff: "the wow that answers the why",
  },
  {
    id: "contrast",
    flow: "Hook > What people expect > What is really there > Payoff > Question",
    second: "what people would expect, in one short line, and that it is wrong here",
    middle: "what is really there, as something the viewer can see",
    payoff: "the fact that makes the difference feel biggest",
  },
  {
    id: "turn",
    flow: "Hook > The danger or problem > What changed it > Payoff > Question",
    second: "the danger or problem behind the hook, as something that happens",
    middle: "what or who changed it, or how the subject deals with it",
    payoff: "how it stands today",
  },
  {
    id: "moment",
    flow: "Hook > One moment > What happens next > Payoff > Question",
    second: "puts the viewer in ONE moment with the subject: where we are and what it is doing right now",
    middle: "what happens next in that same moment, step by step",
    payoff: "what this moment shows about the subject (the fact behind the hook)",
  },
];

/** The shape of one video: picked from the topic title, so the plan and both scripts get the same one. */
export function pickScriptShape(title: string, env: Env = envOf()): ScriptShape {
  if (off(env.SCRIPT_SHAPES)) return SCRIPT_SHAPES[0]!;
  return SCRIPT_SHAPES[hashOf(`shape:${title}`) % SCRIPT_SHAPES.length]!;
}
