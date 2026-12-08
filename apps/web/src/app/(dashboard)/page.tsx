import Link from "next/link";
import { api, type AutoStatus, type CostSummary, type PipelineStatus, type ReadyPage, type ReadyVariant, type Story } from "@/lib/api";
import { nepaliFirst, ApiError, Card, EmptyState, LangBadge, PageHeader, SectionTitle, Stat, StatusBadge } from "@/components/ui";
import { IconChevronRight, IconDownload, IconSparkle } from "@/components/icons";

const NEPAL = "Asia/Kathmandu";

// Home ("Night Studio" design): when the next videos come, what is ready to post, and the newest videos.
// Works in light and dark mode: every colour comes from the theme tokens in globals.css.
export default async function HomePage() {
  let stories: Story[] = [];
  let costs: CostSummary;
  let auto: AutoStatus | null = null;
  let ready: ReadyPage | null = null;
  let pipeline: PipelineStatus | null = null;
  try {
    // Only /stories and /costs/summary are required. The rest is extra: an older API or a slow
    // answer just hides that part of the page instead of breaking Home.
    [stories, costs, auto, ready, pipeline] = await Promise.all([
      api<Story[]>("/stories"),
      api<CostSummary>("/costs/summary"),
      api<AutoStatus>("/auto").catch(() => null),
      api<ReadyPage>("/ready?show=waiting").catch(() => null),
      api<PipelineStatus>("/pipeline/status").catch(() => null),
    ]);
  } catch (e) {
    return (<><PageHeader title="Home" /><ApiError error={e} /></>);
  }
  stories = Array.isArray(stories) ? stories : [];

  const daily = costs.budgets?.find((b) => b.period === "DAILY")?.capUsd;
  const count = (s: string) => stories.filter((x) => x.status === s).length;
  // Posting by hand: a story counts as uploaded when every language was marked "uploaded" on the Ready page.
  const uploaded = stories.filter(
    (x) => x.status === "PUBLISHED" || (x.variants.length > 0 && x.variants.every((v) => Boolean(v.manualUploadedAt))),
  ).length;
  // "Ready to upload" = topics still waiting on the Ready page (not the ones you already marked uploaded).
  const waiting = ready?.total ?? count("READY");
  const toPost = readyToPost(ready);
  const quotas = (pipeline?.quotas ?? []).filter((q) => q.limit && q.limit > 0).slice(0, 4);

  return (
    <>
      <PageHeader title={greeting()} subtitle={todayText()} />

      <HeroCard auto={auto} paused={costs.paused} />

      <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat dot="ne" label="Ready to upload" value={waiting} href="/ready" />
        <Stat dot="en" label="Being made" value={count("GENERATING") + count("DRAFT")} href="/content" />
        <Stat dot="ok" label="Uploaded" value={uploaded} href="/ready?show=uploaded" />
        <Stat dot="gold" label="Spend today" value={`$${(costs.todayUsd ?? 0).toFixed(2)}`}
          note={costs.paused ? "Automation paused" : daily ? `Daily cap $${daily}` : "Free plan"} tone={costs.paused ? "bad" : undefined} href="/costs" />
      </div>

      <div className={`mt-2 grid gap-x-6 ${quotas.length ? "lg:grid-cols-[minmax(0,1fr)_300px]" : ""}`}>
        <div className="min-w-0">
          <SectionTitle action={<Link href="/ready" className="link flex items-center gap-1">Open <IconChevronRight className="h-4 w-4" /></Link>}>
            Ready to post
          </SectionTitle>
          {toPost.length === 0 ? (
            <Card><p className="text-fg3">Nothing is waiting. New videos land here every night.</p></Card>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {toPost.map(({ v, wide, topic }) => <ReadyTile key={v.id} v={v} wide={wide} topic={topic} />)}
            </div>
          )}
        </div>
        {quotas.length > 0 && (
          <div>
            <SectionTitle>Free limits</SectionTitle>
            <Card>
              <ul className="space-y-4">
                {quotas.map((q) => <QuotaBar key={q.name} name={q.name} used={q.used} limit={q.limit as number} />)}
              </ul>
            </Card>
          </div>
        )}
      </div>

      <SectionTitle action={<Link href="/content" className="link flex items-center gap-1">All videos <IconChevronRight className="h-4 w-4" /></Link>}>
        Newest videos
      </SectionTitle>
      {stories.length === 0 ? (
        <EmptyState title="No videos yet"
          action={<Link href="/ideas" className="btn btn-primary"><IconSparkle className="h-4 w-4" /> Add an idea or turn on auto mode</Link>}>
          Videos appear here as soon as the first one starts.
        </EmptyState>
      ) : (
        <Card flush>
          <ul className="divide-y divide-stroke">
            {stories.slice(0, 6).map((s) => (
              <li key={s.id}>
                <Link href={`/content/${s.id}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 hover:bg-hover sm:px-5">
                  <span className="min-w-0 basis-full font-semibold sm:basis-auto sm:flex-1">{s.topic?.title ?? "Untitled"}</span>
                  <span className="flex flex-wrap items-center gap-2">
                    {nepaliFirst(s.variants).map((v) => (
                      <span key={v.id} className="flex items-center gap-1"><LangBadge lang={v.language} /><StatusBadge status={v.status} /></span>
                    ))}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );
}

/* ---------- Hero: the next automatic videos ---------- */

/**
 * The big card on top. Left: the next run time in large serif numbers. Right: a small timeline
 * of the next runs and the "ready by 3 AM" goal. The gradient line on top = both languages together.
 */
function HeroCard({ auto, paused }: { auto: AutoStatus | null; paused: boolean }) {
  const on = Boolean(auto?.enabled) && !paused;
  const runs = (auto?.nextRuns ?? []).slice(0, 3);
  const next = runs[0];
  return (
    <section className="card relative overflow-hidden p-5 sm:p-7">
      <div aria-hidden className="brand-bar absolute inset-x-0 top-0 h-1" />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_260px] lg:items-center">
        <div className="min-w-0">
          <span className="badge bg-brand-tint text-brand-fg">
            <span aria-hidden className={`mr-1.5 inline-block h-1.5 w-1.5 rounded-full ${on ? "bg-ok" : paused ? "bg-bad" : "bg-fg4"}`} />
            {on ? "Next automatic videos" : "Automatic videos"}
          </span>

          {on && next ? (
            <p className="display mt-3 text-[56px] leading-[60px] sm:text-[72px] sm:leading-[76px]">
              {clock(next).time}{" "}
              <span className="italic text-fg3 text-[28px] sm:text-[34px]">{clock(next).ampm} {dayWord(next)}</span>
            </p>
          ) : (
            <p className="display mt-3 text-[40px] leading-[46px] sm:text-[52px] sm:leading-[58px]">
              {paused ? "Paused" : !auto ? "Every night" : "Auto mode is off"}
            </p>
          )}

          <p className="mt-2 max-w-xl text-fg2">
            {paused
              ? "The kill switch on Costs & limits stops all automation."
              : on
                ? <>{auto?.perDay ?? 2} {auto?.perDay === 1 ? "story" : "stories"} in <span lang="ne" className="font-semibold text-ne">नेपाली</span> + <span className="font-semibold text-en">English</span>, ready by 3:00 AM Nepal time.</>
                : "Turn it on and the AI picks topics and makes videos while you sleep."}
          </p>

          <div className="mt-5 flex flex-wrap gap-2">
            <Link href="/ready" className="btn btn-primary"><IconDownload className="h-4 w-4" /> Ready to upload</Link>
            <Link href="/ideas" className="btn"><IconSparkle className="h-4 w-4" /> {on ? "Ideas & auto" : "Turn on auto mode"}</Link>
          </div>
        </div>

        {on && runs.length > 0 && (
          <ol className="relative hidden space-y-4 sm:block border-l border-stroke pl-5" aria-label="Next runs (Nepal time)" data-timeline>
            {runs.map((r, i) => (
              <li key={r} className="relative">
                <span aria-hidden className={`absolute -left-[25px] top-1.5 h-2.5 w-2.5 rounded-full ring-4 ring-[var(--surface)] ${i === 0 ? "bg-brand" : "bg-stroke-strong"}`} />
                <p className="font-semibold tabular-nums">{clock(r).time} {clock(r).ampm}</p>
                <p className="text-xs text-fg3">{i === 0 ? "Next run" : "Then"} · {dayWord(r)}</p>
              </li>
            ))}
            <li className="relative">
              <span aria-hidden className="absolute -left-[25px] top-1.5 h-2.5 w-2.5 rounded-full bg-gold ring-4 ring-[var(--surface)]" />
              <p className="font-semibold text-gold">3:00 AM</p>
              <p className="text-xs text-fg3">Goal: videos ready</p>
            </li>
          </ol>
        )}
      </div>
    </section>
  );
}

/* ---------- Ready to post ---------- */

type ToPost = { v: ReadyVariant; wide: boolean; topic: string };

/** Up to 4 videos (Nepali first) that still wait for you to upload them. */
function readyToPost(ready: ReadyPage | null): ToPost[] {
  const list = Array.isArray(ready?.stories) ? ready!.stories : [];
  const out: ToPost[] = [];
  for (const s of list) {
    for (const v of nepaliFirst(s.variants)) {
      if (v.manualUploadedAt || !v.outputKey) continue; // already posted, or file cleaned up
      out.push({ v, wide: s.format === "LONG", topic: s.topic?.title ?? "Untitled" });
      if (out.length === 4) return out;
    }
  }
  return out;
}

function ReadyTile({ v, wide, topic }: ToPost) {
  const thumb = v.thumbnailUrl ?? (v.thumbnails?.length ? `/download/${v.id}/thumbnail?inline=1` : null);
  return (
    <Link href="/ready" className="card group block overflow-hidden transition-colors hover:border-stroke-strong">
      <div className={`relative ${wide ? "aspect-video" : "aspect-[4/5]"} bg-subtle`}>
        {thumb && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={thumb} alt="" loading="lazy" className="h-full w-full object-cover" />
        )}
        <span className="absolute left-2 top-2"><LangBadge lang={v.language} /></span>
      </div>
      <div className="p-3">
        <p className="line-clamp-2 text-sm font-semibold leading-5">{v.title || topic}</p>
        {v.postAt ? (
          <p className="mt-1.5"><span className="badge bg-gold-tint text-gold">Post at {clock(v.postAt).time} {clock(v.postAt).ampm}</span></p>
        ) : (
          v.seriesLabel && <p className="mt-1.5 text-xs text-fg3">{v.seriesLabel}</p>
        )}
      </div>
    </Link>
  );
}

/* ---------- Free limits ---------- */

function QuotaBar({ name, used, limit }: { name: string; used: number; limit: number }) {
  const pct = Math.min(100, Math.round((used / limit) * 100));
  const color = pct >= 90 ? "bg-bad" : pct >= 70 ? "bg-warn" : "bg-brand";
  return (
    <li>
      <div className="flex items-baseline justify-between gap-2 text-sm">
        <span className="truncate text-fg2">{name}</span>
        <span className="tabular-nums text-fg3">{used} / {limit}</span>
      </div>
      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-subtle2" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={name}>
        <div className={`h-full rounded-full ${color}`} style={{ width: `${pct}%` }} />
      </div>
    </li>
  );
}

/* ---------- Nepal-time helpers ---------- */

/** "1:05" + "AM" in Nepal time. */
function clock(iso: string): { time: string; ampm: string } {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: NEPAL, hour: "numeric", minute: "2-digit", hour12: true }).formatToParts(new Date(iso));
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return { time: `${get("hour")}:${get("minute")}`, ampm: get("dayPeriod").toUpperCase() };
}

/** Calendar day in Nepal as "YYYY-MM-DD", so "today" / "tomorrow" follow Nepal, not the server. */
function nepalDay(d: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: NEPAL }).format(d);
}

/** "tonight", "tomorrow" or "Tue 9 Dec" for a run time. Runs after midnight still count as tonight. */
function dayWord(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  const hour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: NEPAL, hour: "2-digit", hour12: false }).format(d));
  const today = nepalDay(now);
  const tomorrow = nepalDay(new Date(now.getTime() + 864e5));
  const day = nepalDay(d);
  if (day === today) return hour >= 18 ? "tonight" : "today";
  if (day === tomorrow) return hour < 6 ? "tonight" : "tomorrow";
  return new Intl.DateTimeFormat("en-GB", { timeZone: NEPAL, weekday: "short", day: "numeric", month: "short" }).format(d);
}

function greeting(): string {
  const h = Number(new Intl.DateTimeFormat("en-GB", { timeZone: NEPAL, hour: "2-digit", hour12: false }).format(new Date()));
  if (h >= 5 && h < 12) return "Good morning";
  if (h >= 12 && h < 17) return "Good afternoon";
  return "Good evening";
}

function todayText(): string {
  const d = new Intl.DateTimeFormat("en-GB", { timeZone: NEPAL, weekday: "long", day: "numeric", month: "long" }).format(new Date());
  return `${d} · Nepal time`;
}
