import Link from "next/link";
import { api, type ReadyPage as ReadyData, type ReadyStory, type ReadyVariant } from "@/lib/api";
import { clockText, dayKey, lengthText, longDay, shortDay } from "@/lib/nepal-time";
import { ApiError, EmptyState, GroupTitle, LangBadge, nepaliFirst, Notice, PageHeader, Tabs } from "@/components/ui";
import { LanguageLanes, TextLine, TopicCard, VideoPreview } from "@/components/ReadyTopic";
import { nepalTime } from "@/components/UploadStatus";
import { DeleteStoryButton } from "@/components/DeleteStoryButton";
import { ActionButton } from "@/components/ActionButton";
import { IconCheck, IconChevronLeft, IconChevronRight, IconDownload, IconOpen, IconUpload } from "@/components/icons";
import { setUploaded, uploadAll } from "./actions";
import { UploadButtons } from "@/components/UploadButtons";
import { MyPictures } from "@/components/MyPictures";
import { ShortsPinnedComment } from "@/components/GrowthControls";
import { descriptionText, LONG_LINK_PLACEHOLDER, pinnedComment } from "@dualflow/shared";

/**
 * Ready to upload: every finished topic, grouped by the day it was made.
 * One topic is open, the rest are one line each. An open topic has one lane per language:
 * the picture (press Play), the texts to copy, and the downloads. Upload it yourself,
 * then press "Mark as uploaded".
 */
const TABS = [
  { key: "waiting", label: "Waiting" },
  { key: "uploaded", label: "Uploaded" },
  { key: "all", label: "All" },
] as const;

/** Joining a big clip that came in pieces can take a while (My pictures). */
export const maxDuration = 60;

