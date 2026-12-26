"use client";
/**
 * The numbered series on Ideas & auto mode: the on/off switch and the series checkboxes.
 * Plus ShortsPinnedComment (Ready to upload): the pinned comment with a box for the full video's link.
 * useActionState shows "Saving…" while waiting, then the server's answer.
 */
import { useActionState, useState } from "react";
import { saveGrowth } from "@/app/(dashboard)/ideas/series-actions";
import type { ActionResult, GrowthSeriesRow } from "@/lib/api";
import { CopyButton } from "./CopyButton";

function Status({ state }: { state: ActionResult }) {
  return state.message ? <span role="status" className={`text-xs ${state.ok ? "text-ok" : "text-bad"}`}>{state.message}</span> : null;
}

export function GrowthSwitch({ enabled }: { enabled: boolean }) {
  const [state, action, pending] = useActionState<ActionResult, FormData>(saveGrowth, {});
  return (
    <form action={action} className="flex flex-col gap-1">
      <input type="hidden" name="enabled" value={enabled ? "false" : "true"} />
      <button disabled={pending} role="switch" aria-checked={enabled} className="flex min-h-10 items-center gap-3 text-left disabled:opacity-60">
        <span className={`relative inline-flex h-5 w-10 shrink-0 rounded-full border transition-colors ${enabled ? "border-transparent bg-ok" : "border-fg3 bg-transparent"}`}>
          <span className={`absolute top-1/2 h-3.5 w-3.5 -translate-y-1/2 rounded-full transition-all ${enabled ? "left-[22px] bg-surface" : "left-[3px] bg-fg3"}`} />
        </span>
        <span className="font-semibold">{pending ? "Saving…" : enabled ? "Series are on" : "Series are off"}</span>
      </button>
      <Status state={state} />
    </form>
  );
}

/** Tick the series to use. They take turns; Festival Facts jumps in when a big day is near. */
export function GrowthSeriesForm({ all, ticked }: { all: GrowthSeriesRow[]; ticked: string[] }) {
  const [state, action, pending] = useActionState<ActionResult, FormData>(saveGrowth, {});
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="seriesForm" value="1" />
      <div className="grid gap-3 lg:grid-cols-2">
        {all.map((s) => (
          <label key={s.id} className="flex cursor-pointer items-start gap-3 rounded-lg border border-stroke p-3 hover:bg-subtle2">
            <input type="checkbox" name="series" value={s.id} defaultChecked={ticked.includes(s.id)} className="mt-1 h-4 w-4 accent-[var(--brand)]" />
            <span className="min-w-0 flex-1">
              <span className="flex flex-wrap items-center gap-2">
                <span className="rounded-full px-2.5 py-0.5 text-xs font-bold uppercase" style={{ background: s.color, color: s.ink }}>
                  {s.nameEn} #{s.nextEpisode}
                </span>
                <span className="text-fg3">{s.nameNe}</span>
                {s.calendar && <span className="badge bg-warn-tint text-warn">only near big days</span>}
              </span>
              <span className="mt-1 block text-sm text-fg2">{s.about}</span>
              <span className="mt-1 block text-xs text-fg3">Why: {s.why}</span>
              <span className="mt-2 block text-xs text-fg3">
                {s.made > 0 ? `${s.made} episode(s) made. Next is #${s.nextEpisode}.` : "No episode yet. The first is #1."}
              </span>
            </span>
          </label>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button disabled={pending} className="btn">{pending ? "Saving…" : "Save series"}</button>
        <Status state={state} />
      </div>
    </form>
  );
}

/**
 * The pinned comment of a full video's shorts: paste the full video's YouTube link once,
 * and the comment text fills it in (nothing is saved; it is only for copying).
 */
export function ShortsPinnedComment({ template, placeholder, lang }: { template: string; placeholder: string; lang: string }) {
  const [link, setLink] = useState("");
  const text = link.trim() ? template.replace(placeholder, link.trim()) : template;
  return (
    <div className="space-y-2">
      <label className="flex flex-col gap-1">
        <span className="text-xs text-fg3">Full video link (after you upload it):</span>
        <input type="url" value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://youtu.be/…" className="field" />
      </label>
      <div className="flex items-start justify-between gap-2">
        <p lang={lang} className="whitespace-pre-line break-words text-sm text-fg2">{text}</p>
        <CopyButton text={text} />
      </div>
    </div>
  );
}
