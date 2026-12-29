import Link from "next/link";
import { api, type ScriptStore, type StoredScriptRow } from "@/lib/api";
import { ApiError, Card, FoldCard, Notice, PageHeader, StatusBadge } from "@/components/ui";
import { ActionButton } from "@/components/ActionButton";
import { CopyButton } from "@/components/CopyButton";
import { ScriptBody } from "@/components/ScriptBody";
import { ScriptPaste } from "@/components/ScriptPaste";
import { nepalTime } from "@/components/UploadStatus";
import { changeScript, makeScript, setStore } from "./actions";

/** A new block for "Add scripts" takes a moment to read and check. */
export const maxDuration = 60;

export default async function ScriptsPage() {
  let store: ScriptStore;
  try {
    store = await api<ScriptStore>("/scripts");
  } catch (e) {
    return (<><PageHeader title="Scripts" /><ApiError error={e} /></>);
  }
  const { on, waiting, problems, used, perDay } = store;
  const days = Math.floor(waiting.length / Math.max(1, perDay));

  return (
    <>
      <PageHeader title="Scripts" subtitle="Finished scripts from Claude Code. DualFlow only makes the voice and the video, and never changes a word."
        actions={<CopyButton text={store.copyList} label="Copy topic list for Claude Code" />} />

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-[15rem] max-w-2xl flex-1">
            <h2 className="text-[17px] font-semibold leading-6">Night videos from these scripts: <span className={on ? "text-ok" : "text-fg3"}>{on ? "on" : "off"}</span></h2>
            <p className="mt-0.5 text-fg2">
              {on
                ? `Every night the next ${perDay} scripts become videos. When the list is empty, no short is made.`
                : "Off: the AI still picks the topics and writes the scripts at night. You can make one script now to see how it looks."}
            </p>
          </div>
          <ActionButton action={setStore} fields={{ on: on ? "false" : "true" }} label={on ? "Turn off" : "Turn on"} pendingLabel="Saving…" className={on ? "btn" : "btn btn-primary"} />
        </div>
      </Card>

      {on && waiting.length < 3 && (
        <div className="mt-4">
          <Notice tone={waiting.length ? "warn" : "bad"} title={waiting.length ? `Only ${waiting.length} left` : "No script left"}>
            {waiting.length ? "Write the next batch in Claude Code, so no night is missed." : "No short video is made until you add a new script."}
          </Notice>
        </div>
      )}

      <Card className="mt-4" title="Add scripts"><ScriptPaste /></Card>

      {problems.length > 0 && (
        <Card className="mt-4" title={`Needs a look (${problems.length})`}>
          <ul className="divide-y divide-stroke">{problems.map((s) => <Row key={s.id} s={s} kind="problem" />)}</ul>
        </Card>
      )}

      <Card className="mt-4" title={`Waiting (${waiting.length})`} action={waiting.length > 0 ? <span className="text-fg3">{days < 1 ? "Less than a day" : `About ${days} day${days === 1 ? "" : "s"}`} at {perDay} a day</span> : undefined}>
        {waiting.length === 0
          ? <p className="text-fg2">Scripts you add wait here. The oldest goes first.</p>
          : <ul className="divide-y divide-stroke">{waiting.map((s, i) => <Row key={s.id} s={s} kind="waiting" first={i === 0} />)}</ul>}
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

function Row({ s, kind, first = false }: { s: StoredScriptRow; kind: "waiting" | "problem" | "used"; first?: boolean }) {
  const button = (what: string, label: string, className = "btn btn-sm") => <ActionButton action={changeScript} fields={{ id: s.id, what }} label={label} className={className} />;
  return (
    <li className="py-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 basis-60">
          <p className="break-words font-semibold">{s.storyId ? <Link href={`/content/${s.storyId}`} className="link">{s.topic}</Link> : s.topic}</p>
          <p className="text-[13px] text-fg3">
            {first ? "Next, " : ""}{s.kind.replace("-", " ")}, {s.usedAt ? `used ${nepalTime(s.usedAt)}` : `added ${nepalTime(s.addedAt)}`}
          </p>
          {kind === "problem" && <p className="mt-1 break-words text-[14px] text-bad">{s.problem ?? s.storyError ?? "The videos could not be made."}</p>}
        </div>
        <div className="flex flex-wrap items-start gap-2">
          {kind === "waiting" && !first && button("next", "Make next")}
          {kind === "problem" && !s.storyId && button("again", "Try again")}
          {kind === "problem" && s.storyId && <Link href={`/content/${s.storyId}`} className="btn btn-sm">Open and retry</Link>}
          {kind === "waiting" && <ActionButton action={makeScript} fields={{ id: s.id }} label="Make now" pendingLabel="Starting…" className="btn btn-sm" showOk />}
          {!s.usedAt && button("remove", "Remove", "btn btn-sm btn-danger")}
          {kind === "used" && s.storyStatus && <StatusBadge status={s.storyStatus} />}
        </div>
      </div>
      {s.script && <ScriptBody script={s.script} />}
    </li>
  );
}
