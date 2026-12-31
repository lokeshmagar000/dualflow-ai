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

/** Full videos on or off (Ideas page and Scripts page). */
export async function setFull(_prev: AutoState, formData: FormData): Promise<AutoState> {
  const on = formData.get("enabled") === "true";
  try {
    await api("/auto/full", { method: "POST", body: JSON.stringify({ on }) });
  } catch (e) {
    return { message: problemText(e) };
  }
  revalidatePath("/ideas");
  revalidatePath("/scripts");
  revalidatePath("/");
  return { ok: true, message: on ? "Full videos can be made now." : "No full video starts until you turn this on." };
}

/** The "Generate now" button: a short video, or a full one (format = "full"). */
export async function generateNow(_prev: AutoState, formData: FormData): Promise<AutoState> {
  const format = formData.get("format") === "full" ? "full" : "short";
  try {
    const r = await api<{ message: string }>("/auto/generate-now", { method: "POST", body: JSON.stringify({ format }) });
    revalidatePath("/ideas"); // a full video may have used a waiting idea
    revalidatePath("/scripts"); // or a waiting script
    return { ok: true, message: r.message };
  } catch (e) {
    return { message: problemText(e) };
  }
}
