/**
 * "Choose platforms" for the Upload buttons on Ready to upload.
 * No choice (undefined) = every connected channel, exactly like before this option existed.
 */
export const UPLOAD_PLATFORMS = ["YOUTUBE", "FACEBOOK", "INSTAGRAM", "TIKTOK"] as const;
export type UploadPlatform = (typeof UPLOAD_PLATFORMS)[number];

/** Keep only the channels on the platforms the owner ticked. */
export function pickChannels<C extends { platform: string }>(channels: C[], platforms?: readonly string[]): C[] {
  if (!platforms) return channels; // old behaviour: all channels
  const wanted = new Set(platforms);
  return channels.filter((c) => wanted.has(c.platform));
}
