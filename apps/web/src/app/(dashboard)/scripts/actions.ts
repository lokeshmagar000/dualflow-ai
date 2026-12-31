"use server";
import { revalidatePath } from "next/cache";
import { api, problemText, type ActionResult, type CheckedScript } from "@/lib/api";

export type CheckState = { problem?: string; scripts?: CheckedScript[]; /** The text that was checked: exactly this is added. */ text?: string };

function refresh() {
  revalidatePath("/scripts");
  revalidatePath("/ideas");
  revalidatePath("/");
}

/** Reads and checks a pasted block. Nothing is saved. */
export async function checkScripts(_prev: CheckState, formData: FormData): Promise<CheckState> {
  // A browser sends every line break as \r\n; back to \n, so the page can see that the box still holds this text.
  const text = String(formData.get("text") ?? "").replace(/\r\n/g, "\n");
  if (!text.trim()) return { problem: "Paste the block from Claude Code first." };
  try {
    const { problem, scripts } = await api<{ problem: string; scripts: CheckedScript[] }>("/scripts/check", { method: "POST", body: JSON.stringify({ text }) });
    return { problem: problem || undefined, scripts, text };
  } catch (e) {
    return { problem: problemText(e) };
  }
}

/** Adds the ticked scripts. The API checks everything again. */
export async function addScripts(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const ids = formData.getAll("ids").map(String);
  if (!ids.length) return { message: "Tick at least one script." };
  let added = 0;
  try {
    ({ added } = await api<{ added: number }>("/scripts", { method: "POST", body: JSON.stringify({ text: String(formData.get("text") ?? ""), ids }) }));
  } catch (e) {
    return { message: problemText(e) };
  }
  refresh();
  return { ok: true, message: `${added} script${added === 1 ? "" : "s"} added.` };
}

/** Night videos from the scripts (on) or from the AI (off). */
export async function setStore(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const on = formData.get("on") === "true";
  try {
    await api("/scripts/switch", { method: "POST", body: JSON.stringify({ on }) });
  } catch (e) {
    return { message: problemText(e) };
  }
  refresh();
  return { ok: true };
}

const PATHS = { next: ["POST", "/next"], again: ["POST", "/again"], remove: ["DELETE", ""] } as const;

/** Make next, Try again and Remove. */
export async function changeScript(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const what = String(formData.get("what")) as keyof typeof PATHS;
  const [method, end] = PATHS[what] ?? [];
  if (!method) return { message: "Unknown button." };
  try {
    await api(`/scripts/${encodeURIComponent(String(formData.get("id")))}${end}`, { method, body: "{}" });
  } catch (e) {
    return { message: problemText(e) };
  }
  refresh();
  return { ok: true };
}

/** Makes the video(s) of one script now. */
export async function makeScript(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  let github: { started: boolean; message: string };
  try {
    ({ github } = await api<{ github: { started: boolean; message: string } }>(`/scripts/${encodeURIComponent(String(formData.get("id")))}/make`, { method: "POST", body: "{}" }));
  } catch (e) {
    return { message: problemText(e) };
  }
  // Started or not, the script now stands under "Being made", which also says when GitHub did not start.
  refresh();
  revalidatePath("/content");
  if (!github.started) return { message: github.message };
  return { ok: true, message: github.message.includes("full video") ? github.message : "Started. Ready in about 15-20 minutes." };
}

/** "Start" under "Being made": GitHub did not start the first time (for example an expired key). */
export async function startRun(): Promise<ActionResult> {
  try {
    await api("/scripts/start", { method: "POST", body: "{}" });
  } catch (e) {
    return { message: problemText(e) };
  }
  refresh();
  return { ok: true, message: "Started. It takes a minute or two before the first step shows here." };
}
