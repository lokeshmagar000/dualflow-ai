import Link from "next/link";
import { api, type GrowthSlot, type GrowthStatus } from "@/lib/api";
import { ApiError, Card, Notice, PageHeader, StatusBadge } from "@/components/ui";
import { GrowthSeriesForm, GrowthSwitch } from "@/components/GrowthControls";
import { CopyButton } from "@/components/CopyButton";
import { nepalTime } from "@/components/UploadStatus";

/**
 * Growth plan: the research "Namaste Facts growth plan" (2026-11-29) on the dashboard.
 *   1. When to post (Nepal time), Nepali and English channels
 *   2. Numbered series: switch, ticked series, next episode numbers, playlist names
 *   3. The rules every video follows (hook, loop, comment, series): built in, nothing to do
 *   4. Big days coming up, and the weekly check
 */
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** "20:00" -> "8:00 PM". */
function clock(time: string) {
  const [h, m] = time.split(":").map(Number);
  return `${((h! + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h! < 12 ? "AM" : "PM"}`;
}

export default async function GrowthPage() {
  let g: GrowthStatus;
  try {
    g = await api<GrowthStatus>("/growth");
  } catch (e) {
    return (<><PageHeader title="Growth plan" /><ApiError error={e} /></>);
  }
  const names = Object.fromEntries(g.allSeries.map((s) => [s.id, s]));

  return (
    <>
      <PageHeader
        title="Growth plan"
        subtitle="When to post, which series to make, and the rules every video follows. The robot already uses these rules."
        actions={<a href={g.docUrl} target="_blank" rel="noreferrer" className="btn">Read the full research</a>}
      />

      {/* 1. Posting times */}
      <h2 className="mb-3 text-lg font-semibold">1. Best times to post (Nepal time)</h2>
      <div className="grid gap-4 lg:grid-cols-2">
        <TimesCard title="Nepali channels" slots={g.postingTimes.ne} extra={g.extraSlots.ne} long={g.longVideo.ne} />
        <TimesCard title="English channels" slots={g.postingTimes.en} extra={g.extraSlots.en} long={g.longVideo.en} />
      </div>
      <Card className="mt-4" title="Per app" flush>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-xs text-fg3">
              <tr><th className="px-4 py-2 font-semibold sm:px-5">App</th><th className="px-4 py-2 font-semibold">Nepali channel</th><th className="px-4 py-2 font-semibold">English channel</th></tr>
            </thead>
            <tbody className="divide-y divide-stroke">
              {g.perApp.map((r) => (
                <tr key={r.app}><td className="px-4 py-2 font-semibold sm:px-5">{r.app}</td><td className="px-4 py-2 text-fg2">{r.ne}</td><td className="px-4 py-2 text-fg2">{r.en}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      <p className="mt-2 text-xs text-fg3">
        Each video on <Link href="/ready" className="link">Ready to upload</Link> now shows its own &quot;Post at&quot; time. The day&apos;s first video gets the
        morning time, the second the evening time. After 2 to 3 weeks, check when your own followers are online and move the times to match.
      </p>

      {/* 2. Series */}
      <section className="card mt-8 overflow-hidden">
        <div className="flex flex-wrap items-start justify-between gap-4 p-4 sm:p-5">
          <div className="min-w-[15rem] max-w-2xl flex-1">
            <h2 className="text-lg font-semibold">2. Series: numbered episodes</h2>
            <p className="mt-1 text-fg2">
              Every video the AI picks is the next episode of a series, like <b>Nepal Fact #12</b>. The number goes at the end of the title, as a pill
              in the video and as a coloured badge on the thumbnail, so viewers recognise the series and binge the playlist.
            </p>
            <p className="mt-2 text-xs text-fg3">Your own ideas and the news videos are not part of a series. Series take turns; Festival Facts jumps in 3 to 7 days before a big day.</p>
          </div>
          <GrowthSwitch enabled={g.enabled} />
        </div>
        <div className="border-t border-stroke p-4 sm:p-5">
          <GrowthSeriesForm all={g.allSeries} ticked={g.series} />
        </div>
        <div className="border-t border-stroke p-4 sm:p-5">
          <p className="mb-1 font-semibold">Playlists to make once on YouTube</p>
          <p className="mb-3 text-xs text-fg3">Make one playlist per series on each channel with exactly these names, then add every episode to it. The Ready page shows which playlist each video goes in.</p>
          <ul className="grid gap-2 md:grid-cols-2">
            {g.allSeries.map((s) => (
              <li key={s.id} className="rounded-md bg-subtle p-3 text-sm">
                <span className="mb-1 inline-block rounded-full px-2 py-0.5 text-[11px] font-bold uppercase" style={{ background: s.color, color: s.ink }}>{s.nameEn}</span>
                <span className="flex items-center justify-between gap-2"><span lang="ne">{s.playlistNe}</span><CopyButton text={s.playlistNe} /></span>
                <span className="mt-1 flex items-center justify-between gap-2"><span>{s.playlistEn}</span><CopyButton text={s.playlistEn} /></span>
              </li>
            ))}
          </ul>
        </div>
        {g.recent.length > 0 && (
          <div className="border-t border-stroke p-4 sm:p-5">
            <p className="mb-2 text-fg3">Latest episodes</p>
            <ul className="divide-y divide-stroke">
              {g.recent.map((t) => (
                <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <span className="min-w-0 flex-1">
                    {t.storyId ? <Link href={`/content/${t.storyId}`} className="link">{t.title}</Link> : t.title}
                    <span className="block text-xs text-fg3">{names[t.series ?? ""]?.nameEn ?? t.series} #{t.episode} · {nepalTime(t.createdAt)}</span>
                  </span>
                  {t.storyStatus ? <StatusBadge status={t.storyStatus} /> : null}
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {/* 3. Rules */}
      <h2 className="mb-1 mt-8 text-lg font-semibold">3. Rules every video follows</h2>
      <p className="mb-3 text-sm text-fg2">These are built into the AI that writes the scripts. You do not have to do anything, except pin the comment.</p>
      <div className="grid gap-4 md:grid-cols-2">
        <RuleCard title="Hook in the first 2 seconds" rules={g.rules.hook} />
        <RuleCard title="Loop ending" rules={g.rules.loop} />
        <RuleCard title="Comments" rules={g.rules.comment} />
        <RuleCard title="Series" rules={g.rules.series} />
      </div>
      <div className="mt-4">
        <Notice tone="info" title="Voice">
          The videos use the AI voice for now. You can add your own voice later, after the channels earn money.
        </Notice>
      </div>

      {/* 4. Calendar + weekly check */}
      <div className="mt-8 grid gap-4 lg:grid-cols-2">
        <Card title="4. Big days in the next 30 days">
          {g.upcoming.length === 0 ? (
            <p className="text-fg2">No fixed-date big day in the next 30 days. The AI also checks moon festivals (Dashain, Tihar, Holi, Losar...) when it picks a topic.</p>
          ) : (
            <ul className="space-y-1.5">
              {g.upcoming.map((e) => (
                <li key={e.date + e.name} className="text-sm">
                  <b>{e.date}</b> · {e.name} <span className="text-fg3">(in {e.inDays} days)</span>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-3 text-xs text-fg3">Festival Facts videos are made 3 to 7 days before these days, when people start searching for them.</p>
        </Card>
        <Card title="5. Check once a week (Sunday, 15 minutes)">
          <ul className="space-y-2">
            {g.weeklyChecks.map((c) => (
              <li key={c.what} className="text-sm">
                <p className="font-semibold">{c.what}</p>
                <p className="text-fg3">{c.where}</p>
                <p className="text-ok">{c.good}</p>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </>
  );
}

function TimesCard({ title, slots, extra, long }: { title: string; slots: GrowthSlot[]; extra: GrowthSlot[]; long: { day: number; time: string; why: string } }) {
  return (
    <Card title={title}>
      <ul className="space-y-3">
        {slots.map((s, i) => (
          <li key={s.time} className="flex items-start gap-3">
            <span className="w-24 shrink-0 whitespace-nowrap text-xl font-bold text-brand-fg">{clock(s.time)}</span>
            <span className="min-w-0">
              <span className="font-semibold">{s.label}</span> <span className="text-xs text-fg3">({i === 0 ? "the day's 1st video" : "the day's 2nd video"})</span>
              <span className="block text-sm text-fg2">{s.who}</span>
            </span>
          </li>
        ))}
        <li className="flex items-start gap-3 border-t border-stroke pt-3">
          <span className="w-24 shrink-0 text-base font-bold">{DAYS[long.day]?.slice(0, 3)} {clock(long.time)}</span>
          <span className="min-w-0">
            <span className="font-semibold">Weekly full video</span>
            <span className="block text-sm text-fg2">{long.why}</span>
          </span>
        </li>
        {extra.map((s) => (
          <li key={s.time + s.label} className="flex items-start gap-3 text-fg3">
            <span className="w-24 shrink-0 whitespace-nowrap font-semibold">{clock(s.time)}</span>
            <span className="min-w-0 text-sm"><b>{s.label}</b>: {s.who}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function RuleCard({ title, rules }: { title: string; rules: string[] }) {
  return (
    <Card title={<span className="flex items-center gap-2">{title} <span className="badge bg-ok-tint text-ok">built in</span></span>}>
      <ul className="list-disc space-y-1.5 pl-5 text-sm text-fg2">
        {rules.map((r) => <li key={r}>{r}</li>)}
      </ul>
    </Card>
  );
}
