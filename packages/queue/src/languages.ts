/**
 * VIDEO LANGUAGES: which videos a new story gets (owner, 2026-12-31: Nepali only for now, English is on hold).
 *
 * English is paused, not removed: its channels, voices, settings and old videos stay, and every script keeps its English
 * text. One press on "Ideas & auto mode" (AppSetting "video.languages" = "ne,en") and the next stories have both again.
 * No saved choice = Nepali only. More: docs/video-languages.md
 */
import { prisma } from "@dualflow/db";
import { LANGUAGES, type Language } from "@dualflow/shared";

const KEY = "video.languages";
export const DEFAULT_VIDEO_LANGUAGES: Language[] = ["ne"];

/** "ne, en" -> ["ne", "en"]. Unknown words are left out; null when nothing is left. */
export function readLanguages(text: string | null | undefined): Language[] | null {
  const words = (text ?? "").split(/[\s,]+/);
  const picked = LANGUAGES.filter((l) => words.includes(l));
  return picked.length ? picked : null;
}

export async function videoLanguages(workspaceId: string): Promise<Language[]> {
  const row = await prisma.appSetting.findUnique({ where: { workspaceId_key: { workspaceId, key: KEY } } });
  return readLanguages(row?.value) ?? [...DEFAULT_VIDEO_LANGUAGES];
}

/** Nepali is always made; this switches the English videos on or off. */
export async function setEnglishVideos(workspaceId: string, on: boolean): Promise<Language[]> {
  const languages: Language[] = on ? [...LANGUAGES] : ["ne"];
  const value = languages.join(",");
  await prisma.appSetting.upsert({
    where: { workspaceId_key: { workspaceId, key: KEY } },
    update: { value },
    create: { workspaceId, key: KEY, value },
  });
  return languages;
}

/** For a remake: only the videos of the languages in use. A story that has none of them is made as it is. */
export function inUse<T extends { language: string }>(videos: T[], languages: readonly string[]): T[] {
  const kept = videos.filter((v) => languages.includes(v.language));
  return kept.length ? kept : videos;
}

/** For the texts on the dashboard. */
export const languagesText = (languages: readonly Language[]) => (languages.length > 1 ? "Nepali + English videos" : "Nepali video");
