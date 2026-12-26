"use client";
/**
 * The filters of Ready to upload: search, short or full, the language still to post, and the day.
 *  - They live in the address, so Back and a saved link work.
 *  - Big screens get buttons; phones get three small lists, so the topics start higher on the screen.
 *  - The numbers on the buttons are about the whole tab, and a line under the filters always says how
 *    many topics are hidden, with one button to show all of them again. So no topic gets lost.
 */
import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { ReadyPage } from "@/lib/api";
import { shortDay } from "@/lib/nepal-time";
import { readyHref, type ReadyQuery } from "@/lib/ready-query";
import { IconDismiss } from "./icons";

/** This many days get their own button; older ones go in one list, so the bar stays short. */
const DAY_BUTTONS = 4;

/** "2026-12-26" -> "Sat 26 Dec" (noon in Nepal, so it is the same day everywhere). */
const dayName = (day: string) => shortDay(`${day}T06:15:00Z`);

const PILL = "inline-flex min-h-[30px] shrink-0 items-center gap-1.5 rounded-full border px-3 text-[13px] font-semibold";
const pill = (on: boolean) => `${PILL} ${on ? "border-ink bg-ink text-on-ink" : "border-stroke-strong bg-surface text-fg2 hover:bg-hover"}`;
/** A list that looks like the buttons. 16px letters on phones, so the phone does not zoom in. */
const list = (on: boolean) =>
  `min-h-10 min-w-0 cursor-pointer rounded-full border px-2.5 text-base font-semibold max-md:flex-1 md:min-h-[30px] md:text-[13px] ${on ? "border-ink bg-ink text-on-ink" : "border-stroke-strong bg-surface text-fg2"}`;

type Props = {
  query: ReadyQuery;
  tab: NonNullable<ReadyPage["tab"]>;
  /** How many topics fit the filters now. */
  shown: number;
  /** Today in Nepal, "2026-12-26" (from the server, so both agree). */
  today: string;
};

export function ReadyFilters({ query, tab, shown, today }: Props) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [text, setText] = useState(query.q ?? "");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  // The address changed without typing (Back, "Show all"): the box follows it.
  useEffect(() => setText(query.q ?? ""), [query.q]);
  useEffect(() => () => clearTimeout(timer.current), []);

  /** Change some filters and keep the others. Always back to the first page. */
  function go(change: Partial<ReadyQuery>) {
    clearTimeout(timer.current);
    start(() => router.push(readyHref({ ...query, q: text.trim() || undefined, ...change, page: undefined }), { scroll: false }));
  }
  function type(value: string) {
    setText(value);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => go({ q: value.trim() || undefined }), 400); // wait until you stop typing
  }

  const filtered = Boolean(query.day || query.kind || query.left || query.q);
  const hidden = tab.total - shown;
  const newest = tab.days.slice(0, DAY_BUTTONS);
  const older = tab.days.slice(DAY_BUTTONS);
  const olderDay = older.find((d) => d.day === query.day)?.day;
  const kinds = [
    { key: undefined, label: "All types", count: tab.total },
    { key: "short", label: "Short", count: tab.short },
    { key: "full", label: "Full video", count: tab.full },
  ];
  // A day from an old link that has no topics any more still shows as chosen, so you can see why the list is empty.
  const strangeDay = query.day && !tab.days.some((d) => d.day === query.day) ? query.day : undefined;

  return (
    <section aria-label="Filters" aria-busy={pending} className="mb-6 space-y-2.5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2.5">
        <form role="search" className="w-full md:w-52 md:flex-1 xl:max-w-80" onSubmit={(e) => { e.preventDefault(); go({ q: text.trim() || undefined }); }}>
          <input type="search" value={text} onChange={(e) => type(e.target.value)} aria-label="Search topics" placeholder="Search a topic" className="field bg-surface" />
        </form>
        <div role="group" aria-label="Short or full video" className="hidden gap-1.5 md:flex">
          {kinds.map((k) => (
            <button key={k.label} type="button" aria-pressed={query.kind === k.key} onClick={() => go({ kind: k.key })} className={pill(query.kind === k.key)}>
              {k.label} <span className="font-normal tabular-nums">{k.count}</span>
            </button>
          ))}
        </div>
        <div className="flex w-full gap-1.5 md:w-auto">
          <select aria-label="Day it was made" value={query.day ?? ""} onChange={(e) => go({ day: e.target.value || undefined })} className={`${list(Boolean(query.day))} md:hidden`}>
            <option value="">All days</option>
            {strangeDay && <option value={strangeDay}>{dayName(strangeDay)} (0)</option>}
            {tab.days.map((d) => <option key={d.day} value={d.day}>{d.day === today ? "Today" : dayName(d.day)} ({d.count})</option>)}
          </select>
          <select aria-label="Short or full video" value={query.kind ?? ""} onChange={(e) => go({ kind: e.target.value || undefined })} className={`${list(Boolean(query.kind))} md:hidden`}>
            {kinds.map((k) => <option key={k.label} value={k.key ?? ""}>{k.label}{k.key ? ` (${k.count})` : ""}</option>)}
          </select>
          {query.show === "waiting" && (
            <select aria-label="Language still to post" value={query.left ?? ""} onChange={(e) => go({ left: e.target.value || undefined })} className={list(Boolean(query.left))}>
              <option value="">Language</option>
              <option value="ne">नेपाली still to post ({tab.left.ne})</option>
              <option value="en">English still to post ({tab.left.en})</option>
            </select>
          )}
        </div>
      </div>

      <div role="group" aria-label="Day it was made" className="hidden flex-wrap items-center gap-1.5 md:flex">
        <button type="button" aria-pressed={!query.day} onClick={() => go({ day: undefined })} className={pill(!query.day)}>
          All days <span className="font-normal tabular-nums">{tab.total}</span>
        </button>
        {newest.map((d) => (
          <button key={d.day} type="button" aria-pressed={query.day === d.day} onClick={() => go({ day: d.day })} className={pill(query.day === d.day)}>
            {d.day === today ? "Today" : dayName(d.day)} <span className="font-normal tabular-nums">{d.count}</span>
          </button>
        ))}
        {strangeDay && <span className={pill(true)}>{dayName(strangeDay)} <span className="font-normal">0</span></span>}
        {older.length > 0 && (
          <select aria-label="Older days" value={olderDay ?? ""} onChange={(e) => go({ day: e.target.value || undefined })} className={list(Boolean(olderDay))}>
            <option value="">Older days ({older.reduce((n, d) => n + d.count, 0)})</option>
            {older.map((d) => <option key={d.day} value={d.day}>{dayName(d.day)} ({d.count})</option>)}
          </select>
        )}
      </div>

      {filtered && (
        <div role="status" className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl bg-brand-tint px-3.5 py-2">
          <p className="min-w-0 flex-1">
            <b>{shown === 0 ? "No topic fits these filters." : `${shown} of ${tab.total} ${tab.total === 1 ? "topic" : "topics"} shown.`}</b>{" "}
            {hidden > 0 && <span className="text-fg2">{hidden} hidden by your filters.</span>}
          </p>
          <button type="button" className="btn btn-sm" onClick={() => { setText(""); go({ q: undefined, day: undefined, kind: undefined, left: undefined }); }}>
            <IconDismiss className="h-4 w-4" /> Show all {tab.total}
          </button>
        </div>
      )}
    </section>
  );
}
