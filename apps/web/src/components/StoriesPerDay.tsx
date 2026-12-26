import type { Story } from "@/lib/api";
import { dayKey } from "@/lib/nepal-time";

const label = (day: string) => new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", day: "numeric", month: "short" }).format(new Date(`${day}T00:00:00Z`));

/** Bar chart: stories made per day, last 14 days (Nepal time, so a video made at 2 AM counts for the right day). */
export function StoriesPerDay({ stories }: { stories: Story[] }) {
  const days = Array.from({ length: 14 }, (_, i) => ({ day: dayKey(new Date(Date.now() - (13 - i) * 864e5)), count: 0 }));
  for (const s of stories) {
    const d = days.find((x) => x.day === dayKey(s.createdAt));
    if (d) d.count++;
  }
  const total = days.reduce((n, d) => n + d.count, 0);
  if (total === 0) return <p className="text-fg3">No stories in the last 14 days.</p>;
  const max = Math.max(...days.map((d) => d.count));
  return (
    <figure>
      <div className="flex h-36 items-end gap-1.5 border-b border-stroke-strong" role="img"
        aria-label={`Stories per day for the last 14 days: ${days.map((d) => `${label(d.day)} ${d.count}`).join(", ")}`}>
        {days.map((d) => (
          <div key={d.day} className="flex h-full flex-1 flex-col items-center justify-end" title={`${label(d.day)}: ${d.count}`}>
            {d.count > 0 && <span className="mb-1 text-[13px] tabular-nums text-fg2">{d.count}</span>}
            <div className="w-full max-w-8 rounded-t bg-ink" style={{ height: `${(d.count / max) * 80}%` }} />
          </div>
        ))}
      </div>
      <div aria-hidden className="mt-1.5 flex gap-1.5 text-xs text-fg3">
        {/* Every 2nd day on big screens, every 4th on phones, so the dates never touch. */}
        {days.map((d, i) => (
          <span key={d.day} className="relative h-4 flex-1">
            {i % 2 === 1 && <span className={`absolute whitespace-nowrap ${i === 13 ? "right-0" : "left-1/2 -translate-x-1/2"} ${i % 4 === 1 ? "" : "max-sm:hidden"}`}>{label(d.day)}</span>}
          </span>
        ))}
      </div>
      <figcaption className="mt-2 text-[13px] text-fg3">{total} stories in 14 days, failed ones too. Each story is one Nepali and one English video.</figcaption>
    </figure>
  );
}
