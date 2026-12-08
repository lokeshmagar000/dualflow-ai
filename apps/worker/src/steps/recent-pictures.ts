/**
 * NO REPEATS (owner, 2026-12-07): a stock clip or photo used in one video is not used again
 * for NO_REPEAT_DAYS days (default 30, 0 = off). Every picture a video uses is already saved as an
 * Asset ("pixabay:123", "unsplash:20000012345"...), so we just read the recent ones.
 * Pictures of THIS story are allowed, so the Nepali and English videos can still share them.
 */
import { prisma } from "@dualflow/db";

export function noRepeatDays(): number {
  // An empty GitHub variable arrives as "": that means "not set" (30), not 0.
  const raw = (process.env.NO_REPEAT_DAYS ?? "").trim();
  const n = Number(raw);
  return raw !== "" && Number.isFinite(n) && n >= 0 ? Math.floor(n) : 30;
}

/** "pixabay:123" -> 123. Your own pictures, news photos and broken keys give null. */
export function pictureIdOf(storageKey: string): number | null {
  const m = /^(pixabay|pexels|unsplash|commons):(\d+)$/.exec(storageKey);
  if (!m) return null;
  const id = Number(m[2]);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

/** Ids of the pictures used in the last NO_REPEAT_DAYS days by OTHER stories of this workspace. */
export async function recentPictureIds(workspaceId: string, storyId: string): Promise<Set<number>> {
  const days = noRepeatDays();
  const ids = new Set<number>();
  if (days === 0) return ids;
  try {
    const rows = await prisma.asset.findMany({
      where: {
        workspaceId,
        createdAt: { gte: new Date(Date.now() - days * 24 * 60 * 60 * 1000) },
        // This story's own pictures are fine (Nepali + English videos share them).
        NOT: [{ tags: { has: `story:${storyId}` } }, { scenes: { some: { variant: { storyId } } } }],
      },
      select: { storageKey: true },
      take: 20_000,
    });
    for (const r of rows) {
      const id = pictureIdOf(r.storageKey);
      if (id !== null) ids.add(id);
    }
    if (ids.size) console.log(`[pictures] Skipping ${ids.size} pictures used in the last ${days} days.`);
  } catch (err) {
    // Never stop a video for this: it only means a picture might repeat.
    console.warn(`[pictures] Could not read recently used pictures (${(err as Error).message}).`);
  }
  return ids;
}

/** Licence name saved with each picture (for credits and the Library). */
export function licenceOf(provider: string): string {
  switch (provider) {
    case "pixabay":
      return "Pixabay Content License";
    case "pexels":
      return "Pexels license";
    case "unsplash":
      return "Unsplash License";
    case "commons":
      return "Wikimedia Commons (free licence, see page)";
    default:
      return provider;
  }
}

/**
 * Add the photo credits to the description: ONE short "📷" line, replaced (not added twice) when the
 * video is made again. Pexels / Pixabay need no credit, so only Unsplash + Wikimedia are listed,
 * grouped by site to keep captions short:
 *   📷 Photos: Unsplash: Ram K, Sita M · Wikimedia Commons: Hari B (CC BY 4.0)
 */
export function withPhotoCredits(description: string | null | undefined, credits: string[], language: string): string {
  const base = (description ?? "")
    .split("\n")
    .filter((line) => !line.startsWith("📷 "))
    .join("\n")
    .trimEnd();
  const unsplash: string[] = [];
  const commons: string[] = [];
  for (const c of new Set(credits.map((c) => c.trim()).filter(Boolean))) {
    const u = /^Photo by (.+) on Unsplash$/.exec(c);
    // Commons photos AND Commons video clips (their credit starts with "Video:").
    const w = /^(?:Photo|Video): (.+), ([^,]+), Wikimedia Commons$/.exec(c);
    if (u) unsplash.push(u[1]!);
    else if (w) commons.push(`${w[1]} (${w[2]})`);
  }
  const groups = [
    unsplash.length ? `Unsplash: ${[...new Set(unsplash)].join(", ")}` : "",
    commons.length ? `Wikimedia Commons: ${[...new Set(commons)].join(", ")}` : "",
  ].filter(Boolean);
  if (!groups.length) return base;
  const label = language === "ne" ? "📷 फोटो:" : "📷 Photos:";
  return `${base}\n\n${label} ${groups.join(" · ")}`.trim();
}
