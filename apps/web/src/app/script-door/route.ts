/**
 * /script-door = where the owner's Claude Code project sends approved scripts (docs/script-door.md).
 *
 *   GET   the topic list (so no topic is written twice) and if the night switch is on
 *   POST  { text, add?, evenIfClash? } checks a block; with add: true it goes to the Waiting list
 *
 * No login here (see src/middleware.ts): it needs "Authorization: Bearer <SCRIPT_DOOR_KEY>".
 * The rules are in apps/api/src/script-door.ts.
 */
import { DOOR_MAX_CHARS, doorClosed, readDoor, useDoor as openDoor, type DoorAnswer, type DoorCall } from "@dualflow/api/script-door";
import { api, problemText } from "@/lib/api";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const call: DoorCall = (path, body) => api(path, body ? { method: "POST", body: JSON.stringify(body) } : undefined);

async function answer(req: Request, work: () => Promise<DoorAnswer>) {
  let a = doorClosed(req.headers.get("authorization"), process.env.SCRIPT_DOOR_KEY);
  if (!a) {
    try {
      a = await work();
    } catch (e) {
      a = { status: 502, body: { error: problemText(e) } };
    }
  }
  return Response.json(a.body, { status: a.status, headers: { "cache-control": "no-store" } });
}

export async function GET(req: Request) {
  return answer(req, () => readDoor(call));
}

export async function POST(req: Request) {
  return answer(req, async () => {
    // 4 bytes is the most one character can take.
    if (Number(req.headers.get("content-length") ?? 0) > DOOR_MAX_CHARS * 4) return { status: 413, body: { error: "The block is too big" } };
    let input: unknown;
    try {
      input = await req.json();
    } catch {
      return { status: 400, body: { error: "This is not JSON" } };
    }
    return openDoor(input, call);
  });
}
