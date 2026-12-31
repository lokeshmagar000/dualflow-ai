import Link from "next/link";
import { api, type PlatformCheck, type ReadyPage as ReadyData, type ReadyStory, type ReadyVariant } from "@/lib/api";
import { clockText, dayKey, lengthText, longDay, shortDay } from "@/lib/nepal-time";
import { ApiError, EmptyState, LangBadge, nepaliFirst, Notice, PageHeader, Tabs } from "@/components/ui";
import { LanguageLanes, TextLine, TopicCard, VideoPreview } from "@/components/ReadyTopic";
import { ReadyFilters } from "@/components/ReadyFilters";
import { readyHref, type ReadyQuery } from "@/lib/ready-query";
import { nepalTime } from "@/components/UploadStatus";
import { DeleteStoryButton } from "@/components/DeleteStoryButton";
import { ActionButton } from "@/components/ActionButton";
import { IconCheck, IconChevronLeft, IconChevronRight, IconDownload, IconOpen, IconUpload } from "@/components/icons";
import { saveResult, setUploaded, uploadAll } from "./actions";
import { UploadButtons } from "@/components/UploadButtons";
import { MyPictures } from "@/components/MyPictures";
import { ShortsPinnedComment } from "@/components/SeriesControls";
import { descriptionText, LONG_LINK_PLACEHOLDER, MIN_VIDEOS, pinnedComment } from "@dualflow/shared";

/**
 * Ready to upload: every finished topic, one short line each, grouped by the day it was made.
 * Open a topic to get one lane per language: the picture (press Play), the texts to copy, and the
 * downloads. Upload it yourself, then press "Mark as uploaded".
 * The filters only hide topics on the screen, and the page always says how many are hidden.
 */
const TABS = [
  { key: "waiting", label: "Waiting" },
  { key: "uploaded", label: "Uploaded" },
  { key: "all", label: "All" },
] as const;

/** Joining a big clip that came in pieces can take a while (My pictures). */
export const maxDuration = 60;

/** Finished videos you never mark are deleted after 30 days (worker: cleanup.ts). Warn in the last week. */
const KEEP_DAYS = 30;
const WARN_DAYS = 7;

type Search = { show?: string; page?: string; open?: string; day?: string; kind?: string; left?: string; q?: string };

