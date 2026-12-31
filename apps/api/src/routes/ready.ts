/**
 * "Ready to upload" page: finished videos you download and upload yourself.
 *
 *   GET  /ready?show=waiting|uploaded|all&page=1   finished stories, newest first, 10 per page
 *        &day=2026-12-26 &kind=short|full &left=ne|en &q=words   filters (ready-filter.ts)
 *        &open=<id>                              without a page: the page that holds this topic
 *   GET  /ready/count                              { waiting, scripts } = topics to upload, scripts not made yet (menu numbers)
 *   GET  /ready/zip?show=waiting|uploaded|all      "Download all": every video of that tab in one .zip
 *   GET  /ready/zip?story=<id>                     "Download this topic": only that topic's Nepali + English pair
 *   GET  /variants/:id/download/:kind              video, thumbnail, srt, text or clip (?inline=1 to play/show it,
 *                                                  text = the ONE .txt: title, description, hashtags, sources,
 *                                                  thumbnail: ?size=shorts|youtube|feed for another size,
 *                                                  clip: ?n=1|2|3 = a short cut from a full video,
 *                                                  clipthumb: ?n=1|2|3 = that short's own 9:16 thumbnail)
 *   POST /variants/:id/uploaded                    { uploaded: true | false } = the "Mark as uploaded" button
 */
import { myPictureRows } from "./mypictures";
import type { FastifyInstance } from "fastify";
import archiver from "archiver";
import { prisma, type Prisma } from "@dualflow/db";
import { contentTypeFor, downloadUrlFor, fileExists, fileSize, readFile, readStream, storageDriver, storageLabel, storageProblem } from "@dualflow/storage";
import { captionText, chapterList, contentRules, descriptionText, titleText, requiredCredits, sourceLines, sourceLinks, sourcesLine, sourceNames, videoTextFile, type FactSource, shortDescription, GROWTH_CATEGORY, lessonsFrom, lessonText, pausedChecks, platformChecks, readRows, RESULT_KEY, RESULT_PLATFORMS, resultKey, whatItHad, type PlatformCheckInput, type ResultPlatform, type VideoResult, growthSeries, pinnedComment, postAtFor, seriesLabel, seriesPlaylist, slotOfDay, textDigits, postTextDigits, type Language } from "@dualflow/shared";
import { HELD_MARK, personCheckNote, type PersonCheck, POLITICS_CATEGORY, politicsSeries, sourceName, THUMBNAIL_SIZE_NAMES, thumbnailKeyFor, type ThumbnailSizeName } from "@dualflow/shared";
import { getDefaultWorkspace } from "../workspace";
import { countTopics, filterTopics, pageOfTopic, readFilter } from "../ready-filter";

const KINDS = ["video", "thumbnail", "srt", "clip", "clipthumb", "text"] as const;
type Kind = (typeof KINDS)[number];

/** "Why Mount Everest grows!" -> "why-mount-everest-grows" (letters a-z and numbers only). */
export function slugify(text: string, max = 50): string {
  const slug = text
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, max)
    .replace(/-+$/, "");
  return slug || "video";
}

/** e.g. "2026-11-20-en-why-mount-everest-grows.mp4". Nepali titles use the English title for the name. */
export function downloadName(opts: { createdAt: Date; language: string; englishTitle: string; kind: Kind; size?: string; n?: number }): string {
  const ext = { video: "mp4", thumbnail: "jpg", srt: "srt", clip: "mp4", clipthumb: "jpg", text: "txt" }[opts.kind];
  const extra =
    opts.kind === "thumbnail" ? `-thumbnail${opts.size ? `-${opts.size}` : ""}` : opts.kind === "srt" ? "-subtitles" : opts.kind === "clip" ? `-short-${opts.n ?? 1}` : opts.kind === "clipthumb" ? `-short-${opts.n ?? 1}-thumbnail` : "";
  // CONTENT RULES V3: the language in BIG letters first, so a Nepali video never goes to the English page by mistake.
  const lang = contentRules() === "v3" ? `${opts.language === "ne" ? "NEPALI" : "ENGLISH"}-` : "";
  return `${lang}${opts.createdAt.toISOString().slice(0, 10)}-${opts.language}-${slugify(opts.englishTitle)}${extra}.${ext}`;
}

/** How many stories one page shows. Fewer stories = a faster page. */
export const PAGE_SIZE = 10;
/** The most videos one "Download all" zip holds (keeps the free server from running for hours). */
export const ZIP_MAX_VIDEOS = 40;

/** Which videos each tab shows. */
function variantFilterFor(show: string): Prisma.VariantWhereInput {
  if (show === "uploaded") return { manualUploadedAt: { not: null } };
  if (show === "all") return {};
  return { manualUploadedAt: null, outputKey: { not: null } }; // "waiting"
}

