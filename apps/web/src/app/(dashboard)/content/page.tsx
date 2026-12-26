import Link from "next/link";
import { api, type Story, type Variant } from "@/lib/api";
import { ApiError, Card, EmptyState, GroupTitle, nepaliFirst, PageHeader, StatusBadge, Tabs } from "@/components/ui";
import { ActionButton } from "@/components/ActionButton";
import { nepalTime } from "@/components/UploadStatus";
import { IconChevronRight } from "@/components/icons";
import { retryStory } from "./actions";

type GroupKey = "making" | "ready" | "uploaded" | "failed";
const GROUPS: { key: GroupKey; tab: string; title: string }[] = [
  { key: "making", tab: "Being made", title: "Being made now" },
  { key: "ready", tab: "Ready", title: "Ready to upload" },
  { key: "uploaded", tab: "Uploaded", title: "Uploaded" },
  { key: "failed", tab: "Failed", title: "Failed, needs a look" },
];

/** Posting by hand: a story also counts as uploaded when every language was marked "uploaded" on the Ready page. */
function groupOf(s: Story): GroupKey {
  if (s.status === "FAILED") return "failed";
  if (s.status === "DRAFT" || s.status === "GENERATING") return "making";
  const byHand = (s.variants?.length ?? 0) > 0 && s.variants.every((v) => Boolean(v.manualUploadedAt));
  return s.status === "PUBLISHED" || byHand ? "uploaded" : "ready";
}

// Every story (one topic, made in Nepali and English together), newest first, in groups.
export default async function ContentPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const { show } = await searchParams;
  const only = GROUPS.find((g) => g.key === show)?.key;
  let stories: Story[] = [];
  try {
    stories = await api<Story[]>("/stories");
  } catch (e) {
    return (<><PageHeader title="All videos" /><ApiError error={e} /></>);
  }
  stories = Array.isArray(stories) ? stories : [];
  const groups = GROUPS.map((g) => ({ ...g, list: stories.filter((s) => groupOf(s) === g.key) }));
  const visible = groups.filter((g) => g.list.length > 0 && (!only || g.key === only));

  return (
    <>
      <PageHeader title="All videos" subtitle="Every topic with its Nepali and English video. Open one for the script, voice and research." />

      <Tabs label="Filter" items={[
        { href: "/content", label: "All", count: stories.length, active: !only },
        ...groups.map((g) => ({ href: `/content?show=${g.key}`, label: g.tab, count: g.list.length, active: only === g.key })),
      ]} />

      {visible.length === 0 ? (
        <EmptyState title={stories.length === 0 ? "No videos yet" : "Nothing here"}
          action={stories.length === 0 ? <Link href="/ideas" className="btn btn-primary">Go to Ideas & auto mode</Link> : undefined}>
          {stories.length === 0 ? "Add an idea or turn on auto mode, and the first story shows up here." : "No story has this status right now."}
        </EmptyState>
      ) : visible.map((g) => (
        <section key={g.key} className={only ? "" : "mt-7"}>
          {!only && <GroupTitle>{g.title}</GroupTitle>}
          <Card flush>
            <ul className="divide-y divide-stroke">
              {g.list.map((s) => <StoryRow key={s.id} s={s} group={g.key} />)}
            </ul>
          </Card>
        </section>
      ))}
      {stories.length >= 50 && <p className="mt-3 text-[13px] text-fg3">Showing the newest 50 stories.</p>}
    </>
  );
}

function StoryRow({ s, group }: { s: Story; group: GroupKey }) {
  const wide = s.format === "LONG";
  return (
    // The whole row opens the story: the title's link is stretched over it (after:inset-0).
    <li className="relative flex flex-wrap items-center gap-x-4 gap-y-2 px-3.5 py-3 hover:bg-hover sm:px-5">
      <div className="flex w-[84px] shrink-0 gap-1.5 sm:w-[162px]">
        {nepaliFirst(s.variants).map((v) => <Picture key={v.id} v={v} wide={wide} />)}
      </div>
      <div className="min-w-0 flex-1">
        <Link href={`/content/${s.id}`} className="break-words text-[15px] font-semibold leading-[22px] after:absolute after:inset-0">{s.topic?.title ?? "Untitled"}</Link>
        <p className="text-fg3">{wide ? "Full video" : "Short"}, {nepalTime(s.createdAt)}</p>
        {s.lastError && group !== "uploaded" && <p className="mt-0.5 line-clamp-2 break-words text-bad">{s.lastError}</p>}
      </div>
      <div className="flex shrink-0 items-center gap-3 max-sm:w-full max-sm:pl-[100px]">
        {group === "failed" && (
          <div className="relative z-10">
            <ActionButton action={retryStory} fields={{ storyId: s.id }} label="Try again" pendingLabel="Starting…" className="btn" showOk align="end" />
          </div>
        )}
        <StatusBadge status={group === "uploaded" ? "PUBLISHED" : s.status} />
        <IconChevronRight className="text-fg4 max-sm:hidden" />
      </div>
    </li>
  );
}

/** The small thumbnail of one language; an empty box when there is none (failed, or the file was cleaned up). */
function Picture({ v, wide }: { v: Variant; wide: boolean }) {
  const src = v.thumbnailUrl ?? (v.hasThumbnail ? `/download/${v.id}/thumbnail?inline=1` : null);
  // On phones a wide picture takes the whole space, so only the Nepali one is shown.
  const shape = `${wide ? `h-11 w-[78px] ${v.language === "en" ? "max-sm:hidden" : ""}` : "h-[66px] w-[38px]"} rounded-md`;
  // eslint-disable-next-line @next/next/no-img-element
  return src ? <img src={src} alt="" loading="lazy" className={`${shape} bg-subtle2 object-cover`} /> : <span aria-hidden className={`${shape} border border-dashed border-stroke-strong bg-subtle`} />;
}
