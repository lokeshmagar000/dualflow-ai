"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { ApiProblem, api, problemText, type ActionResult } from "@/lib/api";

/** Run the pipeline again for a failed story. */
export async function retryStory(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const storyId = String(formData.get("storyId"));
  let github: { started: boolean; message: string } | undefined;
  try {
    ({ github } = await api<{ github?: { started: boolean; message: string } }>(`/stories/${storyId}/retry`, { method: "POST", body: "{}" }));
  } catch (e) {
    return { message: problemText(e) };
  }
  revalidatePath(`/content/${storyId}`);
  revalidatePath("/content");
  if (github && !github.started) return { ok: false, message: github.message };
  return { ok: true, message: "Started again. It takes about 15 minutes." };
}

/** FIX A HELD VIDEO: another picture for these lines, same words and same voice. No show and search = your own photo was added for it. */
export async function fixPictures(storyId: string, lines: { order: number; show?: string; search?: string[] }[]): Promise<ActionResult> {
  let github: { started: boolean; message: string };
  try {
    ({ github } = await api<{ github: { started: boolean; message: string } }>(`/stories/${encodeURIComponent(storyId)}/fix-pictures`, { method: "POST", body: JSON.stringify({ lines }) }));
  } catch (e) {
    return { ok: false, message: problemText(e) };
  }
  revalidatePath("/", "layout"); // Scripts, All videos and the numbers in the menu
  if (!github.started) return { ok: false, message: github.message };
  return { ok: true, message: "Started. The new video is ready in about 15 minutes." };
}

/** What the Delete button shows after trying. */
export type DeleteState = { error?: string };

/**
 * The "Delete" button: removes a story with both languages and its files.
 * (The button asks "Are you sure?" first, see components/DeleteStoryButton.tsx.)
 * Problems come back as a short message under the button, never as a crashed page.
 */
export async function deleteStory(_prev: DeleteState, formData: FormData): Promise<DeleteState> {
  const storyId = String(formData.get("storyId"));
  const goTo = String(formData.get("goTo") || "");
  try {
    await api(`/stories/${storyId}`, { method: "DELETE", body: "{}" });
  } catch (e) {
    // 404 "Story not found" = it is already gone (for example you pressed twice). That is fine.
    const alreadyGone = e instanceof ApiProblem && e.status === 404 && e.kind !== "old";
    if (!alreadyGone) return { error: problemText(e) };
  }
  revalidatePath("/", "layout"); // every list, and the number in the menu
  // From the story's own page we go back to the list, because the page is gone now.
  if (goTo.startsWith("/")) redirect(goTo);
  return {};
}
