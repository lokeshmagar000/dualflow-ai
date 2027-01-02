import Link from "next/link";
import { api, type ScriptStore, type StoredScriptRow } from "@/lib/api";
import { ApiError, Card, FoldCard, Notice, PageHeader, StatusBadge } from "@/components/ui";
import { AutoSwitch, FullSwitch } from "@/components/AutoControls";
import { ActionButton } from "@/components/ActionButton";
import { CopyButton } from "@/components/CopyButton";
import { GithubKeyNotice } from "@/components/GithubKeyNotice";
import { ScriptBody } from "@/components/ScriptBody";
import { DeleteStoryButton } from "@/components/DeleteStoryButton";
import { HeldFix } from "@/components/HeldFix";
import { VideoBadge } from "@/components/VideoBadge";
import { ScriptPaste } from "@/components/ScriptPaste";
import { nepalTime } from "@/components/UploadStatus";
import { changeScript, makeScript, setStore, startRun } from "./actions";

/** A new block for "Add scripts" takes a moment to read and check. */
export const maxDuration = 60;

export default async function ScriptsPage() {
  let store: ScriptStore;
  try {
    store = await api<ScriptStore>("/scripts");
  } catch (e) {
    return (<><PageHeader title="Scripts" /><ApiError error={e} /></>);
  }
  const { on, autoOn = true, fullOn = false, problems, making, used, perDay } = store;
  const waiting = store.waiting.filter((s) => s.video !== "full");
  const full = store.waiting.filter((s) => s.video === "full");
  const days = Math.floor(waiting.length / Math.max(1, perDay));

  return (
    <>
      <PageHeader title="Scripts" subtitle="Finished scripts from Claude Code. DualFlow only makes the voice and the video, and never changes a word." />

      <GithubKeyNotice github={store.github} />

      {on && !autoOn && (
        <Notice tone="bad" title="Auto mode is off: no video is made tonight" action={<AutoSwitch enabled={false} />}>
          Auto mode also starts the night shorts from these scripts. Turn it on here. It does not bring the AI topics back while your scripts are on.
        </Notice>
      )}

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-[15rem] max-w-2xl flex-1">
            <h2 className="text-[17px] font-semibold leading-6">Night shorts from these scripts: <span className={!on ? "text-fg3" : autoOn ? "text-ok" : "text-bad"}>{!on ? "off" : autoOn ? "on" : "stopped, Auto mode is off"}</span></h2>
            <p className="mt-0.5 text-fg2">
              {on && !autoOn
                ? "These scripts wait until you turn Auto mode on. Make now works at any time."
                : on
                ? `Every night the next ${perDay} short scripts become videos. When the list is empty, no short is made.`
                : "Off: the AI still picks the topics and writes the scripts at night. You can make one script now to see how it looks."}
            </p>
          </div>
          <ActionButton action={setStore} fields={{ on: on ? "false" : "true" }} label={on ? "Turn off" : "Turn on"} pendingLabel="Saving…" className={on ? "btn" : "btn btn-primary"} />
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-4 border-t border-stroke pt-4">
          <div className="min-w-[15rem] max-w-2xl flex-1">
            <h2 className="text-[17px] font-semibold leading-6">Full videos (about 5 minutes)</h2>
            <p className="mt-0.5 text-fg2">{fullOn ? "At most 2 a month are made by themselves, from the full video scripts below. Make now works at any time." : "Off: no full video is made. Its scripts can be added and wait here."}</p>
          </div>
          <FullSwitch enabled={fullOn} />
        </div>
      </Card>

      {on && waiting.length < 3 && (
        <div className="mt-4">
          <Notice tone={waiting.length ? "warn" : "bad"} title={waiting.length ? `Only ${waiting.length} short script${waiting.length === 1 ? "" : "s"} left` : "No short script left"}>
            {waiting.length ? "Write the next batch in Claude Code, so no night is missed." : "No short video is made until you add a new script."}
          </Notice>
        </div>
      )}

      <Card className="mt-4" title="Add scripts">
        <ol className="space-y-4">
          <Step n={1}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="min-w-0 flex-1 basis-60">Copy the topic list and paste it in Claude Code, so it writes nothing twice. Short scripts and full video scripts both go in the box below: each one goes to its own list.</p>
              <CopyButton text={store.copyList} label="Copy topic list" />
            </div>
          </Step>
          <Step n={2}><p>Claude Code writes the scripts. Read them there and say yes.</p></Step>
          <Step n={3}><ScriptPaste /></Step>
        </ol>
      </Card>

      {making.length > 0 && (
        <Card className="mt-4" title={`Being made (${making.length})`} action={<Link href="/content?show=making" className="link">All videos</Link>}>
          <ul className="divide-y divide-stroke">{making.map((s) => <Row key={s.id} s={s} kind="making" started={s.started} />)}</ul>
        </Card>
      )}

      {problems.length > 0 && (
        <Card className="mt-4" title={`Needs a look (${problems.length})`}>
          <ul className="divide-y divide-stroke">{problems.map((s) => <Row key={s.id} s={s} kind="problem" />)}</ul>
        </Card>
      )}

      <Card className="mt-4" title={`Short scripts waiting (${waiting.length})`} action={waiting.length > 0 ? <span className="text-fg3">{days < 1 ? "Less than a day" : `About ${days} day${days === 1 ? "" : "s"}`} at {perDay} a day</span> : undefined}>
        {waiting.length === 0
          ? <p className="text-fg2">Scripts you add wait here. The oldest goes first.</p>
          : <ul className="divide-y divide-stroke">{waiting.map((s, i) => <Row key={s.id} s={s} kind="waiting" first={i === 0} />)}</ul>}
      </Card>

      <Card className="mt-4" title={`Full video scripts waiting (${full.length})`} action={fullOn ? undefined : <span className="text-fg3">Full videos are off</span>}>
        {full.length === 0
          ? <p className="text-fg2">Scripts for a video of about 5 minutes wait here. They never take the place of a short.</p>
          : <ul className="divide-y divide-stroke">{full.map((s, i) => <Row key={s.id} s={s} kind="waiting" first={i === 0} off={!fullOn} />)}</ul>}
      </Card>

      {used.length > 0 && (
        <div className="mt-4">
          <FoldCard title={`Used (${used.length})`} text="Kept so the same topic is not written twice.">
            <ul className="divide-y divide-stroke px-4 sm:px-5">{used.map((s) => <Row key={s.id} s={s} kind="used" />)}</ul>
          </FoldCard>
        </div>
      )}
    </>
  );
}

