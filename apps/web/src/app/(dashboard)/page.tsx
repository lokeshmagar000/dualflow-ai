import Link from "next/link";
import { api, type AutoStatus, type CostSummary, type PipelineStatus, type ReadyPage, type ReadyVariant, type Story } from "@/lib/api";
import { clockText, dayKey, longDay, nepalHour, shortDay } from "@/lib/nepal-time";
import { ApiError, Card, EmptyState, GroupTitle, LangBadge, nepaliFirst, Notice, PageHeader, QuotaBar } from "@/components/ui";
import { GenerateNowButton } from "@/components/AutoControls";
import { GithubKeyNotice } from "@/components/GithubKeyNotice";
import { IconDownload, IconSparkle } from "@/components/icons";

/** Home shows at most this many videos to post; the rest is on Ready to upload. */
const MAX_VIDEOS = 8;

// Home answers one question first: what do I post now, and at what time?
// Beside it: tonight's automatic videos, and what is left of the free limits.
export default async function HomePage() {
  let costs: CostSummary;
  let stories: Story[] | null = null;
  let auto: AutoStatus | null = null;
  let ready: ReadyPage | null = null;
  let pipeline: PipelineStatus | null = null;
  try {
    // Only /costs/summary is required. The rest is extra: an older API or a slow
    // answer just hides that part of the page instead of breaking Home.
    [stories, costs, auto, ready, pipeline] = await Promise.all([
      api<Story[]>("/stories").catch(() => null),
      api<CostSummary>("/costs/summary"),
      api<AutoStatus>("/auto").catch(() => null),
      api<ReadyPage>("/ready?show=waiting").catch(() => null),
      api<PipelineStatus>("/pipeline/status").catch(() => null),
    ]);
  } catch (e) {
    return (<><PageHeader title="Home" /><ApiError error={e} /></>);
  }

  const making = (Array.isArray(stories) ? stories : []).filter((s) => s.status === "GENERATING" || s.status === "DRAFT").length;
  const waiting = ready?.total ?? 0;
  const all = videosToPost(ready);
  const slots = postingOrder(all.slice(0, MAX_VIDEOS));
  // The API sends the newest 10 topics, so count the rest from its total, not from the list.
  const more = Math.max(all.length, ready?.videoCount ?? 0) - Math.min(all.length, MAX_VIDEOS);

  return (
    <>
      <PageHeader title={greeting()} subtitle={`${longDay(new Date())}, Nepal time`}
        actions={waiting > 0 ? <Link href="/ready" className="btn btn-primary"><IconDownload className="h-4 w-4" /> Ready to upload ({waiting})</Link> : undefined} />

      <GithubKeyNotice github={auto?.github} />
      <ScriptsNotice auto={auto} />
      <Flow scripts={auto?.scripts?.waiting ?? null} making={stories ? making : null} ready={ready ? waiting : null} />

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_280px]">
        <div className="min-w-0">
          <GroupTitle>Post these, in this order</GroupTitle>
          {!ready ? (
            <Card><p className="text-fg3">The list of finished videos did not load. Open <Link href="/ready" className="link">Ready to upload</Link> to try again.</p></Card>
          ) : slots.length === 0 ? (
            <EmptyState title="Nothing to post right now" action={<Link href="/ideas" className="btn"><IconSparkle className="h-4 w-4" /> Make a video now</Link>}>
              New videos land here every night, with the best time to post each one.
            </EmptyState>
          ) : (
            <Card flush>
              {slots.map((slot) => <SlotRow key={slot.key} slot={slot} />)}
            </Card>
          )}
          {ready && more > 0 && <p className="mt-3"><Link href="/ready" className="link font-semibold">{more} more on Ready to upload</Link></p>}
        </div>

        <div className="grid items-start gap-4 sm:grid-cols-2 xl:grid-cols-1 xl:pt-[42px]">
          <TonightCard auto={auto} paused={costs.paused} />
          <LimitsCard costs={costs} pipeline={pipeline} />
        </div>
      </div>
    </>
  );
}

/* ---------- The way of a video: script, being made, ready ---------- */

