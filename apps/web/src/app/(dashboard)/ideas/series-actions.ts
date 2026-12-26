"use server";
import { revalidatePath } from "next/cache";
import { api, problemText, type ActionResult } from "@/lib/api";

/** Save the numbered series (on/off switch, ticked series). The robot reads them when it picks a topic. */
export async function saveGrowth(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const body: Record<string, unknown> = {};
  if (formData.has("enabled")) body.enabled = formData.get("enabled") === "true";
  if (formData.has("seriesForm")) body.series = formData.getAll("series").map(String);
  try {
    await api("/growth", { method: "POST", body: JSON.stringify(body) });
  } catch (e) {
    return { message: problemText(e) };
  }
  revalidatePath("/ideas");
  return { ok: true, message: "Saved. The next AI-picked video uses it." };
}
