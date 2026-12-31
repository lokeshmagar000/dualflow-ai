/**
 * FULL VIDEO SWITCH (owner, 2026-12-31: "full videos need an on and off switch, and today they are off").
 *
 * OFF = no full video starts: not by the Thursday timer, not by Generate now, Make now or Make video, and a stopped one
 * is not continued. Full video scripts can still be added; they wait. Remake of a finished video still works.
 * Saved as AppSetting "video.full". Nothing saved = OFF, so it is off from the moment this is live. docs/full-video-v3.md
 */
import { prisma } from "@dualflow/db";

const KEY = "video.full";

export const FULL_OFF = "Full videos are switched off. Turn them on first: Ideas & auto mode, or the Scripts page.";

export async function fullVideosOn(workspaceId: string): Promise<boolean> {
  const row = await prisma.appSetting.findUnique({ where: { workspaceId_key: { workspaceId, key: KEY } } });
  return row?.value === "on";
}

export async function setFullVideos(workspaceId: string, on: boolean): Promise<void> {
  const value = on ? "on" : "off";
  await prisma.appSetting.upsert({
    where: { workspaceId_key: { workspaceId, key: KEY } },
    update: { value },
    create: { workspaceId, key: KEY, value },
  });
}
