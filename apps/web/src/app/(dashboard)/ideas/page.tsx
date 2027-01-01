import Link from "next/link";
import { api, type AutoStatus, type GrowthStatus, type PoliticsStatus, type Topic } from "@/lib/api";
import { ApiError, Card, FoldCard, Notice, PageHeader, StatusBadge } from "@/components/ui";
import { AutoSwitch, EnglishSwitch, FullSwitch, GenerateNowButton } from "@/components/AutoControls";
import { PoliticsGenerateNow, PoliticsSeriesForm, PoliticsSwitch } from "@/components/PoliticsControls";
import { GrowthSeriesForm, GrowthSwitch } from "@/components/SeriesControls";
import { ActionButton } from "@/components/ActionButton";
import { GithubKeyNotice } from "@/components/GithubKeyNotice";
import { IdeaForm } from "@/components/IdeaForm";
import { MyPictures } from "@/components/MyPictures";
import { nepalTime } from "@/components/UploadStatus";
import { makeVideo } from "./actions";

/** Joining a big clip that came in pieces can take a while (My pictures). */
export const maxDuration = 60;

export default async function IdeasPage() {
  let topics: Topic[] = [];
  let auto: AutoStatus | null = null;
  let politics: PoliticsStatus | null = null;
  let series: GrowthStatus | null = null;
  try {
    // All at the same time. If the automatic-videos part fails (older API), the page still works.
    [topics, auto, politics, series] = await Promise.all([
      api<Topic[]>("/topics"),
      api<AutoStatus>("/auto").catch(() => null),
      api<PoliticsStatus>("/politics").catch(() => null),
      api<GrowthStatus>("/growth").catch(() => null),
    ]);
  } catch (e) {
    return (<><PageHeader title="Ideas & auto mode" /><ApiError error={e} /></>);
  }
  topics = Array.isArray(topics) ? topics : [];
  const waiting = topics.filter((t) => t.status !== "USED");
  const used = topics.filter((t) => t.status === "USED");

  const fromScripts = Boolean(auto?.scripts?.on);
  const ideas = (
  <div className="grid gap-7 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
    <div>
      <h2 className="mb-3 text-[17px] font-semibold leading-6">Add your own idea</h2>
      <IdeaForm />
    </div>
    <div className="min-w-0">
      <h2 className="mb-2 text-[17px] font-semibold leading-6">Waiting ideas ({waiting.length})</h2>
      {waiting.length === 0 ? (
        <p className="text-fg2">Your ideas wait here and go before AI topics. Add one, or let auto mode pick.</p>
      ) : (
        <ul className="divide-y divide-stroke">
          {waiting.map((t) => (
            <li key={t.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div className="min-w-0 flex-1 basis-40">
                <p className="break-words font-semibold">{t.title}</p>
                <p className="text-[13px] text-fg3">{t.source === "DIRECTOR" ? "Picked by AI" : "Your idea"}, added {nepalTime(t.createdAt)}</p>
              </div>
              <ActionButton action={makeVideo} fields={{ topicId: t.id }} label="Make video" pendingLabel="Starting…" className="btn" showOk>
                <label className="sr-only" htmlFor={`f-${t.id}`}>Length</label>
                <select id={`f-${t.id}`} name="format" className="field w-auto">
                  <option value="short">Short</option>
                  <option value="long">Full (about 5 min)</option>
                </select>
              </ActionButton>
              <div className="basis-full">
                <MyPictures id={t.id} target="topics" pictures={t.myPictures ?? []} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  </div>
  );

  return (
    <>
      <PageHeader title="Ideas & auto mode" subtitle={auto?.scripts?.on ? "When videos are made, and the AI writer for extra videos." : "The AI makes videos by itself. Your own ideas go first."} />

      <GithubKeyNotice github={auto?.github} />

      {auto?.scripts?.on && (
        <Notice title="Short videos come from your scripts now" action={<Link href="/scripts" className="btn">Open Scripts</Link>}>
          {auto.scripts.waiting} waiting. The ideas, numbered series and news series below are not used at night while the script list is on. &quot;Make video&quot; on an idea still works, with the AI writer. Full videos have their own scripts.
        </Notice>
      )}

      {auto ? <AutoCard auto={auto} /> : (
        <Notice tone="warn" title="Auto mode controls are not available">
          The API server runs an older version. Redeploy it on Render, or turn on one server mode (see Settings).
        </Notice>
      )}

      {fromScripts ? (
        <div className="mt-4">
          <FoldCard title={`Your ideas for the AI writer (${waiting.length})`} text="Not used at night while your scripts are on. Open to make one video from an idea.">
            <div className="p-4 sm:p-5">{ideas}</div>
          </FoldCard>
        </div>
      ) : <Card className="mt-4">{ideas}</Card>}

      {/* Needed only sometimes, so one line each until you open them. */}
      <div className="mt-4 space-y-4">
        {series && <SeriesCard status={series} />}
        {politics && <PoliticsCard status={politics} />}
        {used.length > 0 && (
          <FoldCard title={`Topics already used (${used.length})`} text="So you can see what was made before.">
            <ul className="max-h-[480px] divide-y divide-stroke overflow-y-auto">
              {used.map((t) => (
                <li key={t.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 px-4 py-2.5 sm:px-5">
                  <span className="min-w-0 flex-1 basis-52 break-words">{t.title}</span>
                  <span className="text-[13px] text-fg3">{t.source === "DIRECTOR" ? "AI" : "you"}, {nepalTime(t.createdAt)}</span>
                </li>
              ))}
            </ul>
          </FoldCard>
        )}
      </div>
    </>
  );
}

/** "Automatic videos": the Auto mode switch, Generate now and the next run times. (AI topics show in All videos.) */
function AutoCard({ auto }: { auto: AutoStatus }) {
  const nextRuns = auto.nextRuns ?? [];
  return (
    <section className="card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-4 p-4 sm:px-5">
        <div className="min-w-[15rem] max-w-2xl flex-1">
          <h2 className="text-[17px] font-semibold leading-6">Automatic videos</h2>
          <p className="mt-0.5 text-fg2">
            {auto.perDay} {auto.perDay === 1 ? "story" : "stories"} every night at 1:05 and 1:35 AM Nepal time{auto.full && !auto.full.on ? "." : ", plus at most 2 full videos a month, on a Friday morning."}
          </p>
          {auto.scripts?.on && <p className="mt-0.5 text-fg2">{auto.enabled ? "Keep this on: it starts the night shorts from your scripts." : <b className="text-bad">While this is off, no night short is made from your scripts.</b>}</p>}
          <p className="mt-0.5 text-[13px] text-fg3">Never more than {auto.perDay} short videos a day: Generate now counts too, and deleting a video does not make room for a new one.</p>
        </div>
        <AutoSwitch enabled={auto.enabled} />
      </div>

      {auto.full && (
        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-stroke p-4 sm:px-5">
          <div className="min-w-[15rem] max-w-2xl flex-1">
            <h3 className="font-semibold">Full videos (about 5 minutes)</h3>
            <p className="mt-0.5 text-[13px] text-fg3">
              {auto.full.on ? "At most 2 a month by itself, from your full video scripts. Generate now works at any time." : "No full video is made. Scripts you add for one wait until you turn this on."}{" "}
              {auto.full.waiting > 0 ? <>{auto.full.waiting} full video script{auto.full.waiting === 1 ? "" : "s"} waiting. <Link href="/scripts" className="link">Open Scripts</Link></> : <Link href="/scripts" className="link">Add a full video script</Link>}
            </p>
          </div>
          <FullSwitch enabled={auto.full.on} />
        </div>
      )}

      {auto.languages && (
        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-stroke p-4 sm:px-5">
          <div className="min-w-[15rem] max-w-2xl flex-1">
            <h3 className="font-semibold">{auto.languages.includes("en") ? "Nepali and English videos" : "Nepali videos only"}</h3>
            <p className="mt-0.5 text-[13px] text-fg3">For every new short and full video. Videos that are already made stay, and the English channels stay connected.</p>
          </div>
          <EnglishSwitch enabled={auto.languages.includes("en")} />
        </div>
      )}

      {auto.paused && (
        <div className="px-4 sm:px-5">
          <Notice tone="bad" title="Everything is paused by the kill switch">
            Turn it back on in <Link href="/costs" className="link">Costs & limits</Link>.
          </Notice>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-4 border-t border-stroke p-4 sm:px-5">
        <div className="min-w-[15rem] flex-1">
          {auto.enabled && !auto.paused && nextRuns.length > 0 ? (
            <p className="text-fg2">Next: <b className="text-fg1">{nextRuns.map(nepalTime).join(" and ")}</b></p>
          ) : (
            <p className="text-fg2">No automatic runs while auto mode is off.</p>
          )}
          {auto.waitingIdeas > 0 && !auto.scripts?.on && (
            <p className="mt-0.5 text-[13px] text-fg3">First it makes your {auto.waitingIdeas} waiting idea{auto.waitingIdeas === 1 ? "" : "s"}, then AI topics.</p>
          )}
        </div>
        <GenerateNowButton fullOn={auto.full?.on ?? true} available={auto.generateNowAvailable} pipelineUrl={auto.pipelineUrl} missing={auto.missing} shortLabel={auto.scripts?.on ? "Make the next script now" : undefined} />
      </div>
    </section>
  );
}

/** The numbered series ("Nepal Fact #12") the AI makes episodes of, in turns. Before, these were on the Growth plan page. */
function SeriesCard({ status }: { status: GrowthStatus }) {
  return (
    <FoldCard title="Numbered series" text={`Every AI topic is the next episode, like Nepal Fact #12. ${status.series.length} of ${status.allSeries.length} series in use. Open to choose them.`}
      state={status.enabled ? <span className="text-ok">On</span> : "Off"}>
      <div className="flex flex-wrap items-start justify-between gap-4 p-4 sm:p-5">
        <p className="min-w-[15rem] max-w-2xl flex-1 text-fg2">
          The number goes at the end of the title, in the video and on the thumbnail, so viewers find the other episodes.
          Your own ideas and the news videos are not part of a series.
        </p>
        <GrowthSwitch enabled={status.enabled} />
      </div>
      <div className="border-t border-stroke p-4 sm:p-5">
        <GrowthSeriesForm all={status.allSeries} ticked={status.series} />
      </div>
    </FoldCard>
  );
}

/**
 * "Nepal News & Politics": trending Nepal news and politics facts, strictly neutral,
 * every fact with a source, and always waiting for your approval before upload.
 */
function PoliticsCard({ status }: { status: PoliticsStatus }) {
  const names = Object.fromEntries(status.allSeries.map((s) => [s.id, s.nameEn]));
  return (
    <FoldCard title={<>Nepal News &amp; Politics</>} text={`Trending news, ${status.allSeries.length} series, always waits for your check. Open to choose series or make one now.`}
      state={status.enabled ? <span className="text-ok">On</span> : "Off"}>
      <div className="flex flex-wrap items-start justify-between gap-4 p-4 sm:p-5">
        <div className="min-w-[15rem] max-w-2xl flex-1">
          <p className="text-fg2">
            Fact videos about what is <b>trending in Nepal right now</b> (read from real news, never made up), plus history, PMs, the constitution and numbers.
            Strictly neutral: no opinions, every fact has a source, and the source is shown in the video.
          </p>
          <p className="mt-2 text-[13px] text-fg3">These videos are never uploaded by themselves. They wait on Ready to upload with their sources for you to check.</p>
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
    </FoldCard>
  );
}