/** Finished stories of this workspace (not bulk uploads) that have a video matching the tab. */
function storyFilterFor(workspaceId: string, show: string): Prisma.StoryWhereInput {
  return {
    workspaceId,
    status: { in: ["READY", "APPROVED", "SCHEDULED", "PUBLISHED"] },
    topic: { source: { not: "UPLOAD" } }, // bulk uploads are your own videos
    variants: { some: variantFilterFor(show) },
  };
}

/** FULL VIDEO: the shorts cut from it (Variant.clips), safely read. */
export type Clip = { key: string; title: string; startSec: number; durationSec: number; thumbKey?: string };
export function clipsOf(value: unknown): Clip[] {
  if (!Array.isArray(value)) return [];
  return value.filter((c): c is Clip => Boolean(c) && typeof (c as Clip).key === "string" && typeof (c as Clip).durationSec === "number");
}

/**
 * Which text files go next to each video (2026-12-11 owner ask):
 *   "one"   (default)         ONE <video>.txt, no headings (videoTextFile; TEXT_HEADINGS=on = headings)
 *   "split" (TEXT_FILES=split) the PR #66 files: -title.txt, -description.txt, -caption.txt, -pinned-comment.txt
 * CONTENT_RULES=v2 still gives the very old "-text.txt" with TITLE:/DESCRIPTION: labels.
 */
export function textFilesMode(env: Record<string, string | undefined> = process.env): "one" | "split" {
  return (env.TEXT_FILES ?? "").trim().toLowerCase() === "split" ? "split" : "one";
}

/**
 * The web pages a video's facts came from: the news the topic came from first, then the
 * research's facts and pages. At most 8, no repeats. Used for the Sources part of the text file
 * and for the politics "check these sources" list.
 */
