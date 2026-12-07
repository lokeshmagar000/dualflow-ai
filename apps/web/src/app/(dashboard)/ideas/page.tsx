import Link from "next/link";
import { api, type AutoStatus, type PoliticsStatus, type Topic } from "@/lib/api";
import { ApiError, Card, EmptyState, Notice, PageHeader, SectionTitle, StatusBadge } from "@/components/ui";
import { AutoSwitch, GenerateNowButton } from "@/components/AutoControls";
import { PoliticsGenerateNow, PoliticsSeriesForm, PoliticsSwitch } from "@/components/PoliticsControls";
import { ActionButton } from "@/components/ActionButton";
import { IdeaForm } from "@/components/IdeaForm";
import { MyPictures } from "@/components/MyPictures";
import { nepalTime } from "@/components/UploadStatus";
import { makeVideo } from "./actions";

export default async function IdeasPage() {
  let topics: Topic[] = [];
  let auto: AutoStatus | null = null;
  let politics: PoliticsStatus | null = null;
  try {
    // All at the same time. If the automatic-videos part fails (older API), the page still works.
    [topics, auto, politics] = await Promise.all([
      api<Topic[]>("/topics"),
      api<AutoStatus>("/auto").catch(() => null),
      api<PoliticsStatus>("/politics").catch(() => null),
    ]);
  } catch (e) {
    return (<><PageHeader title="Ideas & auto mode" /><ApiError error={e} /></>);
  }
  topics = Array.isArray(topics) ? topics : [];
  const waiting = topics.filter((t) => t.status !== "USED");
  const used = topics.filter((t) => t.status === "USED");

  return (
    <>
      <PageHeader title="Ideas & auto mode" subtitle="Let the AI make videos by itself, or add your own ideas. Your ideas always go first." />

      {auto ? <AutoCard auto={auto} /> : (
        <Notice tone="warn" title="Auto mode controls are not available">
          The API server runs an older version. Redeploy it on Render, or turn on one server mode (see Settings).
        </Notice>
      )}

      {/* Numbered series ("Nepal Fact #12") live on the Growth plan page now. */}
      <div className="mt-6">
        <Notice tone="info" title="Series moved to the Growth plan page"
          action={<Link href="/growth" className="btn btn-sm">Open Growth plan</Link>}>
          Every video the AI picks is now a numbered episode (for example <b>Nepal Fact #12</b>) with the same title style, thumbnail badge and playlist.
          Choose the series there. The card below is only for news videos.
        </Notice>
      </div>

      {politics && <PoliticsCard status={politics} />}

      <div className="mt-6 grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <Card title="Add your own idea">
          <IdeaForm />
        </Card>

        <div>
          <h2 className="mb-3 text-base font-semibold">Waiting ideas ({waiting.length})</h2>
          {waiting.length === 0 ? (
            <EmptyState title="No waiting ideas">Add one on the left, or let auto mode pick topics.</EmptyState>
          ) : (
            <Card flush>
              <ul className="divide-y divide-stroke">
                {waiting.map((t) => (
                  <li key={t.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-5">
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold">{t.title}</p>
                      <p className="text-xs text-fg3">{t.source === "DIRECTOR" ? "Picked by AI" : "Your idea"} · added {nepalTime(t.createdAt)}</p>
                    </div>
                    <ActionButton action={makeVideo} fields={{ topicId: t.id }} label="Make video" pendingLabel="Starting…" className="btn btn-primary" showOk>
                      <label className="sr-only" htmlFor={`f-${t.id}`}>Length</label>
                      <select id={`f-${t.id}`} name="format" className="field w-auto">
                        <option value="short">Short</option>
                        <option value="long">Long</option>
                      </select>
                    </ActionButton>
                    <div className="basis-full">
                      <MyPictures id={t.id} target="topics" pictures={t.myPictures ?? []} />
                    </div>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      </div>

      {used.length > 0 && (
        <>
          <SectionTitle>Already made ({used.length})</SectionTitle>
          <Card flush>
            <ul className="divide-y divide-stroke">
              {used.slice(0, 20).map((t) => (
                <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 sm:px-5">
                  <span className="min-w-0 flex-1 truncate">{t.title}</span>
                  <span className="text-xs text-fg3">{t.source === "DIRECTOR" ? "AI" : "you"} · {nepalTime(t.createdAt)}</span>
                </li>
              ))}
            </ul>
          </Card>
        </>
      )}
    </>
  );
}

/** "Automatic videos": the Auto mode switch, Generate now, the next run times and the AI's topics. */
function AutoCard({ auto }: { auto: AutoStatus }) {
  const nextRuns = auto.nextRuns ?? [];
  const aiTopics = auto.aiTopics ?? [];
  return (
    <section className="card overflow-hidden">
      <div className="flex flex-wrap items-start justify-between gap-4 p-4 sm:p-5">
        <div className="min-w-[15rem] max-w-2xl flex-1">
          <h2 className="text-lg font-semibold">Automatic videos</h2>
          <p className="mt-1 text-fg2">
            When auto mode is on, the AI picks a topic and makes a Nepali and an English video every night at
            <b> 1:05 AM</b> and <b>1:35 AM</b> Nepal time (ready by 3 AM). Never more than <b>{auto.perDay} a day</b>: Generate now counts too, and deleting a
            video does not make room for a new one. Plus <b>one full video (4-5 min) every week</b>, ready on Friday morning.
            You only download and upload them.
          </p>
        </div>
        <AutoSwitch enabled={auto.enabled} />
      </div>

      {auto.paused && (
        <div className="px-4 sm:px-5">
          <Notice tone="bad" title="Everything is paused by the kill switch">
            Turn it back on in <Link href="/costs" className="link">Costs & limits</Link>.
          </Notice>
        </div>
      )}

      <div className="grid gap-px border-t border-stroke bg-stroke sm:grid-cols-2">
        <div className="bg-surface p-4 sm:p-5">
          <p className="text-fg3">Next automatic runs</p>
          {auto.enabled && !auto.paused && nextRuns.length > 0 ? (
            <ul className="mt-1 space-y-0.5 font-semibold">
              {nextRuns.map((r) => <li key={r}>{nepalTime(r)}</li>)}
            </ul>
          ) : (
            <p className="mt-1 text-fg2">None while auto mode is off.</p>
          )}
          {auto.waitingIdeas > 0 && (
            <p className="mt-2 text-xs text-fg3">First it makes your {auto.waitingIdeas} waiting idea{auto.waitingIdeas === 1 ? "" : "s"}, then AI topics.</p>
          )}
        </div>
        <div className="bg-surface p-4 sm:p-5">
          <p className="mb-2 text-fg3">Want a video right now?</p>
          <GenerateNowButton available={auto.generateNowAvailable} pipelineUrl={auto.pipelineUrl} missing={auto.missing} />
          {auto.generateNowAvailable && (
            <p className="mt-2 text-xs text-fg3">Ready on <Link href="/ready" className="link">Ready to upload</Link> in about 15 to 20 minutes. Auto mode stays as it is (on or off): this is one extra video.</p>
          )}
        </div>
      </div>

      <div className="border-t border-stroke p-4 sm:p-5">
        <p className="mb-2 text-fg3">Topics the AI picked</p>
        {aiTopics.length === 0 ? (
          <p className="text-fg2">None yet. The first one comes with the next run, or press Generate now.</p>
        ) : (
          <ul className="divide-y divide-stroke">
            {aiTopics.map((t) => (
              <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                {t.storyId ? <Link href={`/content/${t.storyId}`} className="link min-w-0 flex-1">{t.title}</Link> : <span className="min-w-0 flex-1">{t.title}</span>}
                <span className="flex items-center gap-2 text-xs text-fg3">
                  {nepalTime(t.createdAt)}
                  {t.storyStatus ? <StatusBadge status={t.storyStatus} /> : <span>deleted</span>}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

/**
 * "Nepal News & Politics": trending Nepal news and politics facts, strictly neutral,
 * every fact with a source, and always waiting for your approval before upload.
 */
function PoliticsCard({ status }: { status: PoliticsStatus }) {
  const names = Object.fromEntries(status.allSeries.map((s) => [s.id, s.nameEn]));
  return (
    <section className="card mt-6 overflow-hidden">
      <div className="flex flex-wrap items-start justify-between gap-4 p-4 sm:p-5">
        <div className="min-w-[15rem] max-w-2xl flex-1">
          <h2 className="text-lg font-semibold">Nepal News &amp; Politics <span className="text-fg3">· नेपाल समाचार र राजनीति</span></h2>
          <p className="mt-1 text-fg2">
            Fact videos about what is <b>trending in Nepal right now</b> (read from real news, never made up), plus history, PMs, the constitution and numbers.
            Strictly neutral: no opinions, every fact has a source, and the source is shown in the video.
          </p>
          <p className="mt-2 text-xs text-fg3">These videos are never uploaded by themselves. They wait on Ready to upload with their sources for you to check.</p>
        </div>
        <PoliticsSwitch enabled={status.enabled} />
      </div>

      <div className="border-t border-stroke p-4 sm:p-5">
        <PoliticsSeriesForm status={status} />
      </div>

      <div className="grid gap-px border-t border-stroke bg-stroke md:grid-cols-2">
        <div className="bg-surface p-4 sm:p-5">
          <p className="mb-2 text-fg3">Make a news / politics video now</p>
          <PoliticsGenerateNow status={status} />
          <p className="mt-2 text-xs text-fg3">Works even when news videos are off. Ready in about 15 to 20 minutes.</p>
        </div>
        <div className="bg-surface p-4 sm:p-5">
          <p className="mb-2 text-fg3">Recent news &amp; politics videos</p>
          {status.recent.length === 0 ? (
            <p className="text-fg2">None yet.</p>
          ) : (
            <ul className="divide-y divide-stroke">
              {status.recent.slice(0, 5).map((t) => (
                <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <span className="min-w-0 flex-1">
                    {t.storyId ? <Link href={`/content/${t.storyId}`} className="link">{t.title}</Link> : t.title}
                    <span className="block text-xs text-fg3">{names[t.series ?? ""] ?? "Politics"} · {nepalTime(t.createdAt)}</span>
                  </span>
                  {t.storyStatus ? <StatusBadge status={t.storyStatus} /> : null}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