export default async function ReadyPage({ searchParams }: { searchParams: Promise<{ show?: string; page?: string; open?: string }> }) {
  // open=<story id>: the "Open" links on Home open that topic instead of the first one.
  const { show: rawShow, page: rawPage, open: wanted } = await searchParams;
  const show = TABS.some((t) => t.key === rawShow) ? rawShow! : "waiting";
  const page = Math.max(1, Number(rawPage) || 1);
  let data: ReadyData;
  let canUpload = false; // true when at least one channel is connected (Channels page)
  const platformsByLang: Record<string, string[]> = {}; // connected platforms per language (for "Choose platforms")
  try {
    // Only 10 stories at a time (one "page"), so the page loads fast.
    const [ready, connect] = await Promise.all([
      api<ReadyData>(`/ready?show=${show}&page=${page}`),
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

  const openId = stories.some((s) => s.id === wanted) ? wanted : stories[0]?.id;
  const videos = videoCount || stories.reduce((n, s) => n + (s.variants ?? []).filter((v) => v.outputKey).length, 0);

  return (
    <>
      <PageHeader
        title="Ready to upload"
        subtitle={total > 0
          ? `${total} ${total === 1 ? "topic" : "topics"}, ${videos} ${videos === 1 ? "video" : "videos"}.${show === "waiting" ? " Download, paste the text, then mark as uploaded." : ""}`
          : undefined}
        actions={videoCount > 0 ? (
          <>
            {canUpload && show === "waiting" && (
              <ActionButton action={uploadAll} label={<><IconUpload className="h-4 w-4" /> Upload all to my channels</>}
                pendingLabel="Adding…" className="btn" showOk align="end" />
            )}
            {/* A plain link: the browser shows the download progress. */}
            <a href={`/download/all?show=${show}`} className="btn btn-primary" title="A Nepali and an English folder: each video with its thumbnail, subtitles and text file. A big zip takes a few minutes.">
              <IconDownload className="h-4 w-4" /> Download all ({videoCount}) as .zip
            </a>
          </>
        ) : undefined}
      />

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

      <Tabs label="Show" items={TABS.map((t) => ({ href: `/ready?show=${t.key}`, label: t.label, active: show === t.key, count: show === t.key ? total : undefined }))} />

      {stories.length === 0 && (
        <EmptyState title={show === "waiting" ? "Nothing waiting for upload" : "No videos here yet"}
          action={show === "waiting" ? <Link href="/ideas" className="btn">Make a video now</Link> : undefined}>
          {show === "waiting"
            ? "New videos are ready by 3 AM every night (Nepal time). You can also press Generate now on Ideas & auto mode."
            : "Videos show here once they are finished."}
        </EmptyState>
      )}

      {byDay(stories).map(({ day, list }) => (
        <section key={day} className="mt-7">
          <GroupTitle>{day === dayKey(new Date()) ? "Today, " : ""}{longDay(list[0]!.createdAt)}</GroupTitle>
          <div className="space-y-3.5">
            {list.map((s) => <Topic key={s.id} s={s} startOpen={s.id === openId} canUpload={canUpload} platformsByLang={platformsByLang} />)}
          </div>
        </section>
      ))}

      {/* Page buttons: only shown when there are more than 10 stories. */}
      {pages > 1 && (
        <nav aria-label="Pages" className="mt-6 flex items-center justify-center gap-3">
          {page > 1 && <Link href={`/ready?show=${show}&page=${page - 1}`} className="btn"><IconChevronLeft className="h-4 w-4" /> Newer</Link>}
          <span className="text-fg3">Page {page} of {pages}</span>
          {page < pages && <Link href={`/ready?show=${show}&page=${page + 1}`} className="btn">Older <IconChevronRight className="h-4 w-4" /></Link>}
        </nav>
      )}

      <p className="mt-6 text-[13px] text-fg3">
        Files are deleted 7 days after both languages are marked as uploaded, or 30 days after they were made. The story text stays.
      </p>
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

/** One topic: its line, and (when open) the notes, one lane per language and "My pictures". */
function Topic({ s, startOpen, canUpload, platformsByLang }: { s: ReadyStory; startOpen: boolean; canUpload: boolean; platformsByLang: Record<string, string[]> }) {
  const title = s.topic?.title ?? "Untitled";
  const wide = s.format === "LONG";
  const variants = nepaliFirst(s.variants);
  const clips = Math.max(0, ...variants.map((v) => v.clips?.length ?? 0));
  const seconds = variants.find((v) => v.durationSec != null)?.durationSec;
  const name = { ne: "नेपाली", en: "English" };
  return (
    <TopicCard
      title={title}
      startOpen={startOpen}
      meta={
        <>
          {s.politics && <span className="rounded-md bg-[#C8102E] px-2 text-xs font-semibold leading-[22px] text-white">{s.politics.series}</span>}
          {s.series && <span className="rounded-md px-2 text-xs font-semibold leading-[22px]" style={{ background: s.series.color, color: s.series.ink }}>{s.series.label}</span>}
          {(s.politics || s.personNote) && <span className="badge bg-warn-tint text-warn">Check before you post</span>}
          <span>
            {wide && `Full video${seconds ? `, ${lengthText(seconds)}` : ""}${clips ? `, with ${clips} ${clips === 1 ? "short" : "shorts"} in each language` : ""}. `}
            Made at {clockText(s.createdAt)}, {s.politics ? "Nepal News & Politics" : s.topic?.source === "DIRECTOR" ? "topic picked by AI" : "your idea"}.
          </span>
        </>
      }
      details={<Link href={`/content/${s.id}`} className="link">Script and voice</Link>}
      pictures={variants.map((v) => {
        const src = pictureOf(v);
        const shape = `${wide ? "w-[84px] aspect-video sm:w-28" : "w-[44px] aspect-[9/16] sm:w-[54px]"} rounded-lg bg-subtle2 ${v.language === "en" ? "max-sm:hidden" : ""}`;
        // eslint-disable-next-line @next/next/no-img-element
        return src ? <img key={v.id} src={src} alt="" loading="lazy" className={`${shape} object-cover`} /> : <span key={v.id} className={shape} />;
      })}
      times={variants.map((v) => (
        <span key={v.id} className="flex items-center gap-1.5">
          <LangBadge lang={v.language} />
          {v.manualUploadedAt ? <span className="badge bg-ok-tint text-ok">uploaded</span>
            : v.postAt && <span className="badge bg-gold-tint text-gold">{postAtText(v.postAt, s.createdAt)}</span>}
        </span>
      ))}
      download={variants.some((v) => v.outputKey) && (
        // Only THIS topic: its Nepali + English video, thumbnails, subtitles and text files.
        <a href={`/download/all?story=${s.id}`} className="btn flex-1 md:flex-none" title="One .zip with only this topic: Nepali + English video, thumbnails, subtitles and text">
          <IconDownload className="h-4 w-4" /> Download this topic (.zip)
        </a>
      )}
      remove={<DeleteStoryButton storyId={s.id} title={title} />}
    >
      {/* FULL VIDEO V2: too few real photos of the person this video is about. */}
      {s.personNote && (
        <div className="border-t border-stroke bg-warn-tint px-4 py-3 text-sm font-semibold text-warn sm:px-5">{s.personNote}</div>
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
        lanes={variants.map((v) => ({
          lang: v.language,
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
    <div className={`px-3.5 py-4 sm:px-5 sm:py-5 ${v.manualUploadedAt ? "bg-ok-tint" : ""}`}>
      <div className={`grid gap-x-3.5 gap-y-4 md:grid-rows-[auto_1fr] md:gap-x-6 ${wide ? "md:grid-cols-[240px_minmax(0,1fr)_204px]" : "grid-cols-[134px_minmax(0,1fr)] md:grid-cols-[176px_minmax(0,1fr)_204px]"}`}>
        <div className="md:row-span-2">
          {hasVideo ? (
            <VideoPreview src={`/download/${v.id}/video?inline=1`} poster={poster} wide={wide}
              label={`the ${langName} video`} length={v.durationSec != null ? lengthText(v.durationSec) : undefined} />
          ) : (
            <div className={`flex ${wide ? "aspect-video" : "aspect-[9/16]"} w-full items-center justify-center rounded-xl bg-subtle p-3 text-center text-[13px] text-fg3`}>
              Video file deleted to save storage
            </div>
          )}
        </div>

        {/* Downloads: the video first, then its small files. */}
        <div className="flex flex-col gap-2 md:col-start-3 md:gap-0">
          {hasVideo && (
            <a href={`/download/${v.id}/video`} className="btn btn-primary min-h-12 md:mb-2 md:min-h-11">
              <IconDownload className="h-4 w-4" /> Download video
            </a>
          )}
          {hasThumb && (
            <div className="flex items-center gap-1 max-md:gap-2 md:border-b md:border-stroke">
              <a href={`/download/${v.id}/thumbnail`} className={FILE} title={wide ? "1280x720 (16:9) for the full YouTube video" : "1080x1920 (9:16) for Shorts, Reels and TikTok"}>
                <IconDownload className="h-4 w-4" /> Thumbnail
              </a>
              <a href={`/download/${v.id}/thumbnail?inline=1`} target="_blank" rel="noreferrer" aria-label={`Open the ${langName} thumbnail full size`} title="Open full size"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] text-fg3 hover:bg-hover max-md:hidden">
                <IconOpen className="h-4 w-4" />
              </a>
            </div>
          )}
          {hasVideo && (v.subtitles?.length ?? 0) > 0 && (
            <a href={`/download/${v.id}/srt`} className={`${FILE} md:border-b md:border-stroke`}><IconDownload className="h-4 w-4" /> Subtitles (.srt)</a>
          )}
          {/* The ONE text file: Title, Description, Hashtags, Sources (same as in the zip). */}
          <a href={`/download/${v.id}/text`} className={FILE} title="One .txt: Title, Description, Hashtags, Sources"><IconDownload className="h-4 w-4" /> Text file (.txt)</a>
        </div>

        <div className={`min-w-0 md:col-start-2 md:row-span-2 md:row-start-1 ${wide ? "" : "max-md:col-span-2"}`}>
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <LangBadge lang={v.language} />
            {v.postAt && !v.manualUploadedAt && (
              // Growth plan: the best time for this channel (Nepal time).
              <Link href="/growth" className="badge bg-gold-tint text-gold" title="Best time for your channel, from the Growth plan">
                Post at {postAtText(v.postAt, madeAt)}
              </Link>
            )}
            {v.facebook && <FacebookCheck check={v.facebook} />}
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

        <div className={`flex flex-col gap-2 md:col-start-3 md:self-end ${wide ? "" : "max-md:col-span-2"}`}>
          {hasVideo && canUpload && (
            // "Choose platforms" + the Upload button (TikTok ticked = its upload window first).
            <UploadButtons variantId={v.id} platforms={platforms} />
          )}
          {v.manualUploadedAt ? (
            <ActionButton action={setUploaded} fields={{ variantId: v.id, uploaded: "false" }} full
              label={<><IconCheck className="h-4 w-4 shrink-0 text-ok" /><span className="whitespace-normal">Uploaded {nepalTime(v.manualUploadedAt)}. Undo</span></>}
              pendingLabel="Saving…" className="btn btn-subtle btn-sm" />
          ) : (
            <ActionButton action={setUploaded} fields={{ variantId: v.id, uploaded: "true" }} full
              label={<><IconCheck className="h-4 w-4 shrink-0" /> Mark {langName} as uploaded</>} pendingLabel="Saving…" className="btn btn-ok min-h-11 px-2" />
          )}
        </div>
      </div>

      {hasVideo && (v.clips?.length ?? 0) > 0 && <Shorts v={v} langName={langName} />}

      {(v.publications?.length ?? 0) > 0 && <SentTo pubs={v.publications!} />}
    </div>
  );
}

/** A small file link: a button on phones (easy to tap), a plain line on big screens. */
const FILE =
  "flex min-h-11 flex-1 items-center gap-2 rounded-[11px] font-medium text-fg2 hover:text-fg1 max-md:justify-center max-md:border max-md:border-stroke-strong max-md:bg-surface max-md:font-semibold md:min-h-10 md:flex-auto md:rounded-none";

/** Full video: the 2-3 shorts cut from it (tall 9:16), each with a preview and a download button. */
function Shorts({ v, langName }: { v: ReadyVariant; langName: string }) {
  return (
    <div className="mt-5 border-t border-stroke pt-4">
      <p className="mb-3 font-semibold">{v.clips!.length} {langName} {v.clips!.length === 1 ? "short" : "shorts"} cut from this video</p>
      <ul className="flex flex-wrap gap-4">
        {v.clips!.map((c) => (
          <li key={c.n} className="w-[136px]">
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
 * FACEBOOK CHECK: Facebook viewers often scroll with the sound off, so frame 1 text and a clean
 * caption decide if they stop. Green when all is good; otherwise press it to see what to fix.
 */
function FacebookCheck({ check }: { check: NonNullable<ReadyVariant["facebook"]> }) {
  const bad = check.items.filter((i) => !i.ok);
  const score = `Facebook check ${check.score}/${check.total}`;
  if (bad.length === 0) return <span className="ml-auto text-[13px] font-semibold text-ok">{score}</span>;
  return (
    <details className="ml-auto open:ml-0 open:basis-full">
      <summary className="cursor-pointer list-none text-[13px] font-semibold text-warn hover:underline [&::-webkit-details-marker]:hidden">{score}, see why</summary>
      <ul className="mt-2 list-disc space-y-1 rounded-xl bg-warn-tint py-2.5 pl-7 pr-3 text-[13px] text-fg2">
        {bad.map((i) => (
          <li key={i.key}>
            <b>{i.label}</b>: <span className="break-words">{i.note}</span>
          </li>
        ))}
      </ul>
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