export function factSourcesOf(topicSources: unknown, research: unknown, max = 8): { name: string; url: string }[] {
  const list: { name: string; url: string }[] = [];
  const add = (url: string | undefined | null, name?: string | null) => {
    if (typeof url !== "string" || !/^https?:\/\//i.test(url) || list.some((l) => l.url === url) || list.length >= max) return;
    list.push({ url, name: name || sourceName(url) || url });
  };
  const news = Array.isArray(topicSources) ? (topicSources as { url?: string; publisher?: string; title?: string }[]) : [];
  for (const n of news) add(n?.url, n?.publisher ? `${n.publisher}: ${n.title ?? ""}` : n?.title);
  const r = (research && typeof research === "object" ? research : {}) as { facts?: { sourceUrl?: string }[]; sources?: { url: string; title: string }[] };
  for (const f of Array.isArray(r.facts) ? r.facts : []) add(f?.sourceUrl);
  for (const x of Array.isArray(r.sources) ? r.sources : []) add(x?.url, x?.url ? sourceName(x.url, x.title) : null);
  return list;
}

/**
 * The text file(s) put next to ONE video in the zip, as { suffix, text }.
 * Default: ONE file, suffix ".txt" (the video name with .txt instead of .mp4).
 */
export function zipTextFiles(
  v: { title: string | null; description: string | null; hashtags: string[]; comment?: string | null; language?: Language; format?: "SHORT" | "LONG" },
  sources: FactSource[] = [],
  env: Record<string, string | undefined> = process.env,
): { suffix: string; text: string }[] {
  // Owner's rule 2026-12-15: the text people paste uses English digits (0-9), also for Nepali videos.
  // The video and the thumbnail keep Nepali digits. TEXT_DIGITS=nepali = the old way.
  const files = (): { suffix: string; text: string }[] => {
    if (contentRules(env) !== "v3") return [{ suffix: "-text.txt", text: uploadText(v) }];
    if (textFilesMode(env) === "split") return uploadFiles(v);
    return [{ suffix: ".txt", text: videoTextFile(v, { language: v.language, format: v.format, sources, env }) }];
  };
  return files().map((f) => ({ ...f, text: textDigits(f.text, env) }));
}

/**
 * TEXT_FILES=split (PR #66): the text files put next to each video in the zip, with NO labels inside
 * (people pasted the old file whole, so captions started with "TITLE:"):
 *   <video>-title.txt           the title only (one line): paste it in the Title box (YouTube, TikTok, Facebook)
 *   <video>-description.txt     the description only (short text + question, required credit, hashtags):
 *                               paste it in the Description box. It never repeats the title.
 *   <video>-caption.txt         title + description in one: for Instagram and other one-box captions
 *   <video>-pinned-comment.txt  the comment to post and pin (only when there is one)
 */
export function uploadFiles(v: {
  title: string | null;
  description: string | null;
  hashtags: string[];
  comment?: string | null;
  /** Fix list (2026-12-10): a short's caption = 2 lines + question + max 3 hashtags (RETENTION_RULES=off = old caption). */
  language?: Language;
  format?: "SHORT" | "LONG";
}): { suffix: string; text: string }[] {
  const opts = { language: v.language, format: v.format };
  const files = [
    { suffix: "-title.txt", text: `${titleText(v)}\n` },
    { suffix: "-description.txt", text: `${descriptionText(v, opts)}\n` },
    { suffix: "-caption.txt", text: `${captionText(v, opts)}\n` },
  ];
  if (v.comment?.trim()) files.push({ suffix: "-pinned-comment.txt", text: `${v.comment.trim()}\n` });
  return files;
}

/** The big text on frame 1, as the script saved it (variant.style.hookLines); [] when there is none. */
export function hookLinesOf(style: unknown): string[] {
  const lines = (style as { hookLines?: unknown } | null)?.hookLines;
  return Array.isArray(lines) ? lines.filter((l): l is string => typeof l === "string" && l.trim() !== "").slice(0, 2) : [];
}

/**
 * The Ready page's text of one video with English digits (owner's rule 2026-12-15): title, description,
 * hashtags, pinned comment (and its question), series label ("नेपाल फ्याक्ट #13", it goes into the pinned comment) and the
 * titles of a full video's shorts. Everything the owner copies from the page. TEXT_DIGITS=nepali = old.
 */
export function readyTextDigits<
  V extends { title: string | null; description: string | null; hashtags: string[]; pinnedComment?: string | null; commentQuestion?: string | null; seriesLabel?: string | null; sourcesLine?: string; clips?: { title: string }[] },
>(v: V, env: Record<string, string | undefined> = process.env): V {
  return {
    ...postTextDigits(v, env),
    pinnedComment: textDigits(v.pinnedComment, env),
    commentQuestion: textDigits(v.commentQuestion, env),
    seriesLabel: textDigits(v.seriesLabel, env),
    ...(v.sourcesLine !== undefined ? { sourcesLine: textDigits(v.sourcesLine, env) } : {}),
    ...(v.clips ? { clips: v.clips.map((c) => ({ ...c, title: textDigits(c.title, env) })) } : {}),
  };
}

/** The text file put next to each video in the zip (CONTENT_RULES=v2): title, short description (no credits) and hashtags. */
export function uploadText(v: { title: string | null; description: string | null; hashtags: string[]; comment?: string | null }): string {
  const tags = v.hashtags.map((h) => `#${h.replace(/^#/, "")}`).join(" ");
  const parts = [`TITLE:\n${v.title ?? ""}`, `DESCRIPTION:\n${[shortDescription(v.description), chapterList(v.description), requiredCredits(v.description)].filter(Boolean).join("\n\n")}`, `HASHTAGS:\n${tags}`];
  if (v.comment) parts.push(`PINNED COMMENT (post it, then pin it):\n${v.comment}`);
  return parts.join("\n\n") + "\n";
}

export async function readyRoutes(app: FastifyInstance) {
  // Small and fast: only how many topics still wait for upload (the number next to
  // "Ready to upload" in the dashboard menu, which is asked on every visit).
  app.get("/ready/count", async () => {
    const ws = await getDefaultWorkspace();
    const [waiting, scripts] = await Promise.all([
      prisma.story.count({ where: storyFilterFor(ws.id, "waiting") }),
      prisma.storedScript.count({ where: { workspaceId: ws.id, status: "WAITING" } }),
    ]);
    return { waiting, scripts };
  });

  app.get<{ Querystring: { show?: string; page?: string; day?: string; kind?: string; left?: string; q?: string; open?: string } }>("/ready", async (req) => {
    const ws = await getDefaultWorkspace();
    const show = req.query.show ?? "waiting";
    // 1. A small line for every topic of the tab: the filters and their numbers need all of them.
    const [index, videoCount] = await Promise.all([
      prisma.story.findMany({
        where: storyFilterFor(ws.id, show),
        select: { id: true, createdAt: true, format: true, topic: { select: { title: true } }, variants: { select: { language: true, title: true, outputKey: true, manualUploadedAt: true } } },
        orderBy: { createdAt: "desc" },
      }),
      // For the "Download all" button: how many video files this tab has (the filters do not change that button).
      prisma.variant.count({ where: { ...variantFilterFor(show), outputKey: { not: null }, story: storyFilterFor(ws.id, show) } }),
    ]);
    const found = filterTopics(index, readFilter(req.query));
    const total = found.length;
    const askedPage = Math.floor(Number(req.query.page)) || pageOfTopic(found, req.query.open, PAGE_SIZE) || 1;
    // A page that does not exist any more (you just marked its last topic) shows the last page, not an empty one.
    const page = Math.min(Math.max(1, askedPage), Math.max(1, Math.ceil(total / PAGE_SIZE)));

    // 2. Everything about the topics of the open page.
    const stories = await prisma.story.findMany({
      where: { id: { in: found.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((s) => s.id) } },
      select: {
        id: true,
        status: true,
        lastError: true,
        format: true,
        createdAt: true,
        topic: { select: { title: true, source: true, category: true, series: true, episode: true, sources: true } },
        research: true, // read for the sources and the person photo check
        myPictures: true,
        variants: {
          orderBy: { language: "asc" }, // "en" first, then "ne"
          select: {
            id: true,
            language: true,
            title: true,
            description: true,
            hashtags: true,
            durationSec: true,
            outputKey: true,
            manualUploadedAt: true,
            clips: true,
            style: true, // the comment question (growth plan)
            scenes: { select: { text: true }, orderBy: { order: "asc" }, take: 1 }, // the first spoken line (YouTube check)
            thumbnails: { select: { storageKey: true, sizes: true }, orderBy: { createdAt: "desc" }, take: 1 },
            subtitles: { select: { id: true }, take: 1 },
            // Where this video was sent with the Upload buttons (or by Auto upload).
            publications: { select: { status: true, postUrl: true, error: true, scheduledAt: true, channel: { select: { name: true, platform: true } } } },
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    // LEARNING: the numbers the owner typed in, and what they say about our check points.
    const results = await savedResults(ws.id);
    const lessons = lessonsFrom(results);
    const paused = pausedChecks(lessons);

    // "Post at": the day's 1st short goes in the morning slot, the 2nd in the evening slot.
    // Look at every short made on the days of this page, so the order is right across tabs and pages.
    const times = stories.map((x) => x.createdAt.getTime());
    const sameDays = times.length
      ? await prisma.story.findMany({
          where: {
            workspaceId: ws.id,
            format: "SHORT",
            topic: { source: { not: "UPLOAD" } },
            createdAt: { gte: new Date(Math.min(...times) - 86_400_000), lte: new Date(Math.max(...times) + 86_400_000) },
          },
          select: { createdAt: true },
        })
      : [];
    const dayList = sameDays.map((x) => x.createdAt);

    // Give the browser a direct R2 address for each small preview picture. Before, every
    // picture went browser -> dashboard -> API -> R2, which made the page slow to fill.
    // (Making the address is quick: it is signed here, without asking R2.)
    const withPictures = await Promise.all(
      stories.map(async ({ research, myPictures, topic: { sources, ...topic }, ...s }) => {
        // The web pages this story's facts came from (for the Sources box and the text file).
        const facts = factSourcesOf(sources, research);
        return {
        ...s,
        topic,
        // "My pictures": small previews (photos) and names, for the panel under the story.
        myPictures: await myPictureRows(myPictures),
        // Nepal News & Politics: the series and the sources to check before you approve it.
        politics: politicsInfo(topic, sources, research),
        // Growth series: "Nepal Fact #12" and the playlist to put it in.
        series: seriesInfo(topic),
        // FULL VIDEO V2: a warning when a person video has only one real photo of the person.
        personNote: personWarning(research),
        // VIDEO CHECK: one language was held back (its reason), the other one is here.
        heldNote: s.lastError?.startsWith(HELD_MARK) ? s.lastError : null,
        variants: await Promise.all(
          s.variants.map(async ({ thumbnails, clips, style, scenes, ...v }) => readyTextDigits({
            ...v,
            ...growthFor({ language: v.language as Language, format: s.format, createdAt: s.createdAt, topic, style, slot: slotOfDay(s.createdAt, dayList) }),
            // Full video: its shorts (title and length only; the download asks for the file).
            clips: clipsOf(clips).map((c, i) => ({ n: i + 1, title: c.title, durationSec: c.durationSec, hasThumb: Boolean(c.thumbKey) })),
            // FACEBOOK CHECK + YOUTUBE CHECK: the text and the length before posting (shorts only; a full video's
            // Reels are its cut shorts, which start mid-story).
            ...(s.format === "LONG" ? { facebook: null, youtube: null } : platformChecks(checkInput({ ...v, style, scenes }), paused)),
            results: results.filter((r) => r.variantId === v.id).map(({ platform, views, typed }) => ({ platform, views, typed })),
            thumbnails: thumbnails.map(() => ({ id: "latest" })),
            thumbnailUrl: thumbnails[0] && v.outputKey ? await downloadUrlFor(thumbnails[0].storageKey, { inline: true }) : null,
            // SOURCES part of the one text file: names only (default) or credit/source lines + links (SOURCE_LINKS=on).
            sources: sourceLinks() ? sourceLines(v.description, facts) : sourceNames(v.description, facts),
            // The ONE "Sources: A, B" line (names only, no links) that replaces the credit line in the Copy box.
            // Left out with SOURCE_LINKS=on, so the Ready page keeps the old "📷 Credit: ..." line.
            sourcesLine: sourceLinks() ? undefined : sourcesLine(v.description, facts, v.language as Language),
          })),
        ),
        };
      }),
    );
    return { stories: withPictures, total, page, pageSize: PAGE_SIZE, videoCount: Math.min(videoCount, ZIP_MAX_VIDEOS), tab: countTopics(index), learned: { videos: Object.fromEntries(RESULT_PLATFORMS.map((p) => [p, results.filter((r) => r.platform === p).length])), lessons: lessons.map(lessonText) } };
  });

  /**
   * "Download all": one .zip with every video of the tab (newest first, up to ZIP_MAX_VIDEOS).
   * Inside: a "Nepali" and an "English" folder, each video with its thumbnail, its .srt and ONE .txt
   * (top to bottom: Title, Description, Hashtags, Sources).
   * Files flow straight from R2 into the zip ("streaming"), one at a time, so even
   * a big zip needs very little memory on the free server.
   */
  app.get<{ Querystring: { show?: string; story?: string } }>("/ready/zip", async (req, reply) => {
    const ws = await getDefaultWorkspace();
    const show = req.query.show ?? "waiting";
    // ?story=<id>: just ONE topic (its Nepali and English video), whatever the tab.
    const storyId = typeof req.query.story === "string" && /^[a-z0-9]{10,40}$/i.test(req.query.story) ? req.query.story : null;
    if (req.query.story && !storyId) return reply.code(400).send({ error: "Unknown topic" });
    const where: Prisma.VariantWhereInput = storyId
      ? { storyId, outputKey: { not: null }, story: { workspaceId: ws.id } }
      : { ...variantFilterFor(show), outputKey: { not: null }, story: storyFilterFor(ws.id, show) };
    const variants = await prisma.variant.findMany({
      where,
      select: {
        language: true,
        title: true,
        description: true,
        hashtags: true,
        outputKey: true,
        clips: true,
        thumbnails: { select: { storageKey: true, sizes: true }, orderBy: { createdAt: "desc" }, take: 1 },
        subtitles: { select: { storageKey: true }, orderBy: { createdAt: "desc" }, take: 1 },
        style: true,
        story: { select: { createdAt: true, format: true, research: true, topic: { select: { title: true, category: true, series: true, episode: true, sources: true } }, variants: { select: { language: true, title: true } } } },
      },
      orderBy: [{ story: { createdAt: "desc" } }, { language: "desc" }],
      take: ZIP_MAX_VIDEOS,
    });
    if (variants.length === 0) return reply.code(404).send({ error: storyId ? "This topic has no video files (they may have been deleted to save storage)" : "No videos to download on this tab" });

    // "store" = no squeezing. Videos are already compressed, so squeezing only wastes time.
    const zip = archiver("zip", { store: true });
    zip.on("warning", (err) => req.log.warn(err));
    const day = new Date().toISOString().slice(0, 10);
    const first = variants[0]!;
    const topicName = slugify(first.story.variants.find((x) => x.language === "en")?.title || first.story.topic.title);
    const fileName = storyId ? `namaste-${first.story.createdAt.toISOString().slice(0, 10)}-${topicName}.zip` : `namaste-videos-${show}-${day}.zip`;
    reply
      .header("content-type", "application/zip")
      .header("content-disposition", `attachment; filename="${fileName}"`)
      .send(zip); // the zip is sent while it is still being made

    // Add the files one after another (each starts only when the last one is in the zip).
    void (async () => {
      try {
        for (const v of variants) {
          const englishTitle = v.story.variants.find((x) => x.language === "en")?.title || v.story.topic.title;
          const folder = v.language === "ne" ? "Nepali" : "English";
          const base = { createdAt: v.story.createdAt, language: v.language, englishTitle };
          const videoName = downloadName({ ...base, kind: "video" });
          await addAndWait(zip, await readStream(v.outputKey!), `${folder}/${videoName}`);
          const thumb = v.thumbnails[0]?.storageKey;
          if (thumb) {
            // Only the ONE thumbnail in the video's own shape (short = 9:16, full = 16:9).
            await addAndWait(zip, await readStream(thumb).catch(() => null), `${folder}/${downloadName({ ...base, kind: "thumbnail" })}`);
          }
          const srt = v.subtitles[0]?.storageKey;
          if (srt) await addAndWait(zip, await readStream(srt).catch(() => null), `${folder}/${downloadName({ ...base, kind: "srt" })}`);
          // Full video: its shorts go in a "Shorts" folder next to it.
          for (const [i, c] of clipsOf(v.clips).entries()) {
            await addAndWait(zip, await readStream(c.key).catch(() => null), `${folder}/Shorts/${downloadName({ ...base, kind: "clip", n: i + 1 })}`);
            if (c.thumbKey) await addAndWait(zip, await readStream(c.thumbKey).catch(() => null), `${folder}/Shorts/${downloadName({ ...base, kind: "clipthumb", n: i + 1 })}`);
          }
          const comment = growthFor({ language: v.language as Language, format: v.story.format, createdAt: v.story.createdAt, topic: v.story.topic, style: v.style, slot: 0 }).pinnedComment;
          // ONE text file per video (no headings); TEXT_FILES=split = the old 3-4 files.
          const sources = factSourcesOf(v.story.topic.sources, v.story.research);
          for (const f of zipTextFiles({ ...v, comment, language: v.language as Language, format: v.story.format }, sources)) {
            zip.append(f.text, { name: `${folder}/${videoName.replace(/\.mp4$/, "")}${f.suffix}` });
          }
        }
        await zip.finalize();
      } catch (err) {
        req.log.error(err, "Download all failed");
        zip.abort(); // the browser shows the download as failed instead of a broken zip
      }
    })();
    return reply;
  });

  /** Settings page: can this server really reach the video storage? */
  app.get("/storage/check", async () => {
    const problem = await storageProblem().catch((e: Error) => e.message);
    return { driver: storageDriver(), where: storageLabel(), ok: !problem, problem };
  });

  app.get<{ Params: { id: string; kind: string }; Querystring: { inline?: string; size?: string; n?: string } }>(
    "/variants/:id/download/:kind",
    async (req, reply) => {
      const kind = req.params.kind as Kind;
      if (!KINDS.includes(kind)) return reply.code(404).send({ error: "Unknown file" });
      const ws = await getDefaultWorkspace();
      // Look the file up in the database: only files of stories in this workspace can be downloaded.
      const variant = await prisma.variant.findFirst({
        where: { id: req.params.id, story: { workspaceId: ws.id } },
        include: {
          thumbnails: { orderBy: { createdAt: "desc" }, take: 1 },
          subtitles: { orderBy: { createdAt: "desc" }, take: 1 },
          story: {
            select: {
              createdAt: true,
              format: true,
              research: kind === "text", // only the text file needs the research's sources
              topic: { select: { title: true, category: true, series: true, episode: true, sources: kind === "text" } },
              variants: { select: { language: true, title: true } },
            },
          },
        },
      });
      if (!variant) return reply.code(404).send({ error: "Video not found" });

      // The ONE text file (title, description, hashtags, sources; no headings) is made here from the database,
      // the same way as in the zip. It is not stored in R2.
      if (kind === "text") {
        const englishTitle = variant.story.variants.find((v) => v.language === "en")?.title || variant.story.topic.title;
        const language = variant.language as Language;
        const comment = growthFor({ language, format: variant.story.format, createdAt: variant.story.createdAt, topic: variant.story.topic, style: variant.style, slot: 0 }).pinnedComment;
        // English digits in the text, also for Nepali videos (owner, 2026-12-15; TEXT_DIGITS=nepali = old).
        const text = textDigits(videoTextFile({ ...variant, comment }, { language, format: variant.story.format, sources: factSourcesOf(variant.story.topic.sources, variant.story.research) }));
        const fileName = downloadName({ createdAt: variant.story.createdAt, language: variant.language, englishTitle, kind });
        return reply
          .header("content-type", "text/plain; charset=utf-8")
          .header("content-disposition", `${req.query.inline === "1" ? "inline" : "attachment"}; filename="${fileName}"`)
          .send(text);
      }
      // Full video: ?n=1|2|3 = which short.
      const n = kind === "clip" || kind === "clipthumb" ? Math.floor(Number(req.query.n) || 1) : undefined;
      const clip = n ? clipsOf(variant.clips)[n - 1] : undefined;
      let key = { video: variant.outputKey, thumbnail: variant.thumbnails[0]?.storageKey, srt: variant.subtitles[0]?.storageKey, clip: clip?.key, clipthumb: clip?.thumbKey, text: null }[kind];
      // Another thumbnail size: only one that was really made for this video.
      const size = kind === "thumbnail" ? (req.query.size as ThumbnailSizeName | undefined) : undefined;
      if (size) {
        if (!THUMBNAIL_SIZE_NAMES.includes(size) || !variant.thumbnails[0]?.sizes.includes(size)) {
          return reply.code(404).send({ error: "This thumbnail size was not made for this video" });
        }
        key = thumbnailKeyFor(key!, size);
      }
      if (!key) return reply.code(404).send({ error: "File not made yet, or already deleted" });

      const englishTitle = variant.story.variants.find((v) => v.language === "en")?.title || variant.story.topic.title;
      const fileName = downloadName({ createdAt: variant.story.createdAt, language: variant.language, englishTitle, kind, size, n });
      const inline = req.query.inline === "1";

      // Cloudflare R2: first ask R2 if the file is really there (a quick "HEAD" request), so a
      // wrong bucket name or wrong keys on Render show a clear message instead of an R2 error page.
      if (storageDriver() === "r2") {
        let size: number | null;
        try {
          size = await fileSize(key);
        } catch {
          // 422 (not 502), so the dashboard does not keep retrying a settings problem.
          return reply.code(422).send({ error: (await storageProblem()) ?? "Cloudflare R2 did not answer. Try again in a minute." });
        }
        if (size === null) {
          const problem = await storageProblem();
          if (problem) return reply.code(422).send({ error: problem });
          return reply.code(404).send({ error: "This file is not in your video storage any more (it may have been deleted after upload)." });
        }
      }
      // Send a short-lived download address; the browser gets the file straight from R2.
      const url = await downloadUrlFor(key, { fileName, inline });
      if (url) return { url };

      // Files on this computer: send the file itself.
      if (!(await fileExists(key))) return reply.code(404).send({ error: "File already deleted" });
      return reply
        .header("content-type", contentTypeFor(key))
        .header("content-disposition", `${inline ? "inline" : "attachment"}; filename="${fileName}"`)
        .send(await readFile(key));
    },
  );

  /** LEARNING: the numbers of a posted short, typed in by the owner about 7 days later. Typing them again replaces them. */
  app.post<{ Params: { id: string }; Body: { platform?: string; views?: unknown; typed?: unknown } | null }>("/variants/:id/result", async (req, reply) => {
    const ws = await getDefaultWorkspace();
    const platform = RESULT_PLATFORMS.find((p) => p === req.body?.platform) as ResultPlatform | undefined;
    const views = numberOf(req.body?.views);
    const typed = numberOf(req.body?.typed); // YouTube: "Stayed to watch" %. Facebook: average watch time in seconds.
    if (!platform) return reply.code(400).send({ error: "Choose YouTube or Facebook" });
    if (views === null || views < 0 || !Number.isInteger(views)) return reply.code(400).send({ error: "Views must be a whole number" });
    if (typed === null || (platform === "youtube" && typed > 100)) return reply.code(400).send({ error: platform === "youtube" ? "Stayed to watch must be a percent from 0 to 100" : "The average watch time must be a number of seconds" });
    const v = await prisma.variant.findFirst({
      where: { id: req.params.id, story: { workspaceId: ws.id, format: "SHORT" } },
      select: { id: true, language: true, title: true, description: true, hashtags: true, durationSec: true, style: true, scenes: { select: { text: true }, orderBy: { order: "asc" }, take: 1 } },
    });
    if (!v) return reply.code(404).send({ error: "Video not found" });
    if (platform === "facebook" && !v.durationSec) return reply.code(409).send({ error: "The length of this video is not known" });
    const held = platform === "facebook" ? Math.round((typed / v.durationSec!) * 100) : typed;
    // Over 100% is real (people watch a short twice), but not this much.
    if (held > 300) return reply.code(400).send({ error: `${typed} seconds is too long for this video. Is it the total watch time?` });
    const result: VideoResult = { variantId: v.id, platform, language: v.language as Language, title: v.title ?? "", at: new Date().toISOString(), views, held, typed, had: whatItHad(checkInput(v)) };
    const key = resultKey(platform, v.id);
    const value = JSON.stringify(result);
    await prisma.appSetting.upsert({ where: { workspaceId_key: { workspaceId: ws.id, key } }, update: { value }, create: { workspaceId: ws.id, key, value } });
    return { ok: true };
  });

  app.post<{ Params: { id: string }; Body: { uploaded?: boolean } }>("/variants/:id/uploaded", async (req, reply) => {
    const ws = await getDefaultWorkspace();
    const variant = await prisma.variant.findFirst({ where: { id: req.params.id, story: { workspaceId: ws.id } } });
    if (!variant) return reply.code(404).send({ error: "Video not found" });
    const uploaded = req.body?.uploaded !== false;
    const updated = await prisma.variant.update({
      where: { id: variant.id },
      data: { manualUploadedAt: uploaded ? new Date() : null },
      select: { id: true, manualUploadedAt: true },
    });
    await prisma.auditLog.create({
      data: { workspaceId: ws.id, actor: "owner", action: uploaded ? "video.marked_uploaded" : "video.unmarked_uploaded", target: variant.id },
    });
    return updated;
  });
}

/** "1,234" and "१२३४" are fine too. Null = not a number. */
export function numberOf(value: unknown): number | null {
  const text = String(value ?? "").replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x0966)).replace(/[,%\s]/g, "");
  return /^\d+(\.\d+)?$/.test(text) ? Number(text) : null;
}

export async function savedResults(workspaceId: string): Promise<VideoResult[]> {
  return readRows<VideoResult>(await prisma.appSetting.findMany({ where: { workspaceId, key: { startsWith: RESULT_KEY } }, select: { value: true } }));
}

/** A saved short as the platform checks want it. */
function checkInput(v: { language: string; style: unknown; scenes: { text: string }[]; title: string | null; description: string | null; hashtags: string[]; durationSec: number | null }): PlatformCheckInput {
  return { language: v.language as Language, hookLines: hookLinesOf(v.style), firstLine: v.scenes[0]?.text, title: v.title, description: v.description, hashtags: v.hashtags, durationSec: v.durationSec };
}

/** Put one file into the zip and wait until it is fully written (so only one file is open at a time). */
function addAndWait(zip: archiver.Archiver, stream: NodeJS.ReadableStream | null, name: string): Promise<void> {
  if (!stream) return Promise.resolve(); // e.g. the thumbnail was already deleted
  return new Promise((resolve, reject) => {
    const done = (entry: archiver.EntryData) => {
      if (entry.name === name) {
        zip.off("entry", done);
        resolve();
      }
    };
    zip.on("entry", done);
    stream.once("error", reject);
    zip.append(stream as NodeJS.ReadableStream & import("node:stream").Readable, { name });
  });
}

/** Series name and up to 8 sources (news first, then the research's facts) of a politics video. */
function politicsInfo(topic: { category: string | null; series: string | null }, sources: unknown, research: unknown) {
  if (topic.category !== POLITICS_CATEGORY) return null;
  const list = factSourcesOf(sources, research);
  const series = politicsSeries(topic.series);
  return { series: series?.nameEn ?? "Nepal News & Politics", sources: list };
}

/** Growth series of a topic, for the story header (English names). */
function seriesInfo(topic: { category: string | null; series: string | null; episode: number | null }) {
  const series = topic.category === GROWTH_CATEGORY && topic.episode ? growthSeries(topic.series) : undefined;
  if (!series) return null;
  return { id: series.id, label: seriesLabel(series, "en", topic.episode!), color: series.color, ink: series.ink };
}

/** The previous series episode saved with the video (V3 shorts), or null. */
function previousOf(style: unknown): { label: string; title: string } | null {
  const p = (style as { previousEpisode?: { label?: unknown; title?: unknown } } | null)?.previousEpisode;
  return p && typeof p.label === "string" && typeof p.title === "string" && p.title.trim() ? { label: p.label, title: p.title } : null;
}

/**
 * Growth plan extras of one video: when to post it (Nepal time), and the pinned comment
 * (comment question + series playlist). Full videos also get the comment for their shorts.
 */
export function growthFor(opts: {
  language: Language;
  format: "SHORT" | "LONG";
  createdAt: Date;
  topic: { category: string | null; series: string | null; episode: number | null };
  style: unknown;
  slot: number;
}) {
  const question = typeof (opts.style as { commentQuestion?: unknown } | null)?.commentQuestion === "string" ? (opts.style as { commentQuestion: string }).commentQuestion : "";
  const series = opts.topic.category === GROWTH_CATEGORY && opts.topic.episode ? growthSeries(opts.topic.series) : undefined;
  const seriesText = series ? { label: seriesLabel(series, opts.language, opts.topic.episode!), playlist: seriesPlaylist(series, opts.language) } : null;
  return {
    postAt: postAtFor({ language: opts.language, format: opts.format, createdAt: opts.createdAt, slot: opts.slot }).toISOString(),
    commentQuestion: question || null,
    pinnedComment: pinnedComment({ language: opts.language, question, series: seriesText, previous: previousOf(opts.style) }) || null,
    playlist: seriesText?.playlist ?? null,
    seriesLabel: seriesText?.label ?? null,
  };
}

/** FULL VIDEO V2: the Ready page line for a person video with too few real photos ("" = nothing to say). */
export function personWarning(research: unknown): string {
  const check = (research && typeof research === "object" ? (research as { personCheck?: PersonCheck }).personCheck : null) ?? null;
  return check && check.gate !== "go" ? personCheckNote(check) : "";
}
