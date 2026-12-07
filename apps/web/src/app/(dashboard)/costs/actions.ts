"use server";
import { revalidatePath } from "next/cache";
import { api, problemText, type ActionResult } from "@/lib/api";

/** The kill switch: pause or resume all automation. */
export async function setPaused(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const paused = formData.get("paused") === "true";
  try {
    await api("/automation/pause", { method: "POST", body: JSON.stringify({ paused }) });
  } catch (e) {
    return { message: problemText(e) };
  }
  revalidatePath("/costs");
  revalidatePath("/ideas");
  revalidatePath("/");
  return { ok: true, message: paused ? "All automation is paused." : "Automation is running again." };
}
