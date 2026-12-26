import { api, type CostSummary, type PipelineStatus, type Story } from "@/lib/api";
import { ApiError, Card, Notice, PageHeader, QuotaBar } from "@/components/ui";
import { ActionButton } from "@/components/ActionButton";
import { StoriesPerDay } from "@/components/StoriesPerDay";
import { setPaused } from "./actions";

// Costs & limits: spend, the kill switch, the free limits and how many videos were made.
// (The "Run now" button and job queue were removed: the night timer starts the jobs by itself.)
export default async function CostsPage() {
  let costs: CostSummary;
  let status: PipelineStatus | null;
  let stories: Story[] | null;
  try {
    // Only the spend is required; the free limits and the chart are extra.
    [costs, status, stories] = await Promise.all([
      api<CostSummary>("/costs/summary"),
      api<PipelineStatus>("/pipeline/status").catch(() => null),
      api<Story[]>("/stories").catch(() => null),
    ]);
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
        <Card title="Spend">
          <p className="display text-[44px] leading-[46px] tabular-nums">${(costs.monthUsd ?? 0).toFixed(2)}</p>
          <p className="mt-1 text-fg2">this month, today ${(costs.todayUsd ?? 0).toFixed(2)}</p>
          {(costs.budgets?.length ?? 0) > 0 && (
            <p className="mt-1 text-[13px] text-fg3">Caps: {costs.budgets.map((b) => `$${b.capUsd} ${b.period.toLowerCase()}`).join(", ")}</p>
          )}
          <div className="mt-5 border-t border-stroke pt-4">
            <p className="mb-2 font-semibold">Kill switch</p>
            <ActionButton action={setPaused} fields={{ paused: String(!costs.paused) }} showOk
              label={costs.paused ? "Resume automation" : "Pause all automation"}
              pendingLabel="Saving…" className={costs.paused ? "btn btn-ok" : "btn btn-danger"} />
          </div>
        </Card>

        <Card title="Free limits">
          {status && status.quotas.length > 0 ? (
            <div className="space-y-4">
              {status.quotas.map((q) => <QuotaBar key={q.name} name={q.name} used={q.used} limit={q.limit} />)}
            </div>
          ) : (
            <p className="text-fg3">No limit data yet.</p>
          )}
          <p className="mt-4 text-[13px] text-fg3">
            Making stops by itself at the Gemini daily limit, then continues when the limit resets.
          </p>
        </Card>

        {Array.isArray(stories) && <Card title="Stories made per day" className="lg:col-span-2"><StoriesPerDay stories={stories} /></Card>}
      </div>
    </>
  );
}
