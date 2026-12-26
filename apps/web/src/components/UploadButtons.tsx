"use client";

/**
 * The "Upload to my channels" button of one video on Ready to upload, with "Choose platforms".
 *
 * - Everything ticked (the default) = the same request as before: no platform list is sent,
 *   so the video goes to every connected channel of its language.
 * - Untick a platform to skip it, e.g. send to Facebook only while YouTube still makes videos private.
 * - TikTok ticked = the TikTok upload window first (TikTok's rules); otherwise a plain button.
 */
import { useState } from "react";
import { ActionButton } from "@/components/ActionButton";
import { TikTokUploadButton } from "@/components/TikTokUploadButton";
import { IconUpload } from "@/components/icons";
import { uploadVideo } from "@/app/(dashboard)/ready/actions";

const NAMES: Record<string, string> = { YOUTUBE: "YouTube", FACEBOOK: "Facebook", INSTAGRAM: "Instagram", TIKTOK: "TikTok" };
const ORDER = ["YOUTUBE", "FACEBOOK", "INSTAGRAM", "TIKTOK"];

type Props = {
  variantId: string;
  /** Platforms with a connected channel in this video's language, e.g. ["YOUTUBE", "TIKTOK"]. */
  platforms: string[];
  /** A smaller button (Ready to upload). */
  small?: boolean;
};

export function UploadButtons({ variantId, platforms, small = false }: Props) {
  const available = ORDER.filter((p) => platforms.includes(p));
  const [ticked, setTicked] = useState<string[]>(available);

  const allTicked = available.every((p) => ticked.includes(p));
  // Send a list only when something is unticked, so the default stays exactly the old request.
  const choice = allTicked ? undefined : ORDER.filter((p) => ticked.includes(p)).join(",");
  const label = <><IconUpload className="h-4 w-4" /> Upload to channels</>;

  function toggle(p: string) {
    setTicked((t) => (t.includes(p) ? t.filter((x) => x !== p) : [...t, p]));
  }

  return (
    <div className={small ? "flex flex-col gap-2 md:flex-row md:flex-wrap md:items-center md:gap-x-4" : "flex flex-col gap-2"}>
      {available.length > 1 && (
        <fieldset className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
          <legend className="sr-only">Choose platforms</legend>
          <span className="text-xs font-semibold text-fg3">Send to:</span>
          {available.map((p) => (
            <label key={p} className="flex cursor-pointer items-center gap-1">
              <input type="checkbox" checked={ticked.includes(p)} onChange={() => toggle(p)} />
              {NAMES[p] ?? p}
            </label>
          ))}
        </fieldset>
      )}
      {ticked.length === 0 && available.length > 0 ? (
        <span className="text-xs text-bad">Tick at least one platform.</span>
      ) : ticked.includes("TIKTOK") ? (
        // TikTok needs its own upload window first (account, privacy, caption, comments/duet/stitch).
        <TikTokUploadButton variantId={variantId} label={label} platforms={choice} small={small} />
      ) : (
        <ActionButton action={uploadVideo} fields={{ variantId, ...(choice ? { platforms: choice } : {}) }} showOk
          label={label} pendingLabel="Adding…" className={small ? "btn btn-sm max-md:min-h-10" : "btn"} full />
      )}
    </div>
  );
}
