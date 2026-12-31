"use server";
import { revalidatePath } from "next/cache";
import { api, problemText, type ActionResult } from "@/lib/api";

/** The "Mark as uploaded" / "Undo" button. */
export async function setUploaded(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const variantId = String(formData.get("variantId"));
  const uploaded = formData.get("uploaded") === "true";
  try {
    await api(`/variants/${variantId}/uploaded`, { method: "POST", body: JSON.stringify({ uploaded }) });
  } catch (e) {
    return { message: problemText(e) };
  }
  revalidatePath("/", "layout"); // this page, Home, and the number in the menu
  return { ok: true };
}

/** The numbers of a posted video ("Save numbers"). */
export async function saveResult(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const { variantId, platform, views, typed } = Object.fromEntries(formData) as Record<string, string>;
  try {
    await api(`/variants/${encodeURIComponent(variantId ?? "")}/result`, { method: "POST", body: JSON.stringify({ platform, views, typed }) });
  } catch (e) {
    return { message: problemText(e) };
  }
  revalidatePath("/ready");
  return { ok: true, message: "Saved" };
}

/** "Upload to my channels": send this video to the channels of its language, now. */
export async function uploadVideo(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const variantId = String(formData.get("variantId"));
  // From the TikTok upload window: the owner's choices as JSON (see TikTokUploadButton).
  const tiktokJson = formData.get("tiktok");
  const payload: { tiktok?: unknown; platforms?: string[] } = {};
  if (typeof tiktokJson === "string" && tiktokJson) {
    try {
      payload.tiktok = JSON.parse(tiktokJson);
    } catch {
      return { message: "The TikTok choices could not be read. Please try again." };
    }
  }
  // "Choose platforms": a comma list like "YOUTUBE,FACEBOOK". Missing = every connected channel (as before).
  const platforms = formData.get("platforms");
  if (typeof platforms === "string" && platforms.trim()) payload.platforms = platforms.split(",").map((p) => p.trim()).filter(Boolean);
  const body = JSON.stringify(payload);
  try {
    const r = await api<{ message: string }>(`/variants/${variantId}/upload-now`, { method: "POST", body });
    revalidatePath("/ready");
    revalidatePath("/calendar");
    return { ok: true, message: r.message };
  } catch (e) {
    return { message: problemText(e) };
  }
}

/** "Upload all": every waiting video, each to the channels of its language. */
export async function uploadAll(_prev: ActionResult): Promise<ActionResult> {
  try {
    const r = await api<{ message: string }>("/ready/upload-all", { method: "POST", body: "{}" });
    revalidatePath("/ready");
    revalidatePath("/calendar");
    return { ok: true, message: r.message };
  } catch (e) {
    return { message: problemText(e) };
  }
}

/** What the TikTok upload window shows: the connected account and what it allows. */
export type TikTokChoices = {
  creator: {
    username?: string;
    nickname?: string;
    avatarUrl?: string;
    privacyOptions: string[];
    commentDisabled: boolean;
    duetDisabled: boolean;
    stitchDisabled: boolean;
    maxDurationSec?: number;
  } | null;
  caption: string;
  durationSec?: number | null;
  error?: string;
};

/** Ask the API (and TikTok) for the upload window's details. */
export async function getTikTokChoices(variantId: string): Promise<{ tiktok?: TikTokChoices | null; message?: string }> {
  try {
    return await api<{ tiktok: TikTokChoices | null }>(`/variants/${encodeURIComponent(variantId)}/tiktok`);
  } catch (e) {
    return { message: problemText(e) };
  }
}
