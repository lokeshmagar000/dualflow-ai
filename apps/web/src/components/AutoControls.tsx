"use client";
/**
 * The two buttons of the "Automatic videos" card: the Auto mode switch and "Generate now".
 * useActionState shows "Saving…" / "Starting…" while waiting, then the server's answer.
 */
import { useActionState, useState } from "react";
import { generateNow, setAutoMode, setEnglish, setFull, type AutoState } from "@/app/(dashboard)/ideas/auto-actions";
import { IconBolt } from "./icons";

export const AutoSwitch = ({ enabled }: { enabled: boolean }) => <Switch enabled={enabled} save={setAutoMode} on="Auto mode is on" off="Auto mode is off" />;
export const EnglishSwitch = ({ enabled }: { enabled: boolean }) => <Switch enabled={enabled} save={setEnglish} on="English is on" off="English is on hold" />;
export const FullSwitch = ({ enabled }: { enabled: boolean }) => <Switch enabled={enabled} save={setFull} on="Full videos are on" off="Full videos are off" />;

function Switch({ enabled, save, on, off }: { enabled: boolean; save: typeof setAutoMode; on: string; off: string }) {
  const [state, action, pending] = useActionState<AutoState, FormData>(save, {});
  return (
    <form action={action} className="flex flex-col gap-1">
      {/* Pressing the switch sends the OPPOSITE of the current value. */}
      <input type="hidden" name="enabled" value={enabled ? "false" : "true"} />
      <button
        disabled={pending}
        role="switch"
        aria-checked={enabled}
        className="flex min-h-10 items-center gap-3 text-left disabled:opacity-60"
      >
        {/* Fluent switch: 40 x 20 track with a round knob. */}
        <span className={`relative inline-flex h-5 w-10 shrink-0 rounded-full border transition-colors ${enabled ? "border-transparent bg-ok" : "border-fg3 bg-transparent"}`}>
          <span className={`absolute top-1/2 h-3.5 w-3.5 -translate-y-1/2 rounded-full transition-all ${enabled ? "left-[22px] bg-surface" : "left-[3px] bg-fg3"}`} />
        </span>
        <span className="font-semibold">{pending ? "Saving…" : enabled ? on : off}</span>
      </button>
      {state.message && <span role="status" className={`text-xs ${state.ok ? "text-ok" : "text-bad"}`}>{state.message}</span>}
    </form>
  );
}

const LENGTHS = [
  { id: "short", label: "Short video", hint: "About 25-30 seconds, ready in about 15 to 20 minutes. Counts toward today's 2 videos." },
  {
    id: "full",
    label: "Full video",
    hint: "About 5 minutes, ready in about 1 to 3 hours. Your next full video script goes first. Without one the AI writes it: that can use up the free Gemini limit, and then tonight's shorts come late or not at all.",
  },
] as const;

type GenerateNowProps = { available: boolean; pipelineUrl?: string; missing?: string[]; className?: string; label?: string; /** Another text while "Short video" is chosen (the script list makes the shorts). */ shortLabel?: string; /** false = full videos are switched off. */ fullOn?: boolean };

export function GenerateNowButton({ available, pipelineUrl, missing, className = "btn btn-primary", label = "Generate now", shortLabel, fullOn = true }: GenerateNowProps) {
  const [state, action, pending] = useActionState<AutoState, FormData>(generateNow, {});
  const [length, setLength] = useState<(typeof LENGTHS)[number]["id"]>("short");
  if (!available) {
    // The dashboard has no GitHub key yet, so it cannot start the run by itself.
    // The button still works: it opens the Pipeline page on GitHub, where one more click starts it.
    const url = pipelineUrl ?? "https://github.com/lokeshmagar000/dualflow-ai/actions/workflows/pipeline.yml";
    const what = missing && missing.length > 0 ? missing : ["GITHUB_DISPATCH_TOKEN"];
    return (
      <div className="text-fg2">
        <a href={url} target="_blank" rel="noopener noreferrer" className="btn btn-primary">
          <IconBolt className="h-4 w-4" /> Generate now (on GitHub)
        </a>
        <p className="mt-2 text-xs text-fg3">
          On GitHub press <b>Run workflow</b>, tick <b>Make one automatic video now</b> (or write <code>now</code> in the <b>FULL VIDEO</b> box), and press the green <b>Run workflow</b>.
          To make this button start it by itself, add {what.map((m, i) => <span key={m}>{i > 0 && " and "}<code>{m}</code></span>)} on Vercel
          (steps: <code>docs/generate-now.md</code>).
        </p>
      </div>
    );
  }
  return (
    <form action={action} className="flex w-full max-w-sm flex-col items-start gap-2">
      {/* Real radio buttons, so the arrow keys work and the form sends the choice. */}
      <fieldset disabled={pending} className="flex w-full rounded-[12px] border border-stroke bg-subtle p-1">
        <legend className="sr-only">Video length</legend>
        {LENGTHS.map((l) => (
          <label key={l.id} className={`flex h-9 flex-1 cursor-pointer items-center justify-center rounded-[9px] text-sm has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-brand ${length === l.id ? "bg-surface font-semibold text-fg1 dark:bg-pressed" : "text-fg3 hover:text-fg1"}`}>
            <input type="radio" name="format" value={l.id} checked={length === l.id} onChange={() => setLength(l.id)} className="sr-only" />
            {l.label}
          </label>
        ))}
      </fieldset>
      <p className="text-[13px] text-fg3">{LENGTHS.find((l) => l.id === length)!.hint}</p>
      {length === "full" && !fullOn && <p className="text-[13px] text-warn">Full videos are switched off. Turn them on first (Ideas &amp; auto mode, or Scripts).</p>}
      <button disabled={pending || (length === "full" && !fullOn)} className={className}>
        <IconBolt className="h-4 w-4" /> {pending ? "Starting…" : (length === "short" && shortLabel) || label}
      </button>
      {state.message && <span role="status" className={`max-w-sm text-xs ${state.ok ? "text-ok" : "text-bad"}`}>{state.message}</span>}
    </form>
  );
}
