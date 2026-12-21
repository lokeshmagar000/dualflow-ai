/**
 * PERSON FIRST (owner, 2026-12-21; PERSON_FIRST=off = not used): before the AI writes anything for a
 * topic about one real person, look for a free real photo of them (Wikipedia main photo, then a
 * Wikimedia Commons search on their exact name). No AI request, no cost.
 */
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { findPersonPhotos } from "@dualflow/video";
import { personFirstOn, personShareAlikeOn } from "@dualflow/shared";

/** True when at least one free real photo of the person exists. A site that does not answer = false. */
export async function hasPersonPhotos(person: string): Promise<boolean> {
  const dir = await mkdtemp(path.join(tmpdir(), "person-first-"));
  try {
    const photos = await findPersonPhotos(person, dir, { max: 1, shareAlike: personShareAlikeOn() });
    console.log(`[person-first] "${person}": ${photos.length ? "a real photo was found" : "no free real photo found"}.`);
    return photos.length > 0;
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }
}

/** The check to give suggestTopic, or undefined when PERSON_FIRST=off. */
export function personFirstCheck(): ((person: string) => Promise<boolean>) | undefined {
  return personFirstOn() ? hasPersonPhotos : undefined;
}