export default async function ReadyPage({ searchParams }: { searchParams: Promise<Search> }) {
  // open=<story id>: the "Open" links on Home open that topic, on whatever page it is.
  const { show: rawShow, page: rawPage, open: wanted, day, kind, left, q } = await searchParams;
  const show = TABS.some((t) => t.key === rawShow) ? rawShow! : "waiting";
  const query: ReadyQuery = { show, day, kind, left, q: q?.trim() || undefined };
  const filtered = Boolean(query.day || query.kind || query.left || query.q);
  let data: ReadyData;
  let canUpload = false; // true when at least one channel is connected (Channels page)
  const platformsByLang: Record<string, string[]> = {}; // connected platforms per language (for "Choose platforms")
  try {
    // Only 10 stories at a time (one "page"), so the page loads fast.
    const [ready, connect] = await Promise.all([
      api<ReadyData>(`/ready?${apiQuery(query, rawPage, wanted)}`),
      api<{ channels?: { connected: boolean; platform?: string; language?: string }[] }>("/connect").catch(() => null),
    ]);
    data = ready;
    canUpload = Boolean(connect?.channels?.some((c) => c.connected));
    for (const c of connect?.channels ?? []) {
      if (!c.connected || !c.platform || !c.language) continue;
      (platformsByLang[c.language] ??= []).push(c.platform);
    }
  } catch (e) {
    return (<><PageHeader title="Ready to upload" /><ApiError error={e} /></>);
  }
  // If the API server still runs the older version (it answers with a plain list),
  // show the list anyway instead of crashing, plus a note on how to update it.
  const oldApi = Array.isArray(data);
  if (oldApi) {
    const list = data as unknown as ReadyData["stories"];
    data = { stories: list, total: list.length, page: 1, pageSize: Math.max(1, list.length), videoCount: 0 };
  }
  const stories = Array.isArray(data?.stories) ? data.stories : [];
  const total = data.total ?? stories.length;
  const pageSize = data.pageSize || 10;
  const videoCount = data.videoCount ?? 0;
  const pages = Math.max(1, Math.ceil(total / pageSize));

  const page = data.page ?? 1;
  const tab = data.tab ?? { total, days: [], short: 0, full: 0, left: { ne: 0, en: 0 } };

  // Everything starts closed, so you see all topics at once. Only one topic on the page = it is open.
  const openId = stories.some((s) => s.id === wanted) ? wanted : stories.length === 1 ? stories[0]!.id : undefined;
  const videos = videoCount || stories.reduce((n, s) => n + (s.variants ?? []).filter((v) => v.outputKey).length, 0);

  return (
    <>
      <PageHeader
        title="Ready to upload"
        subtitle={tab.total > 0
          ? `${count(tab.total, "topic")}, ${count(videos, "video")}`
          : undefined}
        // These two are about the whole tab, so they step aside while a filter is on.
        actions={videoCount > 0 && !filtered ? (
          <>
            {canUpload && show === "waiting" && (
              <ActionButton action={uploadAll} label={<><IconUpload className="h-4 w-4" /> Upload all to my channels</>}
                pendingLabel="Adding…" className="btn btn-sm max-md:min-h-10" showOk align="end" />
            )}
            {/* A plain link: the browser shows the download progress. */}
            <a href={`/download/all?show=${show}`} className="btn btn-sm max-md:min-h-10" title="A Nepali and an English folder: each video with its thumbnail, subtitles and text file. A big zip takes a few minutes.">
              <IconDownload className="h-4 w-4" /> Download all ({videoCount})
            </a>
          </>
        ) : undefined}
      />

      {show === "uploaded" && data.learned && <Learned learned={data.learned} />}

      {!canUpload && stories.length > 0 && (
        <Notice tone="info" title="Want an Upload button here?">
          Connect your channels once on <Link href="/channels" className="underline">Channels</Link>. Then each video gets an
          <b> Upload to channels</b> button, and Auto upload can post them by itself.
        </Notice>
      )}

      {oldApi && (
        <Notice tone="warn" title="The API server runs an older version">
          Delete and Download all do not work yet. On Render open <b>dualflow-api</b>, press <b>Manual Deploy</b>, then
          <b> Deploy latest commit</b>. Or turn on one server mode (see Settings).
        </Notice>
      )}

      <Tabs label="Show" items={TABS.map((t) => ({ href: `/ready?show=${t.key}`, label: t.label, active: show === t.key, count: show === t.key ? tab.total : undefined }))} />

      {tab.total > 0 && data.tab && (
        <ReadyFilters query={query} tab={data.tab} shown={total} today={dayKey(new Date())} />
      )}

      {stories.length === 0 && !filtered && (
        <EmptyState title={show === "waiting" ? "Nothing waiting for upload" : "No videos here yet"}
          action={show === "waiting" ? <Link href="/ideas" className="btn">Make a video now</Link> : undefined}>
          {show === "waiting"
            ? "New videos are ready by 3 AM every night (Nepal time). You can also press Generate now on Ideas & auto mode."
            : "Videos show here once they are finished."}
        </EmptyState>
      )}

      {/* One group per day: the date stands beside its topics on wide screens and above them on small ones. */}
      <div className="space-y-6 xl:space-y-5">
        {byDay(stories).map(({ day, list }) => (
          <section key={day} aria-label={longDay(list[0]!.createdAt)} className="xl:grid xl:grid-cols-[92px_minmax(0,1fr)] xl:gap-x-5">
            <DayTitle day={day} iso={list[0]!.createdAt} topics={(!filtered && tab.days.find((d) => d.day === day)?.count) || list.length} />
            <div className="space-y-2.5">
              {list.map((s) => <Topic key={s.id} s={s} startOpen={s.id === openId} canUpload={canUpload} platformsByLang={platformsByLang} />)}
            </div>
          </section>
        ))}
      </div>

      {/* Page buttons: only shown when there are more than 10 stories. */}
      {pages > 1 && (
        <nav aria-label="Pages" className="mt-6 flex items-center justify-center gap-3">
          {page > 1 && <Link href={readyHref({ ...query, page: page - 1 })} className="btn"><IconChevronLeft className="h-4 w-4" /> Newer</Link>}
          <span className="text-fg3">Topics {(page - 1) * pageSize + 1} to {Math.min(page * pageSize, total)} of {total}</span>
          {page < pages && <Link href={readyHref({ ...query, page: page + 1 })} className="btn">Older <IconChevronRight className="h-4 w-4" /></Link>}
        </nav>
      )}

      <p className="mt-6 text-[13px] text-fg3">
        Files are deleted 7 days after both languages are marked as uploaded, or 30 days after they were made. The story text stays.
      </p>
    </>
  );
}