/** Three numbers in the order the work goes. Each opens its page. null = no answer from the API. */
function Flow({ scripts, making, ready }: { scripts: number | null; making: number | null; ready: number | null }) {
  const steps = [
    { href: "/scripts", label: "Scripts waiting", n: scripts },
    { href: "/content?show=making", label: "Being made", n: making },
    { href: "/ready", label: "Topics to upload", n: ready },
  ];
  return (
    <ol className="card mb-7 grid grid-cols-3 divide-x divide-stroke overflow-hidden">
      {steps.map((s) => (
        <li key={s.href}>
          <Link href={s.href} className="block h-full px-3.5 py-3.5 hover:bg-hover sm:px-5">
            <span className="display block text-[30px] leading-8 tabular-nums">{s.n ?? "?"}</span>
            <span className="mt-0.5 block text-[13px] leading-[18px] text-fg2 sm:text-sm">{s.label}</span>
          </Link>
        </li>
      ))}
    </ol>
  );
}

/* ---------- Post these, in this order ---------- */

type ToPost = { v: ReadyVariant; wide: boolean; topic: string; storyId: string };
type Slot = { key: string; at: string | null; lang: "ne" | "en"; videos: ToPost[] };

/** Every video that still waits for you: not marked as uploaded, and its file still exists. Best order first. */
function videosToPost(ready: ReadyPage | null): ToPost[] {
  const list = Array.isArray(ready?.stories) ? ready.stories : [];
  const out = list.flatMap((s) =>
    nepaliFirst(s.variants)
      .filter((v) => !v.manualUploadedAt && v.outputKey)
      .map((v) => ({ v, wide: s.format === "LONG", topic: s.topic?.title ?? "Untitled", storyId: s.id })),
  );
  return out.sort((a, b) => compareTimes(a.v.postAt, b.v.postAt));
}

/** Today first (early to late), then the coming days, then missed days (newest first), then videos without a time. */
function compareTimes(a: string | undefined, b: string | undefined): number {
  if (!a || !b) return a ? -1 : b ? 1 : 0;
  const today = dayKey(new Date());
  const [dayA, dayB] = [dayKey(a), dayKey(b)];
  const [missedA, missedB] = [dayA < today, dayB < today];
  if (missedA !== missedB) return missedA ? 1 : -1;
  if (missedA && dayA !== dayB) return dayA < dayB ? 1 : -1;
  return Date.parse(a) - Date.parse(b);
}

/** Videos with the same time and language share one row. */
function postingOrder(videos: ToPost[]): Slot[] {
  const slots = new Map<string, Slot>();
  for (const x of videos) {
    const at = x.v.postAt ?? null;
    const key = `${at ?? "any"} ${x.v.language}`;
    const slot = slots.get(key) ?? { key, at, lang: x.v.language, videos: [] };
    slot.videos.push(x);
    slots.set(key, slot);
  }
  return [...slots.values()];
}

