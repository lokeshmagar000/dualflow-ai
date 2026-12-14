/**
 * FULL VIDEO V2 (owner, 2026-12-14): "a video about a person must SHOW that person, and a short
 * cut from the full video must start with a hook, not a plain chapter cut".
 *
 * Two switches (GitHub Actions variables), both ON by default:
 *   PERSON_RULES=off  -> person videos work as before (no photo check, research may run without web search)
 *   HOOK_SHORTS=off   -> shorts from a full video are whole chapters again (the old way)
 * And two settings:
 *   PERSON_NO_PHOTO=stop (default) | go   what to do when no free photo of the person exists
 *   PERSON_SHARE_ALIKE=on                 also use CC BY-SA photos of the person (default off)
 */
type Env = Record<string, string | undefined>;
const envOf = (): Env => (globalThis as { process?: { env: Env } }).process?.env ?? {};
const off = (v: string | undefined) => /^(off|no|false|0)$/i.test((v ?? "").trim());

export function personRulesOn(env: Env = envOf()): boolean {
  return !off(env.PERSON_RULES);
}

export function hookShortsOn(env: Env = envOf()): boolean {
  return !off(env.HOOK_SHORTS);
}

/** CC BY-SA photos of the person: off until the owner says yes (share-alike licence risk). */
export function personShareAlikeOn(env: Env = envOf()): boolean {
  return /^(on|yes|true|1)$/i.test((env.PERSON_SHARE_ALIKE ?? "").trim());
}

/** Real photos of the person a full video needs to be made the normal way. */
export const PERSON_MIN_PHOTOS = 2;

/**
 * The photo gate: go (enough photos), warn (only one: made, with a warning on the Ready page),
 * stop (none: the video is not made, unless PERSON_NO_PHOTO=go). "My pictures" count too.
 */
export type PersonGate = "go" | "warn" | "stop";
export function personGate(freePhotos: number, myPictures: number, env: Env = envOf()): PersonGate {
  const total = Math.max(0, freePhotos) + Math.max(0, myPictures);
  if (total >= PERSON_MIN_PHOTOS) return "go";
  if (total === 1) return "warn";
  return /^go$/i.test((env.PERSON_NO_PHOTO ?? "").trim()) ? "warn" : "stop";
}

/** What the research step saves about the person (shown on the Ready page). */
export type PersonCheck = { person: string; photos: number; mine: number; gate: PersonGate };

/** The line the dashboard shows for a person check, or "" when there is nothing to say. */
export function personCheckNote(check: PersonCheck | null | undefined): string {
  if (!check?.person) return "";
  if (check.gate === "go") return `${check.person}: ${check.photos + check.mine} real photos found.`;
  if (check.gate === "warn") return `Only ${check.photos + check.mine} real photo of ${check.person}. Add "My pictures" and press Remake for a better video.`;
  return `No free photo of ${check.person} was found, so this video was not made. Add "My pictures" to the idea, or pick another person.`;
}

/**
 * Stock sites never have a specific person, so their name must not be a stock search
 * ("Kami Rita Sherpa smiling in mountaineering gear" looked at 32 clips and found none).
 * Removes the person's name from a stock query; the rest of the words stay. A clan or group name
 * at the end ("Sherpa" in "Kami Rita Sherpa") stays when it stands alone, because "sherpa guide"
 * is a fine stock search.
 */
export function withoutPerson(query: string, person: string): string {
  const parts = person.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return query;
  const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  // The full name first, then the name without its last word ("Kami Rita").
  const phrases = [parts, parts.length >= 3 ? parts.slice(0, -1) : parts.slice(0, 1)].map((p) => p.map(escape).join("\\s+"));
  let out = query;
  for (const p of phrases) out = out.replace(new RegExp(`(^|\\s)${p}(?=\\s|$)`, "giu"), " ");
  return out.replace(/\s+/g, " ").trim();
}
