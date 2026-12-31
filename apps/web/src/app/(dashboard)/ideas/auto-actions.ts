"use server";
import { revalidatePath } from "next/cache";
import { api, problemText, type ActionResult } from "@/lib/api";

export type AutoState = ActionResult;

/** The Auto mode switch. */
export async function setAutoMode(_prev: AutoState, formData: FormData): Promise<AutoState> {
  const enabled = formData.get("enabled") === "true";
  try {
    await api("/auto", { method: "POST", body: JSON.stringify({ enabled }) });
  } catch (e) {
    return { message: problemText(e) };
  }
  revalidatePath("/ideas");
  revalidatePath("/");
  return { ok: true, message: enabled ? "Auto mode is ON." : "Auto mode is OFF. No new night videos." };
}

/** English videos too, or Nepali only (English on hold). */
export async function setEnglish(_prev: AutoState, formData: FormData): Promise<AutoState> {
  const on = formData.get("enabled") === "true";
  try {
    await api("/auto/english", { method: "POST", body: JSON.stringify({ on }) });
  } catch (e) {
    return { message: problemText(e) };
  }
  revalidatePath("/ideas");
  revalidatePath("/");
  return { ok: true, message: on ? "New stories get a Nepali and an English video." : "New stories get only a Nepali video." };
}

/** The "Generate now" button: a short video, or a full one (format = "full"). */
export async function generateNow(_prev: AutoState, formData: FormData): Promise<AutoState> {
  const format = formData.get("format") === "full" ? "full" : "short";
  try {
    const r = await api<{ message: string }>("/auto/generate-now", { method: "POST", body: JSON.stringify({ format }) });
    revalidatePath("/ideas"); // a full video may have used a waiting idea
    return { ok: true, message: r.message };
  } catch (e) {
    return { message: problemText(e) };
  }
}