function Step({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <li className="flex gap-3">
      <span aria-hidden className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-subtle2 font-semibold tabular-nums">{n}</span>
      <div className="min-w-0 flex-1 pt-1">{children}</div>
    </li>
  );
}

type RowProps = { s: StoredScriptRow; kind: "waiting" | "making" | "problem" | "used"; first?: boolean; /** making: a GitHub run has picked it up */ started?: boolean; /** full videos are switched off: it cannot be made now */ off?: boolean };

function Row({ s, kind, first = false, started = false, off = false }: RowProps) {
  const button = (what: string, label: string, className = "btn btn-sm") => <ActionButton action={changeScript} fields={{ id: s.id, what }} label={label} className={className} />;
  return (
    <li className="py-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 basis-60">
          <p className="break-words font-semibold"><VideoBadge video={s.video} />{s.storyId ? <Link href={`/content/${s.storyId}`} className="link">{s.topic}</Link> : s.topic}</p>
          <p className="text-[13px] text-fg3">
            {first ? "Next, " : ""}{s.kind.replace("-", " ")}, {s.usedAt ? `used ${nepalTime(s.usedAt)}` : `added ${nepalTime(s.addedAt)}`}
          </p>
          {kind === "making" && <p className={`mt-1 text-[14px] ${started ? "text-fg2" : "text-warn"}`}>{started ? `Voice and video are being made. Usually ready ${s.video === "full" ? "1 to 3 hours" : "15-20 minutes"} after the start.` : "Waiting for GitHub to start. Just pressed Make now? Give it 2-3 minutes, then reload."}</p>}
          {kind === "problem" && <p className="mt-1 break-words text-[14px] text-bad">{(!s.problem && s.held?.some((h) => h.faults.length) && "The video check held this video back. Here is where:") || (s.problem ?? s.storyError ?? "The videos could not be made.")}</p>}
        </div>
        <div className="flex flex-wrap items-start gap-2">
          {kind === "waiting" && !first && button("next", "Make next")}
          {kind === "problem" && !s.storyId && button("again", "Try again")}
          {kind === "problem" && s.storyId && <Link href={`/content/${s.storyId}`} className="btn btn-sm">Open and retry</Link>}
          {kind === "waiting" && !off && <ActionButton action={makeScript} fields={{ id: s.id }} label="Make now" pendingLabel="Starting…" className="btn btn-sm" showOk />}
          {kind === "making" && !started && s.video !== "full" && <ActionButton action={startRun} label="Start" pendingLabel="Starting…" className="btn btn-sm" showOk />}
          {kind === "problem" && s.storyId && <DeleteStoryButton storyId={s.storyId} title={s.topic} small fromScripts />}
          {!s.usedAt && button("remove", "Remove", "btn btn-sm btn-danger")}
          {kind === "used" && s.storyStatus && <StatusBadge status={s.storyStatus} />}
        </div>
      </div>
      {kind === "problem" && s.storyId && s.held && <HeldFix storyId={s.storyId} held={s.held} />}
      {s.script && <ScriptBody script={s.script} />}
    </li>
  );
}
