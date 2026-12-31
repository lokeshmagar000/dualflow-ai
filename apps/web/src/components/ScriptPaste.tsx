"use client";
/**
 * Scripts page, "Add scripts": paste the block from Claude Code, press Check, read the scripts, then add them.
 * Nothing is saved before "Add". A script with an error has no tick box.
 */
import { useActionState, useEffect, useState } from "react";
import { addScripts, checkScripts, type CheckState } from "@/app/(dashboard)/scripts/actions";
import type { ActionResult, CheckedScript } from "@/lib/api";
import { ScriptBody } from "./ScriptBody";
import { VideoBadge } from "./VideoBadge";

export function ScriptPaste() {
  const [checked, check, checking] = useActionState<CheckState, FormData>(checkScripts, {});
  const [added, add, adding] = useActionState<ActionResult, FormData>(addScripts, {});
  const [text, setText] = useState("");
  // Added: empty the box, so the same block is not added again by mistake.
  useEffect(() => { if (added.ok) setText(""); }, [added]);

  const scripts = checked.scripts ?? [];
  const good = scripts.filter((s) => !s.errors.length);
  const current = checked.text !== undefined && checked.text === text; // hide an old answer once the text changes
  return (
    <div>
      <form action={check}>
        <label htmlFor="script-block" className="mb-1.5 block text-fg2">Paste the block that Claude Code gives you (up to 5-6 scripts at a time). A full video script goes in here too.</label>
        <textarea id="script-block" name="text" value={text} onChange={(e) => setText(e.target.value)} rows={5} spellCheck={false}
          className="field h-auto w-full py-2 font-mono text-[13px]" placeholder='{ "format": "dualflow-scripts/1", ...' />
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <button disabled={checking || !text.trim()} className="btn btn-primary">{checking ? "Checking…" : "Check scripts"}</button>
          {added.ok && !text && <span role="status" className="text-ok">{added.message}</span>}
        </div>
      </form>
      {checked.problem && !checking && !(added.ok && !text) && <p role="alert" className="mt-3 text-bad">{checked.problem}</p>}

      {current && scripts.length > 0 && (
        <form action={add} className="mt-4 border-t border-stroke pt-4">
          <input type="hidden" name="text" value={checked.text} />
          <p className="mb-3 font-semibold">{scripts.length} script{scripts.length === 1 ? "" : "s"} read, {good.length} can be added. Read them, then add.</p>
          <ul className="space-y-3">{scripts.map((s, i) => <CheckedRow key={`${s.id}-${i}`} s={s} />)}</ul>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button disabled={adding || !good.length} className="btn btn-primary">{adding ? "Adding…" : "Add the ticked scripts"}</button>
            {added.message && !added.ok && <span role="alert" className="text-bad">{added.message}</span>}
          </div>
        </form>
      )}
    </div>
  );
}

function CheckedRow({ s }: { s: CheckedScript }) {
  const bad = s.errors.length > 0;
  return (
    <li className="rounded-2xl border border-stroke p-3.5">
      <label className="flex items-start gap-3">
        {bad ? <span className="badge mt-0.5 bg-bad-tint text-bad">Can not be added</span> : <input type="checkbox" name="ids" value={s.id} defaultChecked className="mt-1 h-5 w-5 shrink-0 accent-[var(--ink)]" />}
        <span className="min-w-0 flex-1 break-words font-semibold">{!bad || s.video === "full" ? <VideoBadge video={s.video} /> : null}{s.topic}</span>
      </label>
      <Points list={s.errors} className="text-bad" />
      <Points list={s.warnings} className="text-warn" title="Look at this first:" />
      {s.script && <ScriptBody script={s.script} open={!bad} />}
    </li>
  );
}

function Points({ list, className, title }: { list: string[]; className: string; title?: string }) {
  if (!list.length) return null;
  return (
    <div className={`mt-2 text-[14px] ${className}`}>
      {title && <p className="font-semibold">{title}</p>}
      <ul className="list-disc space-y-0.5 pl-5">{list.map((p) => <li key={p} className="break-words">{p}</li>)}</ul>
    </div>
  );
}