function SlotRow({ slot }: { slot: Slot }) {
  const day = slot.at ? dayKey(slot.at) : "";
  const today = dayKey(new Date());
  return (
    <div className="flex flex-col gap-3 border-t border-stroke p-4 first:border-t-0 sm:flex-row sm:gap-5 sm:px-5">
      <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 sm:block sm:w-[122px]">
        <p className="display text-[30px] leading-8">{slot.at ? clockText(slot.at) : "Any time"}</p>
        {slot.at && (
          <p className="text-[13px] text-fg3 sm:my-1.5">
            {day === today ? "Today" : shortDay(slot.at)}{day < today && <span className="font-semibold text-warn">, late</span>}
          </p>
        )}
        <LangBadge lang={slot.lang} />
      </div>
      <ul className="min-w-0 flex-1 space-y-3 self-center">
        {slot.videos.map(({ v, wide, topic, storyId }) => {
          const thumb = v.thumbnailUrl ?? (v.thumbnails?.length ? `/download/${v.id}/thumbnail?inline=1` : null);
          const shape = `${wide ? "aspect-video w-[92px]" : "aspect-[9/16] w-11"} shrink-0 rounded-lg bg-subtle2`;
          return (
            <li key={v.id} className="flex items-center gap-3.5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {thumb ? <img src={thumb} alt="" loading="lazy" className={`${shape} object-cover`} /> : <span className={shape} />}
              <p lang={v.language} className="min-w-0 flex-1 break-words text-[15px] font-semibold leading-[22px]">{v.title || topic}</p>
              <Link href={`/ready?open=${storyId}`} className="btn" aria-label={`Open ${v.title || topic}`}>Open</Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Scripts page switched on, and (almost) no script left: said early, because an empty list makes no short. */
function ScriptsNotice({ auto }: { auto: AutoStatus | null }) {
  const store = auto?.scripts;
  if (!store?.on || store.waiting >= 3) return null;
  const add = <Link href="/scripts" className="btn">Add scripts</Link>;
  return store.waiting === 0
    ? <Notice tone="bad" title="No script left" action={add}>No short video is made until you add a new script.</Notice>
    : <Notice tone="warn" title={`Only ${store.waiting} script${store.waiting === 1 ? "" : "s"} left`} action={add}>Write the next batch in Claude Code, so no night is missed.</Notice>;
}

/* ---------- Tonight ---------- */

function TonightCard({ auto, paused }: { auto: AutoStatus | null; paused: boolean }) {
  const on = Boolean(auto?.enabled) && !paused;
  const [next, after] = auto?.nextRuns ?? [];
  return (
    <Card title={on && next ? runDay(next) : "Automatic videos"}
      action={<span className={`badge ${paused ? "bg-bad-tint text-bad" : on ? "bg-ok-tint text-ok" : "bg-subtle2 text-fg2"}`}>{paused ? "Paused" : on ? "Auto mode on" : auto ? "Auto mode off" : "No answer"}</span>}>
      {on && next && <p className="display text-[44px] leading-[46px]">{clockText(next)}</p>}
      <p className="mt-1 text-fg2">
        {paused ? <>The kill switch on <Link href="/costs" className="link">Costs &amp; limits</Link> stops all automation.</>
          : on ? <>{after && `Then ${clockText(after)}. `}{auto?.perDay ?? 2} {auto?.perDay === 1 ? "story" : "stories"} in {auto?.languages?.includes("en") === false ? "Nepali" : "Nepali and English"}, ready by 3:00 AM Nepal time.{!auto?.scripts?.on && " The AI picks the topics and writes the scripts."}</>
            : auto ? <>Turn it on in <Link href="/ideas" className="link">Ideas &amp; auto mode</Link> and the AI makes videos while you sleep.</>
              : "Auto mode did not answer. Reload the page to try again."}
      </p>
      {on && auto?.scripts?.on && (auto.scripts.next?.length ?? 0) > 0 && (
        <div className="mt-3 border-t border-stroke pt-3">
          <p className="text-fg3">Next from <Link href="/scripts" className="link">your scripts</Link></p>
          <ol className="mt-1 list-decimal space-y-1 pl-5">{auto.scripts.next!.map((t) => <li key={t} className="break-words">{t}</li>)}</ol>
        </div>
      )}
      {auto && !paused && (
        <div className="mt-4">
          {auto.generateNowAvailable
            ? <GenerateNowButton available fullOn={auto.full?.on ?? true} className="btn w-full" label="Generate a video now" shortLabel={auto.scripts?.on ? "Make the next script now" : undefined} />
            : <Link href="/ideas" className="btn w-full">Generate a video now</Link>}
        </div>
      )}
    </Card>
  );
}

/** "Tonight", "Tomorrow night" or "Tue 29 Dec" for a run time. Runs after midnight belong to the night before. */
function runDay(iso: string): string {
  const now = new Date();
  const day = dayKey(iso);
  const night = nepalHour(iso) < 6;
  if (day === dayKey(now)) return night || nepalHour(iso) >= 18 ? "Tonight" : "Today";
  if (day === dayKey(new Date(now.getTime() + 864e5))) return night ? "Tonight" : "Tomorrow";
  return shortDay(iso);
}

/* ---------- Free limits ---------- */

function LimitsCard({ costs, pipeline }: { costs: CostSummary; pipeline: PipelineStatus | null }) {
  const quotas = (pipeline?.quotas ?? []).filter((q) => q.limit && q.limit > 0).slice(0, 4);
  return (
    <Card title="Free limits" action={<Link href="/costs" className="link">Details</Link>}>
      <div className="space-y-3.5">
        {quotas.map((q) => <QuotaBar key={q.name} name={q.name} used={q.used} limit={q.limit} />)}
        <p className="flex justify-between gap-3 border-t border-stroke pt-3">
          <span>Spend this month</span><b className="tabular-nums">${(costs.monthUsd ?? 0).toFixed(2)}</b>
        </p>
      </div>
    </Card>
  );
}

function greeting(): string {
  const h = nepalHour();
  if (h >= 5 && h < 12) return "Good morning";
  if (h >= 12 && h < 17) return "Good afternoon";
  return "Good evening";
}
