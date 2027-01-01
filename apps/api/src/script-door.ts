/**
 * THE SCRIPT DOOR (docs/script-door.md): the owner's Claude Code project sends approved scripts
 * straight to the Scripts page, without copy and paste.
 *
 * It has its own key (SCRIPT_DOOR_KEY). With that key you can only:
 *   - read the topic list and if the night switch, Auto mode and the full video switch are on,
 *   - check a block of scripts,
 *   - add a block to the Waiting list.
 * It can not start a video, publish, delete, turn the switch, or read anything else.
 * No key on the server = the door is closed.
 */
import { createHash, timingSafeEqual } from "node:crypto";

export const DOOR_KEY_MIN = 32;
/** A block of 6 scripts is about 60 KB. */
export const DOOR_MAX_CHARS = 500_000;

export type DoorAnswer = { status: number; body: Record<string, unknown> };
/** Calls the API of DualFlow (the dashboard gives its own `api()` here). */
export type DoorCall = <T>(path: string, body?: object) => Promise<T>;

type Checked = { id: string; topic: string; video?: string; errors: string[]; warnings: string[]; clash: boolean };

/** null = the key is right. Otherwise the answer to send back. */
export function doorClosed(authorization: string | null, expected: string | undefined): DoorAnswer | null {
  const key = expected?.trim() ?? "";
  if (key.length < DOOR_KEY_MIN) return { status: 503, body: { error: "The script door is closed: SCRIPT_DOOR_KEY is not set on the dashboard host, or it is shorter than 32 characters." } };
  const given = /^Bearer (\S+)$/.exec(authorization ?? "")?.[1] ?? "";
  // Hashes have the same length, so the comparison tells nothing about the key.
  const hash = (s: string) => createHash("sha256").update(s).digest();
  return timingSafeEqual(hash(given), hash(key)) ? null : { status: 401, body: { error: "Wrong key" } };
}

export async function readDoor(call: DoorCall): Promise<DoorAnswer> {
  const { on, autoOn, fullOn, waiting, copyList } = await call<{ on: boolean; autoOn?: boolean; fullOn?: boolean; waiting: { video?: string }[]; copyList: string }>("/scripts");
  const full = waiting.filter((s) => s.video === "full").length;
  return { status: 200, body: { on, auto: autoOn !== false, waiting: waiting.length - full, full: { on: Boolean(fullOn), waiting: full }, copyList } };
}

/**
 * input = { text, add?, evenIfClash? }. Without add: only a check, nothing is saved.
 * All or nothing: one script with an error = no script is added.
 * A clash (the same id already waits, or the same subject) is only added with evenIfClash: the owner said yes to it.
 */
export async function useDoor(input: unknown, call: DoorCall): Promise<DoorAnswer> {
  const { text, add, evenIfClash } = (input && typeof input === "object" ? input : {}) as { text?: unknown; add?: unknown; evenIfClash?: unknown };
  if (typeof text !== "string" || !text.trim()) return { status: 400, body: { error: "text is missing" } };
  if (text.length > DOOR_MAX_CHARS) return { status: 413, body: { error: "The block is too big" } };

  const checked = await call<{ problem: string; scripts: Checked[] }>("/scripts/check", { text });
  if (checked.problem) return { status: 422, body: { error: checked.problem, added: 0 } };
  const scripts = checked.scripts.map(({ id, topic, video, errors, warnings, clash }) => ({ id, topic, video: video ?? "short", errors, warnings, clash }));
  if (!scripts.length) return { status: 422, body: { error: "There is no script in this block", added: 0 } };
  if (scripts.some((s) => s.errors.length)) return { status: 422, body: { error: "A script has an error. Nothing was added.", added: 0, scripts } };
  if (add !== true) return { status: 200, body: { added: 0, scripts } };
  if (evenIfClash !== true && scripts.some((s) => s.clash)) {
    return { status: 409, body: { error: "A script is already on the list, or its subject was used. Nothing was added.", added: 0, scripts } };
  }
  const { added } = await call<{ added: number }>("/scripts", { text, ids: scripts.map((s) => s.id), via: "script-door" });
  return { status: 201, body: { added, scripts } };
}
