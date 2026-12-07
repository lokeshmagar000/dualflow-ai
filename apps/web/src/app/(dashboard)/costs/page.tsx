import { api, type CostSummary, type PipelineStatus } from "@/lib/api";
import { ApiError, Card, Notice, PageHeader, SectionTitle } from "@/components/ui";
import { ActionButton } from "@/components/ActionButton";
import { setPaused } from "./actions";

// Costs & limits: spend, the kill switch and the free limits.
// (The "Run now" button and job queue were removed: the night timer starts the jobs by itself.)
export default async function CostsPage() {
  let costs: CostSummary;
  let status: PipelineStatus | null;
  try {
    // The free-limits part is optional, so an older API still shows the spend.
    [costs, status] = await Promise.all([api<CostSummary>("/costs/summary"), api<PipelineStatus>("/pipeline/status").catch(() => null)]);
  } catch (e) {
    return (<><PageHeader title="Costs & limits" /><ApiError error={e} /></>);
  }

  return (
    <>
      <PageHeader title="Costs & limits" subtitle="Free plan: $0 a month while you stay inside the free limits." />

      {costs.paused && (
        <Notice tone="bad" title="All automation is paused">
          No videos are made and nothing is uploaded until you press Resume automation below.
        </Notice>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Spend" className="lg:col-span-2">
          <p className="text-[32px] font-semibold leading-10 tabular-nums">${(costs.monthUsd ?? 0).toFixed(2)}</p>
          <p className="text-fg3">this month, today ${(costs.todayUsd ?? 0).toFixed(2)}</p>
          {(costs.budgets?.length ?? 0) > 0 && (
            <p className="mt-2 text-xs text-fg3">Caps: {costs.budgets.map((b) => `$${b.capUsd} ${b.period.toLowerCase()}`).join(", ")}</p>
          )}
          <div className="mt-4 border-t border-stroke pt-4">
            <p className="mb-2 font-semibold">Kill switch</p>
            <ActionButton action={setPaused} fields={{ paused: String(!costs.paused) }} showOk
              label={costs.paused ? "Resume automation" : "Pause all automation"}
              pendingLabel="Saving…" className={costs.paused ? "btn btn-ok" : "btn btn-danger"} />
          </div>
        </Card>
      </div>

      <SectionTitle>Free limits</SectionTitle>
      <Card>
        {status && status.quotas.length > 0 ? (
          <div className="space-y-4">
            {status.quotas.map((q) => <QuotaBar key={q.name} name={q.name} used={q.used} limit={q.limit} />)}
          </div>
        ) : (
          <p className="text-fg3">No limit data yet.</p>
        )}
        <p className="mt-4 text-xs text-fg3">
          Making stops by itself at the Gemini daily limit, then continues when the limit resets.
        </p>
      </Card>
    </>
  );
}

function QuotaBar({ name, used, limit }: { name: string; used: number; limit: number | null }) {
  const pct = limit ? Math.min(100, Math.round((used / limit) * 100)) : 0;
  const color = pct >= 90 ? "bg-bad" : pct >= 70 ? "bg-warn" : "bg-ok";
  return (
    <div>
      <div className="flex justify-between gap-3">
        <span>{name}</span>
        <span className="tabular-nums text-fg3">
          {used.toLocaleString()}{limit ? ` of ${limit.toLocaleString()} (${pct}%)` : ""}
        </span>
      </div>
      {limit ? (
        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-subtle2" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={name}>
          <div className={`h-full rounded-full ${color}`} style={{ width: `${pct}%` }} />
        </div>
      ) : null}
    </div>
  );
}
