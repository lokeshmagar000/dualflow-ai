"use client";
/**
 * The moving parts of Ready to upload:
 *  - TopicCard: one topic = one line; press it to open the videos and texts.
 *  - LanguageLanes: Nepali and English beside or under each other; on phones one at a time, with a switch.
 *  - VideoPreview: the thumbnail with a Play button; the video loads only after you press Play.
 *  - TextLine: one text with ONE Copy button; long texts are cut to two lines until you open them.
 */
import { useId, useState } from "react";
import { CopyButton } from "./CopyButton";
import { IconChevronDown, IconPlay } from "./icons";

type TopicCardProps = {
  title: string;
  /** The Nepali title, shown only while closed (open, it stands in its lane). */
  titleNe?: string;
  /** Small line under the title (short or full, series, when it was made). */
  meta: React.ReactNode;
  /** Who picked the topic, and the link to the script and voice; shown only while open. */
  details: React.ReactNode;
  /** Shown only while closed: the small pictures, and the languages with their times. */
  pictures: React.ReactNode;
  times: React.ReactNode;
  /** Always there, open or closed: "Download this topic". */
  download: React.ReactNode;
  /** Shown only while open: Delete. */
  remove: React.ReactNode;
  /** Open from the start (you came from Home, or it is the only topic). */
  startOpen: boolean;
  children: React.ReactNode;
};

export function TopicCard({ title, titleNe, meta, details, pictures, times, download, remove, startOpen, children }: TopicCardProps) {
  // null = you did not touch it yet, so it follows startOpen.
  const [choice, setChoice] = useState<boolean | null>(null);
  const open = choice ?? startOpen;
  const body = useId();
  return (
    <section className={`card overflow-hidden ${open ? "border-stroke-strong" : ""}`}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3 p-3 sm:px-4">
        {!open && <div className="flex shrink-0 gap-1.5 self-start md:self-center">{pictures}</div>}
        <div className="min-w-0 flex-1 md:min-w-[200px]">
          <h3 className="text-base font-semibold leading-[22px]">
            <button type="button" aria-expanded={open} aria-controls={body} onClick={() => setChoice(!open)} className="text-left hover:underline">
              {title}
            </button>
          </h3>
          {!open && titleNe && <p lang="ne" className="mt-0.5 line-clamp-1 text-fg2">{titleNe}</p>}
          <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1.5 text-fg3">
            {meta}{open && details}
            {!open && <span className="flex flex-wrap gap-x-3.5 gap-y-1.5 max-xl:basis-full xl:ml-2">{times}</span>}
          </div>
        </div>
        {/* On phones the arrow stays next to the title and the buttons get their own line. */}
        <button type="button" aria-expanded={open} aria-controls={body} aria-label={open ? "Close topic" : "Open topic"} onClick={() => setChoice(!open)}
          className="btn btn-sm w-9 shrink-0 self-start px-0 max-md:min-h-10 max-md:w-10 md:order-last">
          <IconChevronDown className={`h-5 w-5 transition-transform ${open ? "rotate-180" : ""}`} />
        </button>
        <div className="flex w-full items-start gap-2 md:w-auto md:self-start">
          {open && remove}
          {download}
        </div>
      </div>
      <div id={body} hidden={!open}>{children}</div>
    </section>
  );
}

type Lane = { lang: "ne" | "en"; label: string; done: boolean; content: React.ReactNode };

/** sideBySide: on wide screens the two languages stand beside each other (shorts; a full video needs the width). */
export function LanguageLanes({ lanes, sideBySide = false }: { lanes: Lane[]; sideBySide?: boolean }) {
  const [lang, setLang] = useState<Lane["lang"] | undefined>((lanes.find((l) => !l.done) ?? lanes[0])?.lang); // phones: start with the one still to post
  const on = { ne: "bg-ne-tint text-ne", en: "bg-en-tint text-en" };
  return (
    <>
      {lanes.length > 1 && (
        <div role="group" aria-label="Language" className="mx-3.5 mb-3.5 flex gap-1 rounded-xl border border-stroke bg-subtle p-1 md:hidden">
          {lanes.map((l) => (
            <button key={l.lang} type="button" aria-pressed={lang === l.lang} onClick={() => setLang(l.lang)}
              className={`h-11 flex-1 rounded-[9px] text-[15px] font-semibold ${lang === l.lang ? on[l.lang] : "text-fg2"}`}>
              {l.label}
            </button>
          ))}
        </div>
      )}
      <div className={sideBySide && lanes.length > 1 ? "xl:grid xl:grid-cols-2 xl:divide-x xl:divide-stroke" : ""}>
        {lanes.map((l) => (
          // Both are always in the page, so nothing you opened or typed is lost when you switch.
          <div key={l.lang} className={`min-w-0 border-t border-stroke md:block ${lang === l.lang ? "" : "hidden"}`}>{l.content}</div>
        ))}
      </div>
    </>
  );
}

export function VideoPreview({ src, poster, label, length, wide = false }: { src: string; poster?: string; label: string; length?: string; wide?: boolean }) {
  const [playing, setPlaying] = useState(false);
  const shape = `${wide ? "aspect-video" : "aspect-[9/16]"} w-full rounded-xl bg-[#1a1f2b]`;
  if (playing) return <video controls autoPlay playsInline src={src} poster={poster} className={`${shape} object-contain`} />;
  return (
    <button type="button" onClick={() => setPlaying(true)} aria-label={`Play ${label}`} className={`group relative block overflow-hidden ${shape}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {poster && <img src={poster} alt="" loading="lazy" className="h-full w-full object-cover" />}
      <span className="absolute right-1.5 top-1.5 flex h-6 items-center gap-0.5 rounded-full bg-[#080b12]/80 pl-1.5 pr-2 text-xs font-semibold text-white group-hover:bg-[#080b12]">
        <IconPlay className="h-3.5 w-3.5" /> {length ?? "Play"}
      </span>
    </button>
  );
}

export function TextLine({ label, text, lang, big = false, more = "Show all text", note }: { label: string; text: string; lang: string; big?: boolean; more?: string; note?: React.ReactNode }) {
  const [all, setAll] = useState(false);
  // Long, or with its own line breaks (sources, hashtags): show two lines and a "Show all" link.
  const long = !big && (text.length > 130 || text.trim().includes("\n"));
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3.5 border-t border-stroke py-2.5 first:border-t-0 first:pt-0">
      <div className="min-w-0">
        <p className="text-[13px] leading-[18px] text-fg3">{label}</p>
        <p lang={lang} className={`mt-0.5 break-words ${big ? "text-[15px] font-semibold leading-[22px]" : "leading-[21px] text-fg2"} ${long && !all ? "line-clamp-2" : "whitespace-pre-line"}`}>
          {text || "Not written"}
        </p>
        {long && (
          <button type="button" aria-expanded={all} onClick={() => setAll(!all)} className="mt-1 text-left text-[13px] font-semibold text-en hover:underline">
            {all ? "Show less" : more}
          </button>
        )}
        {note && <p className="mt-1 text-[13px] leading-[18px] text-fg3">{note}</p>}
      </div>
      {text && <CopyButton text={text} />}
    </div>
  );
}