/** The question for the API: the tab, the filters and the page (or the topic that should be open). */
function apiQuery(query: ReadyQuery, page: string | undefined, open: string | undefined): string {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries({ ...query, page, open })) if (typeof v === "string" && v) p.set(k, v);
  return p.toString();
}

const count = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** The day of a group: "Today, Saturday 26 December" on small screens, a calendar-like date beside the topics on wide ones. */
function DayTitle({ day, iso, topics }: { day: string; iso: string; topics: number }) {
  const today = day === dayKey(new Date());
  const [weekday, date, month] = shortDay(iso).split(" ");
  return (
    <>
      <h2 className="mb-2.5 flex flex-wrap items-baseline justify-between gap-x-3 xl:hidden">
        <span className="display text-[23px] leading-7">{today ? "Today, " : ""}{longDay(iso)}</span>
        <span className="text-[13px] text-fg3">{count(topics, "topic")}</span>
      </h2>
      {/* The same day for the eyes only: screen readers get the heading of the section. */}
      <div aria-hidden className="hidden self-start pt-2 xl:sticky xl:top-6 xl:block">
        <p className="display text-[46px] leading-[42px]">{date}</p>
        <p className="mt-1 font-semibold">{month}, {weekday}</p>
        <p className="text-[13px] text-fg3">{today ? <span className="font-semibold text-ok">Today</span> : count(topics, "topic")}</p>
      </div>
    </>
  );
}

/** The stories are already newest first; this only puts the ones of the same Nepal day together. */
function byDay(stories: ReadyStory[]): { day: string; list: ReadyStory[] }[] {
  const out: { day: string; list: ReadyStory[] }[] = [];
  for (const s of stories) {
    const day = dayKey(s.createdAt);
    const last = out[out.length - 1];
    if (last?.day === day) last.list.push(s);
    else out.push({ day, list: [s] });
  }
  return out;
}

/** The direct R2 address of the picture when there is one (fast); otherwise through the dashboard. */
function pictureOf(v: ReadyVariant): string | undefined {
  return v.thumbnailUrl ?? (v.outputKey && (v.thumbnails?.length ?? 0) > 0 ? `/download/${v.id}/thumbnail?inline=1` : undefined);
}

/** "7:30 AM", with the day in front when it is not the day the video was made ("Sun 27 Dec, 7:30 AM"). */
function postAtText(postAt: string, madeAt: string): string {
  return dayKey(postAt) === dayKey(madeAt) ? clockText(postAt) : `${shortDay(postAt)}, ${clockText(postAt)}`;
}

/** Whole days until the files of this topic are deleted; null = more than a week, or already uploaded. */
function daysLeft(s: ReadyStory): number | null {
  if (!s.variants.some((v) => v.outputKey && !v.manualUploadedAt)) return null;
  const left = Math.ceil((Date.parse(s.createdAt) + KEEP_DAYS * 864e5 - Date.now()) / 864e5);
  return left <= WARN_DAYS ? Math.max(0, left) : null;
}

