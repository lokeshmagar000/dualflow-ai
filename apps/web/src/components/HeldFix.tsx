"use client";
/**
 * FIX A HELD VIDEO (docs/fix-held-video.md): shows at which line the video check saw a mistake, what the picture had to show and
 * what was searched, and lets you change the picture of that line only (other search words, or your own photo).
 * The spoken words can not be changed here: they were checked, and a new text needs a new script.
 */
import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { fixPictures } from "@/app/(dashboard)/content/actions";
import { addMyPicture, startMyPicture } from "@/app/(dashboard)/ready/mypictures-actions";
import { prepareFile, sendDirect, sendInPieces } from "@/lib/send-file";
import type { HeldVideo } from "@/lib/api";
import { LangBadge } from "./LangBadge";

type Edit = { show: string; search: string; photo?: string };
const WHAT = { wrong_picture: "Wrong picture", overlap: "Text over text", wrong_number: "Wrong number on the screen" } as const;
const clock = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, "0")}`;

export function HeldFix({ storyId, held }: { storyId: string; held: HeldVideo[] }) {
  const router = useRouter();
  const all = held.flatMap((h) => h.faults);
  // One form per line: both languages share the picture plan.
  const lines = [...new Map(all.filter((f) => f.kind === "wrong_picture" && f.order > 0).map((f) => [f.order, f] as const)).values()].sort((a, b) => a.order - b.order);
  const first = (order: number): Edit => {
    const f = lines.find((l) => l.order === order)!;
    return { show: f.wanted, search: f.searched.slice(0, 3).join(", ") };
  };
  const [edits, setEdits] = useState<Record<number, Edit>>(() => Object.fromEntries(lines.map((l) => [l.order, first(l.order)])));
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState<{ text: string; ok?: boolean } | null>(null);
  const [starting, start] = useTransition();
  if (!all.length) return null;
  const change = (order: number, part: Partial<Edit>) => setEdits((e) => ({ ...e, [order]: { ...e[order]!, ...part } }));
  const allKept = held.every((h) => h.kept);

  async function addPhoto(order: number, original: File) {
    setMessage(null);
    const progress = (part: number) => setBusy(`Sending ${original.name}… ${Math.floor(part * 100)}%`);
    try {
      setBusy(`Preparing ${original.name}…`);
      const file = await prepareFile(original);
      const to = await startMyPicture("stories", storyId, { fileName: file.name, sizeBytes: file.size, contentType: file.type });
      if (!to.ok) throw new Error(to.error);
      if (!to.uploadUrl) throw new Error("Your own photos need the Cloudflare R2 video storage.");
      progress(0);
      const pieces = (await sendDirect(to.uploadUrl, file, progress)) ? undefined : await sendInPieces({ target: "stories", id: storyId, key: to.key }, file, to.pieceBytes, progress);
      const saved = await addMyPicture("stories", storyId, { key: to.key, credit: "", name: original.name, pieces, line: order });
      if (!saved.ok) throw new Error(saved.error);
      change(order, { photo: original.name });
    } catch (e) {
      setMessage({ text: `${original.name}: ${(e as Error).message}` });
    }
    setBusy("");
  }

  const send = () =>
    start(async () => {
      setMessage(null);
      const r = await fixPictures(
        storyId,
        lines.map(({ order }) => {
          const e = edits[order]!;
          const search = e.search.split(",").map((s) => s.trim()).filter(Boolean);
          const same = e.show === first(order).show && e.search === first(order).search;
          return e.photo && same ? { order } : { order, show: e.show, search };
        }),
      );
      setMessage({ text: r.message ?? "", ok: r.ok });
      if (r.ok) router.refresh();
    });

  return (
    <div className="mt-3 text-[14px]">
      <ul className="space-y-2">
        {held.flatMap((h) =>
          h.faults.map((f, i) => (
            <li key={`${h.language}-${i}`} className="rounded-md bg-subtle p-3">
              <p className="flex flex-wrap items-center gap-2 font-semibold">
                {held.length > 1 && <LangBadge lang={h.language} />}
                <span className="text-bad">{WHAT[f.kind]} at {clock(f.atMs)}</span>
                {f.order > 0 && <span className="text-fg2">Line {f.order}</span>}
              </p>
              {f.line && <p lang={h.language} className="mt-1 break-words leading-7">{f.line}</p>}
              <dl className="mt-1 grid gap-x-3 gap-y-0.5 sm:grid-cols-[max-content_1fr]">
                {f.why && <><dt className="text-fg3">What the AI saw</dt><dd className="break-words">{f.why}</dd></>}
                {f.kind === "wrong_picture" && f.wanted && <><dt className="text-fg3">What it should show</dt><dd className="break-words">{f.wanted}</dd></>}
                {f.kind === "wrong_picture" && f.searched.length > 0 && <><dt className="text-fg3">Searched for</dt><dd className="break-words">{f.searched.join(", ")}</dd></>}
              </dl>
              {f.kind !== "wrong_picture" && <p className="mt-1 text-fg3">This is text on the screen, not a picture. Use Try again on the video&apos;s own page.</p>}
            </li>
          )),
        )}
      </ul>

      {lines.length > 0 && !open && (
        <button type="button" className="btn btn-sm btn-primary mt-3" onClick={() => setOpen(true)}>Fix {lines.length === 1 ? "this picture" : `these ${lines.length} pictures`}</button>
      )}

      {open && (
        <form className="mt-3 rounded-md border border-stroke p-3" onSubmit={(e) => { e.preventDefault(); send(); }}>
          {lines.map(({ order }) => (
            <fieldset key={order} className="mb-4 min-w-0" disabled={starting || Boolean(busy)}>
              <legend className="font-semibold">Line {order}</legend>
              <label className="mt-1 block">
                <span className="text-fg2">What the picture must show (English)</span>
                <input className="field mt-1 w-full" value={edits[order]!.show} maxLength={300} onChange={(e) => change(order, { show: e.target.value })} />
              </label>
              <label className="mt-2 block">
                <span className="text-fg2">Search words (English, up to 3, with a comma between them)</span>
                <input className="field mt-1 w-full" value={edits[order]!.search} maxLength={310} onChange={(e) => change(order, { search: e.target.value })} />
              </label>
              <PhotoButton name={edits[order]!.photo} onPick={(file) => addPhoto(order, file)} />
            </fieldset>
          ))}
          <p className="text-fg3">
            The voice and the words stay the same. {allKept ? "The good pictures stay too: only the wrong ones are searched again." : "The good pictures of this video were not saved, so the other lines are searched again too."} A picture that was called wrong is not used again.
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button className="btn btn-sm btn-primary" disabled={starting || Boolean(busy)} aria-busy={starting}>{starting ? "Starting…" : "Fix and retry"}</button>
            <button type="button" className="btn btn-sm" disabled={starting || Boolean(busy)} onClick={() => setOpen(false)}>Cancel</button>
            {busy && <span role="status" className="text-fg3">{busy}</span>}
          </div>
        </form>
      )}
      {message?.text && <p role="status" className={`mt-2 break-words ${message.ok ? "text-ok" : "text-bad"}`}>{message.text}</p>}
    </div>
  );
}

function PhotoButton({ name, onPick }: { name?: string; onPick: (file: File) => void }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className="mt-2 flex flex-wrap items-center gap-2">
      <input ref={input} type="file" hidden accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif,video/mp4,video/quicktime,.mp4,.mov" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) onPick(f); }} />
      <button type="button" className="btn btn-sm" onClick={() => input.current?.click()}>{name ? "Choose another photo" : "Use my own photo"}</button>
      <span className={`min-w-0 break-words ${name ? "text-ok" : "text-fg3"}`}>{name ? `${name} is used for this line.` : "Yours, or used with permission."}</span>
    </div>
  );
}