/** One topic: its line, and (when open) the notes, one lane per language and "My pictures". */
function Topic({ s, startOpen, canUpload, platformsByLang }: { s: ReadyStory; startOpen: boolean; canUpload: boolean; platformsByLang: Record<string, string[]> }) {
  const title = s.topic?.title ?? "Untitled";
  const wide = s.format === "LONG";
  const variants = nepaliFirst(s.variants);
  const clips = Math.max(0, ...variants.map((v) => v.clips?.length ?? 0));
  const seconds = variants.find((v) => v.durationSec != null)?.durationSec;
  const name = { ne: "नेपाली", en: "English" };
  const files = variants.filter((v) => v.outputKey);
  const left = daysLeft(s);
  return (
    <TopicCard
      title={title}
      titleNe={variants.find((v) => v.language === "ne")?.title ?? undefined}
      startOpen={startOpen}
      meta={
        <>
          <span className={`badge ${wide ? "bg-ink text-on-ink" : "bg-subtle2 text-fg2"}`}>{wide ? "Full video" : "Short"}{seconds ? `, ${lengthText(seconds)}` : ""}</span>
          {s.politics && <span className="badge bg-[#C8102E] text-white">{s.politics.series}</span>}
          {s.series && <span className="badge" style={{ background: s.series.color, color: s.series.ink }}>{s.series.label}</span>}
          {(s.politics || s.personNote) && <span className="badge bg-warn-tint text-warn">Check before you post</span>}
          {left !== null && <span className="badge bg-bad-tint text-bad">{left === 0 ? "Files are deleted today" : `Files are deleted in ${count(left, "day")}`}</span>}
          <span className="text-[13px]">Made {clockText(s.createdAt)}{clips > 0 && `, with ${count(clips, "short")} in each language`}</span>
        </>
      }
      details={
        <span className="text-[13px]">
          {s.politics ? "Nepal News & Politics" : s.topic?.source === "DIRECTOR" ? "Topic picked by AI" : "Your idea"}. <Link href={`/content/${s.id}`} className="link">Script and voice</Link>
        </span>
      }
      pictures={variants.map((v) => {
        const src = pictureOf(v);
        const shape = `${wide ? "w-[84px] aspect-video" : "w-[38px] aspect-[9/16]"} rounded-md bg-subtle2 ${v.language === "en" ? "max-sm:hidden" : ""}`;
        // eslint-disable-next-line @next/next/no-img-element
        return src ? <img key={v.id} src={src} alt="" loading="lazy" className={`${shape} object-cover`} /> : <span key={v.id} className={shape} />;
      })}
      times={variants.map((v) => (
        <span key={v.id} className="flex items-center gap-1.5 text-[13px]">
          <LangBadge lang={v.language} />
          {v.manualUploadedAt ? <span className="font-semibold text-ok">Uploaded ✓</span>
            : !v.outputKey ? <span className="text-fg3">{s.heldNote ? "held back" : "file deleted"}</span>
              : v.postAt && <span className="font-semibold text-gold">Post {postAtText(v.postAt, s.createdAt)}</span>}
        </span>
      ))}
      download={files.length > 0 && (
        // Only THIS topic: its Nepali + English video, thumbnails, subtitles and text files.
        <div className="flex-1 md:flex-none">
          <a href={`/download/all?story=${s.id}`} className="btn btn-primary btn-sm w-full max-md:min-h-10" title="One .zip with only this topic: its videos, thumbnails, subtitles and text files">
            <IconDownload className="h-4 w-4" /> Download this topic
          </a>
          <p className="mt-1 text-center text-xs text-fg3">
            {files.length === 1 ? `Only the ${files[0]!.language === "ne" ? "Nepali" : "English"} video, in one .zip` : "नेपाली + English in one .zip"}
          </p>
        </div>
      )}
      remove={<DeleteStoryButton storyId={s.id} title={title} small />}
    >
      {/* FULL VIDEO V2: too few real photos of the person this video is about. */}
      {s.personNote && (
        <div className="border-t border-stroke bg-warn-tint px-4 py-3 text-sm font-semibold text-warn sm:px-5">{s.personNote}</div>
      )}
      {/* VIDEO CHECK: the AI held one language back; this says why. */}
      {s.heldNote && (
        <div className="border-t border-stroke bg-warn-tint px-4 py-3 text-sm font-semibold text-warn sm:px-5">{s.heldNote}</div>
      )}
      {/* Politics / news: check the sources before you post. The robot never uploads these. */}
      {s.politics && (
        <div className="border-t border-stroke bg-warn-tint px-4 py-3 text-sm sm:px-5">
          <p className="font-semibold text-warn">Check before you post: this is a news / politics video</p>
          <p className="mt-0.5 text-fg2">Watch it once and open the sources. Auto upload never posts these by itself; it waits for you.</p>
          {s.politics.sources.length > 0 ? (
            <ul className="mt-2 space-y-0.5">
              {s.politics.sources.map((src) => (
                <li key={src.url} className="truncate">
                  <a href={src.url} target="_blank" rel="noopener noreferrer" className="link">{src.name}</a>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-1 text-bad">No sources were saved. Do not post it until you have checked the facts yourself.</p>
          )}
        </div>
      )}
      <LanguageLanes
        sideBySide={!wide}
        lanes={variants.map((v) => ({
          lang: v.language,
          done: Boolean(v.manualUploadedAt),
          label: `${name[v.language]}${v.manualUploadedAt ? " ✓" : v.postAt ? `, ${postAtText(v.postAt, s.createdAt)}` : ""}`,
          content: <VideoLane v={v} canUpload={canUpload} platforms={platformsByLang[v.language] ?? []} wide={wide} madeAt={s.createdAt} />,
        }))}
      />
      <MyPictures id={s.id} pictures={s.myPictures ?? []} />
    </TopicCard>
  );
}

/** One language of a topic on one line: picture | texts to copy | downloads and buttons. (Phones: under each other.) */
function VideoLane({ v, canUpload, platforms, wide, madeAt }: { v: ReadyVariant; canUpload: boolean; platforms: string[]; wide: boolean; madeAt: string }) {
  // SIMPLE COPY (owner ask 2026-12-11): only 3 boxes, one Copy button each, for every platform:
  //   1. Title   2. Description + hashtags (one text, never the title)   3. Pinned comment
  // Description = short text + question, then ONE "Sources: A, B" line (names only, no links: Facebook's free
  // plan refuses URLs; 2026-12-13), then the hashtags. Older API / SOURCE_LINKS=on: the old licence credit line.
  const descriptionAndTags = descriptionText({ title: v.title, description: v.description, hashtags: v.hashtags ?? [] }, { language: v.language, format: wide ? "LONG" : "SHORT", sourcesLine: v.sourcesLine });
  const hasVideo = Boolean(v.outputKey);
  const poster = pictureOf(v);
  const hasThumb = hasVideo && (v.thumbnails?.length ?? 0) > 0;
  const langName = v.language === "ne" ? "Nepali" : "English";

  return (
    <div className={`h-full px-3.5 py-4 sm:px-5 ${v.manualUploadedAt ? "bg-ok-tint" : ""}`}>
      <div className={`grid gap-x-4 gap-y-3.5 ${wide ? "md:grid-cols-[208px_minmax(0,1fr)]" : "grid-cols-[104px_minmax(0,1fr)]"}`}>
        <div className="self-start md:row-span-3">
          {hasVideo ? (
            <VideoPreview src={`/download/${v.id}/video?inline=1`} poster={poster} wide={wide}
              label={`the ${langName} video`} length={v.durationSec != null ? lengthText(v.durationSec) : undefined} />
          ) : (
            <div className={`flex ${wide ? "aspect-video" : "aspect-[9/16]"} w-full items-center justify-center rounded-xl bg-subtle p-3 text-center text-[13px] text-fg3`}>
              Video file deleted to save storage
            </div>
          )}
        </div>

        {/* Downloads: the video first, then its small files. Beside the picture on phones, under the texts on big screens. */}
        <div className="flex flex-col gap-1.5 md:order-3 md:col-start-2 md:flex-row md:flex-wrap">
          {hasVideo && <a href={`/download/${v.id}/video`} className={FILE}><IconDownload className="h-4 w-4" /> Video</a>}
          {hasThumb && (
            <a href={`/download/${v.id}/thumbnail`} className={FILE} title={wide ? "1280x720 (16:9) for the full YouTube video" : "1080x1920 (9:16) for Shorts, Reels and TikTok"}>
              <IconDownload className="h-4 w-4" /> Thumbnail
            </a>
          )}
          {hasVideo && (v.subtitles?.length ?? 0) > 0 && (
            <a href={`/download/${v.id}/srt`} className={FILE}><IconDownload className="h-4 w-4" /> Subtitles</a>
          )}
          {/* The ONE text file: Title, Description, Hashtags, Sources (same as in the zip). */}
          <a href={`/download/${v.id}/text`} className={FILE} title="One .txt: Title, Description, Hashtags, Sources"><IconDownload className="h-4 w-4" /> Text file</a>
          {hasThumb && (
            <a href={`/download/${v.id}/thumbnail?inline=1`} target="_blank" rel="noreferrer" aria-label={`Open the ${langName} thumbnail full size`} title="Open the thumbnail full size"
              className="btn btn-subtle btn-sm w-8 px-0 max-md:hidden">
              <IconOpen className="h-4 w-4 text-fg3" />
            </a>
          )}
        </div>

        <div className={`min-w-0 md:order-2 md:col-start-2 ${wide ? "" : "max-md:col-span-2"}`}>
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <LangBadge lang={v.language} />
            {v.postAt && !v.manualUploadedAt && (
              // The best time for this channel (packages/shared/src/growth.ts), in Nepal time.
              <span className="badge bg-gold-tint text-gold" title="The best time for this channel, Nepal time">
                Post at {postAtText(v.postAt, madeAt)}
              </span>
            )}
            {v.facebook && <CheckScore name="Facebook" check={v.facebook} />}
            {v.youtube && <CheckScore name="YouTube" check={v.youtube} />}
          </div>
          <div>
            <TextLine label="Title" text={v.title ?? ""} lang={v.language} big />
            <TextLine label="Description + hashtags" text={descriptionAndTags} lang={v.language} more="Show all text, sources and hashtags" />
            {v.pinnedComment && (
              <TextLine label="Pinned comment (post it, then pin it)" text={v.pinnedComment} lang={v.language}
                note={v.playlist ? <>Playlist: <span lang={v.language}>{v.playlist}</span></> : undefined} />
            )}
          </div>
        </div>

        <div className={`flex flex-col gap-2 md:order-4 md:col-start-2 md:flex-row md:flex-wrap md:items-end md:justify-between md:border-t md:border-stroke md:pt-3 ${wide ? "" : "max-md:col-span-2"}`}>
          {hasVideo && canUpload && (
            // "Choose platforms" + the Upload button (TikTok ticked = its upload window first).
            <UploadButtons variantId={v.id} platforms={platforms} small />
          )}
          {v.manualUploadedAt ? (
            <ActionButton action={setUploaded} fields={{ variantId: v.id, uploaded: "false" }} full
              label={<><IconCheck className="h-4 w-4 shrink-0 text-ok" /><span className="whitespace-normal">Uploaded {nepalTime(v.manualUploadedAt)}. Undo</span></>}
              pendingLabel="Saving…" className="btn btn-subtle btn-sm" />
          ) : (
            <ActionButton action={setUploaded} fields={{ variantId: v.id, uploaded: "true" }} full
              label={<><IconCheck className="h-4 w-4 shrink-0" /> Mark {langName} as uploaded</>} pendingLabel="Saving…" className="btn btn-ok btn-sm max-md:min-h-11" />
          )}
        </div>
      </div>

      {hasVideo && (v.clips?.length ?? 0) > 0 && <Shorts v={v} langName={langName} />}

      {v.manualUploadedAt && !wide && v.results && <ResultForms v={v} />}

      {(v.publications?.length ?? 0) > 0 && <SentTo pubs={v.publications!} />}
    </div>
  );
}

/** A small file button; a little taller on phones, so it is easy to tap. */
const FILE = "btn btn-sm max-md:min-h-[42px] max-md:justify-start";

/** Full video: the 2-3 shorts cut from it (tall 9:16), each with a preview and a download button. */
function Shorts({ v, langName }: { v: ReadyVariant; langName: string }) {
  return (
    <div className="mt-5 border-t border-stroke pt-4">
      <p className="mb-3 font-semibold">{v.clips!.length} {langName} {v.clips!.length === 1 ? "short" : "shorts"} cut from this video</p>
      <ul className="flex flex-wrap gap-4">
        {v.clips!.map((c) => (
          <li key={c.n} className="w-[112px]">
            <VideoPreview src={`/download/${v.id}/clip?n=${c.n}&inline=1`} poster={c.hasThumb ? `/download/${v.id}/clipthumb?n=${c.n}&inline=1` : undefined}
              label={`${langName} short ${c.n}`} length={lengthText(c.durationSec)} />
            <p lang={v.language} className="mt-2 line-clamp-2 min-h-10 text-[13px] font-semibold leading-5" title={c.title}>{c.n}. {c.title}</p>
            <a href={`/download/${v.id}/clip?n=${c.n}`} className="btn btn-sm mt-1.5 w-full justify-center">
              <IconDownload className="h-4 w-4" /> Short {c.n}
            </a>
            {c.hasThumb && (
              <a href={`/download/${v.id}/clipthumb?n=${c.n}`} className="btn btn-sm mt-1.5 w-full justify-center" title="1080x1920 (9:16) thumbnail for this short">
                <IconDownload className="h-4 w-4" /> Thumbnail
              </a>
            )}
          </li>
        ))}
      </ul>
      <div className="mt-4 max-w-2xl">
        <p className="mb-1.5 text-[13px] text-fg3">
          Pinned comment for each short. On YouTube also set <b>Related video</b> to the full video, so viewers can jump to it.
        </p>
        <ShortsPinnedComment
          lang={v.language}
          placeholder={LONG_LINK_PLACEHOLDER[v.language]}
          template={pinnedComment({ language: v.language, question: v.commentQuestion, forShortOfLong: true, series: v.seriesLabel && v.playlist ? { label: v.seriesLabel, playlist: v.playlist } : null })}
        />
      </div>
    </div>
  );
}

/**
 * FACEBOOK CHECK and YOUTUBE CHECK: the text and the length before you post. Green when all is good; otherwise press it to
 * see what to fix. It finds faults, it does not promise views.
 */
function CheckScore({ name, check }: { name: string; check: PlatformCheck }) {
  const bad = check.items.filter((i) => !i.ok);
  const score = `${name} check ${check.score}/${check.total}`;
  if (bad.length === 0) return <span className="text-[13px] font-semibold text-ok">{score}</span>;
  return (
    <details className="open:basis-full">
      <summary className={`cursor-pointer list-none text-[13px] font-semibold hover:underline [&::-webkit-details-marker]:hidden ${check.score === check.total ? "text-ok" : "text-warn"}`}>{score}, see why</summary>
      <ul className="mt-2 list-disc space-y-1 rounded-xl bg-warn-tint py-2.5 pl-7 pr-3 text-[13px] text-fg2">
        {bad.map((i) => (
          <li key={i.key}>
            <b>{i.label}</b>: <span className="break-words">{i.note}{i.paused ? " (does not count: our own videos did better without it)" : ""}</span>
          </li>
        ))}
      </ul>
    </details>
  );
}

const RESULT_FIELDS = [
  { platform: "youtube", name: "YouTube", typed: "Stayed to watch %" },
  { platform: "facebook", name: "Facebook", typed: "Average watch time (s)" },
] as const;

/** LEARNING: about 7 days after posting, type in two numbers per platform. */
function ResultForms({ v }: { v: ReadyVariant }) {
  const input = "min-h-9 rounded-lg border border-stroke bg-transparent px-2 text-sm";
  return (
    <details className="mt-4 border-t border-stroke pt-3" open={false}>
      <summary className="cursor-pointer text-sm font-semibold">Numbers after 7 days{v.results?.length ? ` (${v.results.length} of 2 saved)` : ""}</summary>
      <div className="mt-3 space-y-3">
        {RESULT_FIELDS.map((f) => {
          const old = v.results?.find((r) => r.platform === f.platform);
          return (
            <ActionButton key={f.platform} action={saveResult} fields={{ variantId: v.id, platform: f.platform }} label="Save numbers" pendingLabel="Saving…" className="btn btn-sm" showOk>
              <span className="w-20 text-sm font-semibold">{f.name}</span>
              <input name="views" required inputMode="numeric" defaultValue={old?.views} placeholder="Views" aria-label={`${f.name} views`} className={`${input} w-24`} />
              <input name="typed" required inputMode="decimal" defaultValue={old?.typed} placeholder={f.typed} aria-label={`${f.name}: ${f.typed}`} title={f.typed} className={`${input} w-44`} />
            </ActionButton>
          );
        })}
      </div>
    </details>
  );
}

/** What the numbers say so far, on the Uploaded tab. */
function Learned({ learned }: { learned: NonNullable<ReadyData["learned"]> }) {
  return (
    <details className="mb-4 rounded-xl border border-stroke px-4 py-3">
      <summary className="cursor-pointer text-sm font-semibold">What our videos taught us</summary>
      <p className="mt-2 text-[13px] text-fg3">
        Videos with numbers: YouTube {learned.videos.youtube ?? 0}, Facebook {learned.videos.facebook ?? 0}. A platform needs {MIN_VIDEOS} before anything is said. These are hints, not proof.
      </p>
      {learned.lessons.length > 0 && <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">{learned.lessons.map((l) => <li key={l}>{l}</li>)}</ul>}
    </details>
  );
}

const PLATFORM: Record<string, string> = { YOUTUBE: "YouTube", FACEBOOK: "Facebook", INSTAGRAM: "Instagram", TIKTOK: "TikTok" };
const SENT: Record<string, { text: string; cls: string }> = {
  READY: { text: "waits for Approve", cls: "bg-subtle2 text-fg2" },
  SCHEDULED: { text: "in the queue", cls: "bg-info-tint text-info" },
  GENERATING: { text: "uploading…", cls: "bg-warn-tint text-warn" },
  PUBLISHED: { text: "uploaded ✓", cls: "bg-ok-tint text-ok" },
  FAILED: { text: "failed", cls: "bg-bad-tint text-bad" },
};

/** Where this video was sent: one chip per channel, a link when it is up, the reason when it failed. */
function SentTo({ pubs }: { pubs: NonNullable<ReadyVariant["publications"]> }) {
  return (
    <div className="mt-5 border-t border-stroke pt-4">
      <p className="mb-2 font-semibold">Sent to your channels</p>
      <ul className="space-y-1.5">
        {pubs.map((p, i) => {
          const s = SENT[p.status] ?? { text: p.status.toLowerCase(), cls: "bg-subtle2 text-fg2" };
          return (
            <li key={i} className="flex flex-wrap items-center gap-2 text-sm">
              <span className="font-semibold">{PLATFORM[p.channel.platform] ?? p.channel.platform}</span>
              <span className="text-fg3">{p.channel.name}</span>
              <span className={`badge ${s.cls}`}>{s.text}</span>
              {p.postUrl && <a href={p.postUrl} target="_blank" rel="noreferrer" className="text-brand-fg underline">open</a>}
              {p.error && <span className="w-full break-words text-xs text-fg3">{p.error}</span>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
