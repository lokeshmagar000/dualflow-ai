/**
 * The pipeline steps.
 *
 * Order:  research (once per story)
 *      -> script, voice, thumbnail, render (once per language, in parallel)
 *
 * Phase 1A: research and script are real (Gemini free, Claude, or practice data: AI_PROVIDER).
 * Phase 1B: voice is real (Gemini, Azure, Edge or the practice voice: VOICE_PROVIDER)
 *           and makes the subtitles too.
 * Phase 1C: render makes the real .mp4 and thumbnail (Remotion + free Pexels clips).
 */
import { prisma, Prisma } from "@dualflow/db";
import { fixSpelling, spellScript, findHashtags, findTopicPerson, notesWithPerson, packHeadlines, personFromNotes, researchTopic, writeScript, type Research, type TopicSource, shortGraphicsFor } from "@dualflow/ai";
import { RETENTION_SECONDS, titleRulesOn, followLine, limitHashtags, postHashtags, socialTagsOn, retentionRulesOn, subjectCheckRule, storyMoodFor, storyMoodOn, type StoryMood, subjectRulesOn, namedQueries, wantClipNext, clipShare, contentRules, hookIsStrong, namesSubject, subjectWords, GROWTH_CATEGORY, growthSeries, seriesFollowText, seriesLabel, seriesPlaylist, seriesTitle, previousEpisodeLine, postTextDigits, nepaliDigits, asShortGraphic, shortGraphics, shortUpgradesOn, mapZoomOn, placeLabel, storyPlace } from "@dualflow/shared";
import { BRAND_COLORS, brandFor, politicsSeries, POLITICS_CATEGORY, sourceLine, JOB_NAMES, videoStyle, type JobName, type Language, type PipelineJobData } from "@dualflow/shared";
import { AIQuotaError, nextQuotaReset } from "@dualflow/ai";
import {
  buildCues,
  getVoiceProvider,
  makeVoiceover,
  VoiceQuotaError,
  type Voiceover,
  type WordTiming,
  fitPace,
  clearVoice,
  edgeVoice,
  realWordTimesOn,
  useRealWordTimes,
  voicePaceOn,
} from "@dualflow/voice";
import { readFile, saveFile } from "@dualflow/storage";
import {
  findCheckedMedia,
  findPhoto,
  mainThumbnailSize,
  addPhotoDepth,
  addThumbnailDepth,
  makeJobFolder,
  normaliseLoudness,
  prepareIntro,
  lookFor,
  prepareV2,
  splitLongShots,
  cutAtBeat,
  fastStart,
  reframeHeld,
  FAST_UNTIL_MS,
  renderThumbnail,
  pickThumbnailStyle,
  renderVideo,
  renderVideoV2,
  visionRequests,
  visionCosts,
  visionCheckOn,
  videoCheckMode,
  faultPictures,
  checkAndFix,
  lookAtVideo,
  type FoundMedia,
  type Media,
  type V2Text,
} from "@dualflow/video";
import { copyFile, mkdir, readFile as readLocal, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { enqueue, scriptOfStory } from "@dualflow/queue";
import {
  assertAzureFreeQuota,
  assertBudget,
  assertGeminiQuota,
  assertGeminiVoiceQuota,
  recordCosts,
  voiceFallback,
} from "../budget";
import { planStory } from "../publishing";
import { planShots, type ScenePart } from "./shots";
import { directCamera, directionOf, inBothShapes, paceTimes } from "./direction";
import { findPlanned, planShowsOther } from "./plan-pictures";
import { researchFromStore, scriptFromStore } from "./stored-script";
import { HALF, cropHead, cropPhoto, findHead, headShares, matchHeads, type Head, aimPhoto, cutHalf, versusTimes, goodClipParts, skipBlack, cinemaOn, cinematicQueries, gradeFor, hasYear, mergeEmptyShots, planCamera, qcSummary, qualityCheck, shotTypeOf } from "@dualflow/video";
import { devanagariShare, wikipediaText } from "@dualflow/ai";
import { agreeNumbers, checkShortFacts, fixDescription, fixScriptNumbers, trueCards, trueOnScreen } from "./numbers";
import { factsOnly, keepStoryNumber, saysStoryNumber, storyNumberFor, storyNumberRule, type StoryNumber } from "./story-number";
import { fetchFlag, findCommonsPhoto, type CommonsPhoto, type NewsCardInput, type V2NewsCard } from "@dualflow/video";
import { fullVideoExtras, personPhotosFor, sharedPictures, splitFullVideo, withChapterTimes } from "./full";
import { licenceOf, recentPictureIds, rememberMistake, withPhotoCredits, wrongPictureIds } from "./recent-pictures";
import { findNewsPhoto, newsPhotoCheck, isNepalTopic, namesPlace, placesOfStory, tagsNameSubject, type RightPlace, findPersonPhotos, findArticlePhoto, personNameMatches } from "@dualflow/video";
import { clipFlowOn, faultLines, capNamedRepeats, chapterPlanOn, heldTooLong, isComparisonSubject, onSubjectOn, pickScriptShape, subjectViews, fullCardsOn, headlinesFromSources, personCheckNote, personFirstOn, personGate, personRulesFor, personRulesOn, personShareAlikeOn, withoutPerson, type PersonCheck } from "@dualflow/shared";
import { HeldError, StopError } from "../errors";
import { settleStory } from "../held";
import { findClipFlow, joinFlow, type FlowLook, type Mention } from "./clip-flow";
import { easyClip, pictureSpots, type MyPicture } from "./mypictures";
import { dropKept, joinKept, linesToSearch, loadKept, saveKept, withoutGone } from "./kept-pictures";

type Step = (data: PipelineJobData) => Promise<void>;

/** Queue a step for every variant (Nepali and English) at the same time. */
async function fanOut(storyId: string, run: number, next: JobName) {
  const variants = await prisma.variant.findMany({ where: { storyId } });
  await Promise.all(variants.map((v) => enqueue(next, { storyId, variantId: v.id, run })));
}

/**
 * Queue the next step for one variant.
 * The job key includes the run number: adding the same key twice does nothing,
 * which stops duplicate work if a step is retried.
 */
async function then(data: PipelineJobData, next: JobName) {
  await enqueue(next, data);
}

const research: Step = async ({ storyId, run = 1 }) => {
  const story = await prisma.story.findUniqueOrThrow({ where: { id: storyId }, include: { topic: true } });
  await assertBudget(story.workspaceId);
  // SCRIPT STORE: a story made from a pasted script has its facts and pictures already.
  if (await researchFromStore(story, (person) => checkPersonPhotos(story, person))) return fanOut(storyId, run, JOB_NAMES.script);
  // PERSON FIRST: every path (night shorts, full videos, your own ideas, Retry) starts here, so a person
  // without a real photo stops the video before any research request.
  const { person: topicPerson, check: earlyCheck } = await personBeforeResearch(story);
  await assertGeminiQuota(story.workspaceId, 2); // research = 2 requests

  const series = story.topic.category === POLITICS_CATEGORY ? politicsSeries(story.topic.series) : undefined;
  const { research: planned, costs, sources, pack, shortPack } = await researchTopic({
    title: story.topic.title,
    notes: notesWithPerson(story.topic.notes, topicPerson),
    format: story.format,
    // Nepal Politics: neutral rules, the real news it came from, and at least 3 sources.
    politics: story.topic.category === POLITICS_CATEGORY
      ? { seriesName: series?.nameEn ?? "Nepal Politics", sources: (story.topic.sources as TopicSource[] | null) ?? [] }
      : null,
    // PERSON SHORTS: one more free request (the plan with the person's fact pack), only if today still has one.
    allowExtraRequest: () => assertGeminiQuota(story.workspaceId, 1).then(() => true, () => false),
  });
  await recordCosts(story.workspaceId, story.id, costs);
  if (onSubjectOn() && story.format === "SHORT" && story.topic.category !== POLITICS_CATEGORY) console.log(`[shape] "${story.topic.title}": ${pickScriptShape(story.topic.title).id}`);
  // SHORT FACTS (SHORT_FACTS=off = not used): a number that none of the real pages has does not reach the script.
  const shortCheck = shortPack ? checkShortFacts(planned, shortPack, story.topic.title) : null;
  const research = shortCheck?.research ?? planned;

  // FULL VIDEO V2 (owner, 2026-12-14): a full video about one person needs REAL photos of that person.
  // Checked before any script or voice is paid for. No photo -> the video is not made (PERSON_NO_PHOTO=go = made anyway).
  // Already checked before the research when it is the same person.
  const personCheck = earlyCheck && (!research.person?.trim() || research.person.trim() === topicPerson) ? earlyCheck : await checkPersonPhotos(story, research.person);

  // Save the facts on the topic. Replacing old ones first makes a retry safe.
  await prisma.$transaction([
    prisma.researchNote.deleteMany({ where: { topicId: story.topicId } }),
    prisma.researchNote.createMany({
      data: research.facts.map((f) => ({
        topicId: story.topicId,
        claim: f.claim,
        sourceUrl: f.sourceUrl || null,
        verified: Boolean(f.sourceUrl),
      })),
    }),
    prisma.story.update({
      where: { id: story.id },
      data: {
        // FULL VIDEO V2 step 4 (CHAPTER_PLAN=off = as written): one named place is the exact shot of at most
        // 2 scenes ("Mount Everest" was the same shot 6 times on 2026-12-11); the others keep their own pictures.
        visualPlan: (story.format === "LONG" && chapterPlanOn() ? capNamedRepeats(research.visualPlan) : research.visualPlan) as unknown as Prisma.InputJsonValue,
        research: {
          summary: research.summary,
          facts: research.facts,
          thumbnailQuery: research.thumbnailQuery,
          focus: research.focus,
          broll: research.broll,
          // CONTENT RULES V3: the filmable subject and the opening (hero) picture.
          subject: research.subject ?? "",
          heroShot: research.heroShot ?? { query: "", mustShow: "" },
          // SUBJECT RULES: where the story happens and who the people in the pictures must be.
          place: research.place ?? "",
          people: research.people ?? "",
          // Cinematic look: the documentary colour grade of the whole video.
          grade: research.grade ?? "",
          // STORY MOOD: the feeling of the voice and the music.
          mood: research.mood ?? "",
          // Full video: its parts (each one can also become a short).
          chapters: research.chapters ?? [],
          // FULL VIDEO V2: the person the video is about, their photo check, and the moments that become shorts.
          person: research.person ?? "",
          personCheck,
          // PERSON SHORTS: the real headlines about the person (Google News), for the headline card.
          personHeadlines: packHeadlines(pack),
          // The web pages the research used (shown as "Source:" in politics videos).
          sources: sources.slice(0, 12),
          // SHORT FACTS: were the facts checked against real pages, and which numbers must not be said.
          factsChecked: shortCheck?.checked ?? false,
          avoidNumbers: shortCheck?.avoid ?? [],
        } as unknown as Prisma.InputJsonValue,
      },
    }),
  ]);

  await fanOut(storyId, run, JOB_NAMES.script);
};

/**
 * PERSON FIRST (PERSON_FIRST=off = not used): is the topic about one real person, and do we have a photo of them?
 * Free (Wikipedia, Wikidata, Commons), except one small AI request for a title that is not in English.
 * The name is saved in the topic's notes, so a retry does not ask again. Throws StopError when there is no photo.
 */
async function personBeforeResearch(story: {
  id: string;
  workspaceId: string;
  topicId: string;
  format: string;
  topic: { title: string; notes: string | null; category: string | null; myPictures: Prisma.JsonValue | null };
}): Promise<{ person: string; check: PersonCheck | null }> {
  if (!personFirstOn() || !personRulesFor(story.format) || story.topic.category === POLITICS_CATEGORY) return { person: "", check: null };
  const { person, costs } = await findTopicPerson(story.topic, () => assertGeminiQuota(story.workspaceId, 1).then(() => true, () => false));
  await recordCosts(story.workspaceId, story.id, costs);
  if (!person) return { person: "", check: null };
  console.log(`[person-first] "${story.topic.title}" is about ${person}: looking for real photos before the research.`);
  if (personFromNotes(story.topic.notes) !== person) {
    await prisma.topic.update({ where: { id: story.topicId }, data: { notes: notesWithPerson(story.topic.notes, person) } });
  }
  return { person, check: await checkPersonPhotos(story, person) };
}

/**
 * FULL VIDEO V2: count the free real photos of the person (Wikipedia + Commons) and "My pictures".
 * Returns the check to save (null when it does not apply). Throws StopError when there is no photo,
 * so the story stops with a clear reason on the dashboard and no money is spent on it.
 */
async function checkPersonPhotos(
  story: { format: string; topic: { category: string | null; myPictures: Prisma.JsonValue | null } },
  personRaw: string | undefined,
): Promise<PersonCheck | null> {
  const person = (personRaw ?? "").trim();
  // Full videos: PERSON_RULES. Shorts: PERSON_SHORTS (owner, 2026-12-16: the Kami Rita short had no photo of him).
  if (!person || !personRulesFor(story.format) || story.topic.category === POLITICS_CATEGORY) return null;
  const folder = await makeJobFolder();
  try {
    const photos = await findPersonPhotos(person, folder.dir, { max: 4, shareAlike: personShareAlikeOn() });
    const mine = Array.isArray(story.topic.myPictures) ? story.topic.myPictures.length : 0;
    const check: PersonCheck = { person, photos: photos.length, mine, gate: personGate(photos.length, mine) };
    console.log(`[person] "${person}": ${photos.length} free photo(s) + ${mine} of yours -> ${check.gate}`);
    if (check.gate === "stop") throw new StopError(personCheckNote(check));
    return check;
  } finally {
    await rm(folder.dir, { recursive: true, force: true }).catch(() => undefined);
  }
}

/**
 * PERSON SHORTS (PERSON_SHORTS=off = false): a short about one real person, which gets the full video's
 * person treatment: real photos, the number fix and 1-3 documentary cards.
 */
function isPersonShort(story: { format: string; research: Prisma.JsonValue | null; topic: { category: string | null } }): boolean {
  if (story.format !== "SHORT" || story.topic.category === POLITICS_CATEGORY || !personRulesFor("SHORT")) return false;
  return Boolean(((story.research as { person?: string } | null)?.person ?? "").trim());
}

/** Free requests left alone by the number fix of a normal short: the other language (script + one retry) and a spare. */
const GEMINI_REQUESTS_KEPT = 3;

/**
 * STORY NUMBER: the number both languages of a normal short say. Worked out again from the saved facts each time (the
 * same facts give the same number), so nothing new is saved. Null for other videos and for unchecked facts.
 */
function storyNumberOf(story: { format: string; research: Prisma.JsonValue | null; topic: { title: string; category: string | null } }): StoryNumber | null {
  const saved = story.research as { facts?: { claim: string }[]; factsChecked?: boolean } | null;
  if (!saved?.factsChecked || story.format !== "SHORT" || story.topic.category === POLITICS_CATEGORY || isPersonShort(story as Parameters<typeof isPersonShort>[0])) return null;
  return storyNumberFor((saved.facts ?? []).map((f) => f.claim), story.topic.title);
}

const script: Step = async (data) => {
  const variant = await prisma.variant.findUniqueOrThrow({
    where: { id: data.variantId },
    include: { story: { include: { topic: true } } },
  });
  const { story } = variant;
  await assertBudget(story.workspaceId);
  // SCRIPT STORE: the approved words, unchanged, no AI.
  if (await scriptFromStore(story.id, variant)) return then(data, JOB_NAMES.voice);
  await assertGeminiQuota(story.workspaceId, 1); // one script = 1 request
  await prisma.variant.update({ where: { id: variant.id }, data: { status: "GENERATING", lastError: null } });

  // Rebuild the Research object saved by the research step.
  const saved = story.research as unknown as (Pick<Research, "summary" | "facts" | "thumbnailQuery"> & { focus?: string; broll?: Research["broll"]; chapters?: Research["chapters"]; grade?: string; subject?: string; heroShot?: Research["heroShot"] }) | null;
  const visualPlan = story.visualPlan as unknown as Research["visualPlan"] | null;
  if (!saved || !visualPlan) throw new Error("Research is missing for this story.");
  // "Remake the Nepali video" writes a new script: a story from before the photo check is checked now.
  const savedPerson = saved as { person?: string; personCheck?: PersonCheck | null };
  if (personFirstOn() && savedPerson.person && !savedPerson.personCheck) await checkPersonPhotos(story, savedPerson.person);

  const personShort = isPersonShort(story);
  const storyNumber = storyNumberOf(story);
  // A checked story whose topic has no number of its own: no text is forced to open with one (2026-12-29).
  const checkedShort = Boolean((saved as { factsChecked?: boolean }).factsChecked) && story.format === "SHORT" && !personShort && story.topic.category !== POLITICS_CATEGORY;
  const numberFree = checkedShort && !storyNumber?.lead;
  if (numberFree) console.log(`[numbers] ${variant.language}: the topic has no number of its own, the opening is free`);
  else if (storyNumber) console.log(`[numbers] ${variant.language}: the story's number is ${storyNumber.lead} ("${storyNumber.claim}")`);
  // This script + one longer version, with the usual requests kept for the other language (only a spare when there is none).
  const others = await prisma.variant.count({ where: { storyId: story.id, id: { not: variant.id } } });
  const requestsKept = others ? GEMINI_REQUESTS_KEPT : 1;
  const mayAskLonger = await assertGeminiQuota(story.workspaceId, 2 + requestsKept).then(() => true, () => false);
  const { script, costs } = await writeScript({
    mayAskLonger,
    language: variant.language as Language,
    title: story.topic.title,
    format: story.format,
    research: {
      ...saved,
      thumbnailQuery: saved.thumbnailQuery ?? "",
      focus: saved.focus ?? "",
      broll: saved.broll ?? [],
      chapters: saved.chapters ?? [],
      grade: saved.grade ?? "",
      subject: saved.subject ?? "",
      heroShot: saved.heroShot ?? { query: "", mustShow: "" },
      place: (saved as { place?: string }).place ?? "",
      people: (saved as { people?: string }).people ?? "",
      visualPlan,
    },
    politics: story.topic.category === POLITICS_CATEGORY,
    personShort,
    avoidNumbers: (saved as { avoidNumbers?: string[] }).avoidNumbers,
    storyNumber: storyNumber?.lead
      ? { rule: storyNumberRule(storyNumber), hookOk: (line) => saysStoryNumber(line, storyNumber) }
      : numberFree
        ? { rule: storyNumberRule(storyNumber ?? { ...factsOnly(saved.facts.map((f) => f.claim)), headline: [] }) }
        : undefined,
    numberFree,
    // Real headlines: politics = the news the topic came from; a full video = the news pages its web search found;
    // a person short = the newest Google News headlines about the person.
    headlines: personShort
      ? ((saved as { personHeadlines?: { title: string; publisher: string }[] }).personHeadlines ?? []).map((h) => ({ title: h.title, publisher: h.publisher }))
      : story.topic.category === POLITICS_CATEGORY || story.format !== "LONG"
        ? ((story.topic.sources as TopicSource[] | null) ?? []).map((h) => ({ title: h.title, publisher: h.publisher }))
        : headlinesFromSources((saved as { sources?: { url: string; title: string }[] }).sources ?? []),
  });
  await recordCosts(story.workspaceId, story.id, costs);

  // FULL VIDEO V2 step 4 (CHAPTER_PLAN=off = only reported by the QC): a number the facts do not have is
  // rewritten now, before the voice is paid for. The Kami Rita video had 10 such numbers in Nepali.
  // PERSON SHORTS: a person short gets the same fix (a wrong count is the worst mistake in a record story).
  if ((story.format === "LONG" && chapterPlanOn()) || personShort) {
    const fixCosts = await fixScriptNumbers(script, variant.language as Language, saved.facts.map((f) => f.claim), undefined, null, {
      noSources: story.format === "LONG" && story.topic.category !== POLITICS_CATEGORY,
    });
    if (fixCosts.length) await recordCosts(story.workspaceId, story.id, fixCosts);
    if (story.topic.category !== POLITICS_CATEGORY && saved.facts.length) fixDescription(script, variant.language as Language, saved.facts.map((f) => f.claim));
  } else if ((saved as { factsChecked?: boolean }).factsChecked) {
    // SHORT FACTS: at most 1 more request, only when a wrong number is still there, and only when enough free
    // requests stay for the rest of the night. Otherwise the numbers are only reported (log + QC).
    const claims = saved.facts.map((f) => f.claim);
    // Nothing has to be kept for the other language when its script is already written (on 2026-12-25 the Nepali fix was
    // skipped to save requests for an English script that was finished).
    const otherWritten = (await prisma.scene.count({ where: { variant: { storyId: story.id, id: { not: variant.id } } } })) > 0;
    const mayAsk = await assertGeminiQuota(story.workspaceId, 1 + (otherWritten ? 0 : requestsKept)).then(() => true, () => false);
    if (mayAsk) {
      const fixCosts = await fixScriptNumbers(script, variant.language as Language, claims, script, storyNumber);
      if (fixCosts.length) await recordCosts(story.workspaceId, story.id, fixCosts);
    } else {
      script.cards = trueCards(script.cards, claims); // free: a card on screen must be true
      console.warn(`[numbers] ${variant.language}: lines not fixed by the AI, the free requests are needed for the other scripts.`);
    }
    // Without a number for the story, the facts themselves decide which numbers may be said.
    const wrong = keepStoryNumber(script, variant.language as Language, storyNumber ?? factsOnly(claims));
    // Never a voice with a number we know is wrong. This step runs again (when the free AI limit is used up: after its reset).
    if (wrong.length) throw new Error(`The ${variant.language} script says a number the facts do not have (scene ${wrong.join(", ")}). Writing it again.`);
  }

  // SHORT UPGRADES: a graphic needs checked facts, and only the numbers both languages may say.
  if (shortGraphicsFor({ format: story.format, politics: story.topic.category === POLITICS_CATEGORY, personShort })) {
    const claims = (saved as { factsChecked?: boolean }).factsChecked ? saved.facts.map((f) => f.claim) : [];
    script.newsCards = claims.length ? shortGraphics(script.newsCards, script.scenes.map((s) => s.order), (value) => trueOnScreen(value, storyNumber?.allowed ?? claims)) : [];
  }

  // The title, the thumbnail and the voice must say the same number (free, after the number fix).
  if (story.format === "SHORT" && story.topic.category !== POLITICS_CATEGORY && titleRulesOn()) agreeNumbers(script, variant.language as Language, storyNumber);

  // NEPALI SPELLING (2026-12-28): before the voice is made. One request to the light model, none of Flash's few.
  if (variant.language === "ne" && story.topic.category !== POLITICS_CATEGORY) {
    const spelling = await fixSpelling([script.title, script.thumbnailHeadline, script.description, ...script.hookLines, ...script.scenes.map((s) => s.text)]);
    if (spelling.costs.length) await recordCosts(story.workspaceId, story.id, spelling.costs);
    if (spelling.fixes.length) Object.assign(script, spellScript(script, spelling.fixes));
    if (spelling.costs.length) console.log(`[spelling] ne: ${spelling.fixes.map((f) => `"${f.wrong}" -> "${f.right}"`).join(", ") || "nothing to change"}`);
  }

  // Trending hashtags for this language (Google search through Gemini, 1 more free request).
  // If today's free limit is nearly used up, skip the search: the script's own hashtags are used.
  // FIX LIST (2026-12-10): a V3 short keeps only a few hashtags (subject, #nepal, our channel), so the trending search is
  // skipped (it saves 1 free Gemini request); the script's own subject tags are enough.
  const fixShort = contentRules() === "v3" && retentionRulesOn() && story.format === "SHORT" && story.topic.category !== POLITICS_CATEGORY;
  const searchAllowed = fixShort ? false : await assertGeminiQuota(story.workspaceId, 1).then(() => true, () => false);
  const tags = await findHashtags({
    language: variant.language as Language,
    format: story.format,
    title: script.title || story.topic.title,
    summary: saved.summary,
    scriptHashtags: script.hashtags,
    allowSearch: searchAllowed,
    // CONTENT RULES V3: 5 hashtags, all about what this video says and shows.
    v3VideoText:
      contentRules() === "v3" && story.topic.category !== POLITICS_CATEGORY
        ? [script.title, story.topic.title, saved.summary, saved.focus, saved.subject, script.topicChip, ...saved.facts.map((f) => f.claim), ...script.scenes.map((sc) => sc.text)].filter(Boolean).join("\n")
        : undefined,
  });
  await recordCosts(story.workspaceId, story.id, tags.costs);
  // Owner ask 2026-12-23: 5 hashtags, two of them our own channel. SOCIAL_TAGS=off = the 3 of the fix list.
  if (socialTagsOn()) tags.hashtags = postHashtags(tags.hashtags, variant.language as Language);
  else if (fixShort) tags.hashtags = limitHashtags(tags.hashtags, { language: variant.language as Language, brand: brandFor(variant.language as Language).hashtags });

  // Growth series ("Nepal Fact #12"): same title style, a "Follow for #13" pill, playlist line.
  const ep = seriesEpisodeOf(story.topic, variant.language as Language);
  if (ep) {
    script.title = seriesTitle(script.title || story.topic.title, ep.label);
    if (story.format === "SHORT") script.followText = ep.follow;
    script.description = `${script.description.trim()}\n\n${variant.language === "ne" ? `📺 सबै भाग: ${ep.playlist}` : `📺 All episodes: ${ep.playlist}`}`;
  }
  // V3 shorts: link to the previous episode of the same series (text only, in the description and the pinned comment).
  const previousEpisode = ep && story.format === "SHORT" && contentRules() === "v3" ? await previousEpisodeOf(story, variant.language as Language) : null;
  if (previousEpisode) script.description = `${script.description.trim()}\n${previousEpisodeLine(variant.language as Language, previousEpisode)}`;

  // Our own handles, saved too so the dashboard's Upload buttons post them (the copy text adds its own line).
  if (socialTagsOn()) script.description = `${script.description.trim()}\n\n${followLine(variant.language as Language)}`;

  // Owner's rule 2026-12-15: the POSTED text (title, description, hashtags) uses English digits 0-9, also on
  // the Nepali channel ("नेपाल फ्याक्ट #13"). Only these 3 fields change: the scenes (voice, subtitles), the
  // on-screen text in `style` and the thumbnail headline keep Nepali digits. TEXT_DIGITS=nepali = the old way.
  const posted = postTextDigits({ title: script.title, description: script.description, hashtags: tags.hashtags });

  // Replace the scenes (safe to run twice) and save title, description, hashtags.
  await prisma.$transaction([
    prisma.scene.deleteMany({ where: { variantId: variant.id } }),
    prisma.scene.createMany({
      // `order` is the visual plan's scene number (writeScript matched each line to its
      // picture), so the render step shows the right picture for every line.
      data: script.scenes.map((s) => ({
        variantId: variant.id,
        order: s.order,
        purpose: visualPlan[s.order - 1]?.purpose ?? null,
        text: s.text,
        // Pieces of the line with their own pictures (the picture changes on these words).
        parts: s.parts.length ? (s.parts as unknown as Prisma.InputJsonValue) : Prisma.JsonNull,
      })),
    }),
    prisma.variant.update({
      where: { id: variant.id },
      data: {
        title: posted.title,
        description: posted.description,
        hashtags: posted.hashtags,
        thumbnailHeadline: script.thumbnailHeadline,
        // Style V2 on-screen text (hook, topic chip, key words, number card, follow text).
        style: {
          hookLines: script.hookLines,
          hookHighlight: script.hookHighlight,
          topicChip: script.topicChip,
          emphasis: script.emphasis,
          cards: script.cards,
          followText: script.followText,
          popText: script.popText,
          payoffText: script.payoffText,
          previousEpisode,
          newsCards: script.newsCards,
          people: script.people,
          mentions: script.mentions,
          choices: script.choices,
          chapterTitles: script.chapterTitles,
          commentQuestion: script.commentQuestion,
          series: ep ? { id: ep.id, episode: ep.episode, label: ep.label, playlist: ep.playlist, color: ep.color, ink: ep.ink } : null,
        } satisfies V2Text as unknown as Prisma.InputJsonValue,
      },
    }),
  ]);

  await then(data, JOB_NAMES.voice);
};

/** STORY MOOD: the feeling of this story, the same for both languages. Null = off, or a news story (it stays neutral). */
function moodOf(story: { research: Prisma.JsonValue; topic: { title: string; category: string | null } }): StoryMood | null {
  if (!storyMoodOn() || story.topic.category === POLITICS_CATEGORY) return null;
  const saved = story.research as { mood?: string; focus?: string; subject?: string; summary?: string } | null;
  return storyMoodFor(saved?.mood, [story.topic.title, saved?.focus, saved?.subject, saved?.summary].filter(Boolean).join(" "));
}

/**
 * Voice: read every scene aloud, glue the audio together, and make subtitles
 * from the exact time of every word.
 * Saves: voice.wav, subtitles.srt, subtitles.vtt (in storage),
 *        a Voiceover row (with word times), a Subtitle row,
 *        and the start/end time of every scene.
 */
const voice: Step = async (data) => {
  const variant = await prisma.variant.findUniqueOrThrow({
    where: { id: data.variantId },
    include: { story: { include: { topic: true } }, scenes: { orderBy: { order: "asc" } } },
  });
  const { story } = variant;
  if (variant.scenes.length === 0) throw new Error("The script has no scenes to read.");

  const language = variant.language as Language;
  const characters = variant.scenes.reduce((n, s) => n + s.text.length, 0);
  // A different voice on every video: count the stories made before this one, and give
  // the English video the other voice. Story 1: Nepali Aoede, English Charon; story 2: the opposite...
  const storiesBefore = await prisma.story.count({ where: { createdAt: { lt: story.createdAt } } });
  // STORY MOOD: the feeling of this story (the same in both languages and in the music).
  const feeling = moodOf(story);
  // Nepal News & Politics: a calm news-reader voice instead of the lively storyteller.
  const mood = story.topic.category === POLITICS_CATEGORY ? "news" : (feeling ?? "default");
  if (feeling) console.log(`[mood] ${language}: ${feeling}`);
  let provider = getVoiceProvider(`#${storiesBefore + (language === "en" ? 1 : 0)}`, mood);
  if (provider.name !== "mock") await assertBudget(story.workspaceId); // kill switch + budget
  if (provider.name === "azure") await assertAzureFreeQuota(story.workspaceId, characters);

  let vo: Voiceover;
  try {
    // Gemini: check the free daily voice limit first (it is small, about 15 a day).
    if (provider.name === "gemini") await assertGeminiVoiceQuota(story.workspaceId, variant.scenes);
    vo = await makeVoiceover(provider, language, variant.scenes);
  } catch (err) {
    // Gemini's free voices are used up for today: use the backup voice so the video is not late.
    const fallback = voiceFallback(language);
    if (!(err instanceof VoiceQuotaError || err instanceof AIQuotaError) || provider.name !== "gemini") throw err;
    if (!fallback) throw err instanceof AIQuotaError ? err : new AIQuotaError(err.message, nextQuotaReset());
    console.log(`Gemini voice limit reached, using the backup voice (${fallback.name}) for this video.`);
    provider = fallback;
    vo = await makeVoiceover(provider, language, variant.scenes);
  }

  if (provider.name === "gemini") {
    if (feeling) vo = await clearVoice(vo);
    // Gemini gives no word times: the free Edge voice reads the same text and its times are moved to this voice.
    if (realWordTimesOn()) vo = await useRealWordTimes(vo, language, variant.scenes, edgeVoice());
  }

  // VOICE PACE (2026-12-24): one voice is much slower than the other, so the real length is brought to 25-30 s here.
  if (story.format === "SHORT" && story.topic.category !== POLITICS_CATEGORY && retentionRulesOn() && voicePaceOn() && provider.name !== "mock") {
    vo = await fitPace(vo, RETENTION_SECONDS);
  }

  // File names include the run number, so a retry never overwrites files
  // that an older run (or the dashboard) is still using.
  const folder = `stories/${story.id}/${language}/run-${data.run ?? 1}`;
  const audioKey = `${folder}/voice.wav`;
  const srtKey = `${folder}/subtitles.srt`;
  await Promise.all([
    saveFile(audioKey, vo.wav),
    saveFile(srtKey, vo.srt),
    saveFile(`${folder}/subtitles.vtt`, vo.vtt),
  ]);

  // Record real voices (Edge is free, but we still count its characters).
  // Gemini counts requests, because its free limit is "requests per day".
  if (provider.name !== "mock") {
    await recordCosts(story.workspaceId, story.id, [
      provider.name === "gemini"
        ? { provider: "gemini-tts", units: vo.requests, unitType: "requests", usd: 0 }
        : {
            provider: `${provider.name}-tts`,
            units: vo.characters,
            unitType: "characters",
            usd: provider.costUsd(vo.characters),
          },
    ]);
  }

  // Replace old rows (safe to run twice), then save the new ones together.
  await prisma.$transaction([
    prisma.voiceover.deleteMany({ where: { variantId: variant.id } }),
    prisma.subtitle.deleteMany({ where: { variantId: variant.id } }),
    prisma.voiceover.create({
      data: {
        variantId: variant.id,
        provider: provider.name,
        voice: provider.voiceFor(language),
        storageKey: audioKey,
        wordTimings: vo.words as unknown as Prisma.InputJsonValue,
      },
    }),
    prisma.subtitle.create({ data: { variantId: variant.id, storageKey: srtKey } }),
    ...vo.scenes.map((t) =>
      prisma.scene.update({
        where: { variantId_order: { variantId: variant.id, order: t.order } },
        data: { startMs: t.startMs, endMs: t.endMs },
      }),
    ),
    prisma.variant.update({ where: { id: variant.id }, data: { durationSec: vo.durationMs / 1000 } }),
  ]);

  await then(data, JOB_NAMES.thumbnail);
};

const thumbnail: Step = async (data) => {
  // The thumbnail is made together with the video in the render step
  // (it uses the same pictures), so this step only passes the job on.
  await then(data, JOB_NAMES.render);
};

/**
 * Render: make the real .mp4 and the thumbnail.
 *  1. Download the voice from storage into a job folder.
 *  2. Find a free stock clip for every scene (Pixabay or Pexels, if a key is set).
 *  3. Remotion draws the video: pictures + voice + title + subtitles.
 *  4. Upload video.mp4 and thumbnail.jpg to storage; save the rows.
 */
const render: Step = async (data) => {
  const variant = await prisma.variant.findUniqueOrThrow({
    where: { id: data.variantId },
    include: {
      story: { include: { topic: true } },
      scenes: { orderBy: { order: "asc" } },
      voiceovers: { orderBy: { createdAt: "desc" }, take: 1 },
    },
  });
  const { story } = variant;
  const voiceover = variant.voiceovers[0];
  if (!voiceover) throw new Error("There is no voiceover to put in the video.");
  if (!variant.durationSec) throw new Error("The voiceover length is unknown.");
  const language = variant.language as Language;
  const format = story.format;
  const renderJob = await prisma.renderJob.create({
    data: { variantId: variant.id, status: "RUNNING", attempts: 1 },
  });

  const job = await makeJobFolder();
  try {
    await writeFile(path.join(job.dir, "voice.wav"), await readFile(voiceover.storageKey));

    const words = (voiceover.wordTimings as unknown as WordTiming[] | null) ?? [];
    const durationMs = Math.round(variant.durationSec * 1000);

    // Pictures that follow the voice: every scene gets the picture planned for ITS line
    // (scene.order = number in the visual plan), shown exactly while that line is spoken.
    // A long line is split at a sentence end into two shots with two different clips,
    // so one picture never has to stay on screen for too long.
    const plan = (story.visualPlan as unknown as Research["visualPlan"] | null) ?? [];
    // FULL VIDEO: the pictures come from the shared plan only (not each language's own "parts"),
    // so the Nepali and the English video can share the same checked pictures (half the searches
    // and picture checks).
    const long = format === "LONG";
    const lineShots = planShots(
      variant.scenes.map((s) => ({
        order: s.order,
        text: s.text,
        startMs: s.startMs ?? 0,
        endMs: s.endMs ?? durationMs,
        parts: long ? null : ((s.parts as unknown as ScenePart[] | null) ?? null),
      })),
      words,
    );
    // STYLE V2: a shot longer than ~3 s is cut into ~2 s pieces; the extra pieces show
    // other on-topic pictures (people, places, maps... from the research "broll" list),
    // so the video keeps flowing instead of staying on one picture.
    // A FULL VIDEO always uses the new look (in wide 16:9). Its pictures change about every
    // 3-4 seconds (a short: every ~2 seconds), so a 5-minute video needs fewer searches.
    const v2 = long || (videoStyle() === "v2" && format === "SHORT");
    // CINEMATIC documentary look on top of Style V2 (VIDEO_LOOK=v2 turns it off).
    const cine = v2 && cinemaOn();
    // VIDEO IDEA of a locked script (direction.ts). Null for every other story.
    const direction = directionOf(story.research);
    const split = long ? splitFullVideo(lineShots) : v2 ? splitLongShots(lineShots, ...paceTimes(direction?.pace)) : lineShots.map((s) => ({ ...s, extra: false }));
    // FIX LIST (2026-12-10): on V3 shorts the picture changes exactly at 4 s (with the zoom + text pop).
    const beatCut = v2 && !long && contentRules() === "v3" && retentionRulesOn() && story.topic.category !== POLITICS_CATEGORY;
    // SHORT UPGRADES (2026-12-25): a new view about every 2 seconds until 8 s, where most viewers leave.
    const upgraded = beatCut && shortUpgradesOn();
    const shots = upgraded ? fastStart(cutAtBeat(split)) : beatCut ? cutAtBeat(split) : split;
    const broll = ((story.research as { broll?: { query: string; mustShow?: string }[] } | null)?.broll ?? []).filter((b) => b?.query);
    let nextBroll = 0;
    // No repeats: pictures used by other videos in the last 30 days are skipped (NO_REPEAT_DAYS).
    const recent = await recentPictureIds(story.workspaceId, story.id);
    // LEARNING: a picture that was wrong in an earlier video never comes back.
    for (const id of await wrongPictureIds(story.workspaceId)) recent.add(id);
    const used = new Set<number>(recent);
    const media: (FoundMedia | null)[] = [];
    // What the whole video is about: the picture check uses it to be strict
    // (a story about Nepal's flag never shows another country's flag).
    const baseFocus = (story.research as { focus?: string } | null)?.focus || story.topic.title;
    // SUBJECT RULES (SUBJECT_RULES=off = before): the picture check also knows WHERE the story is
    // and WHO the people must be (a Sherpa story never shows foreign climbers).
    const subjectOn = subjectRulesOn();
    const where = story.research as { place?: string; people?: string } | null;
    const subjectRule = subjectOn ? subjectCheckRule(where?.place ?? "", where?.people ?? "") : "";
    const focus = subjectRule ? `${baseFocus}. ${subjectRule}` : baseFocus;
    const nepalStory = /nepal/i.test(`${where?.place ?? ""} ${where?.people ?? ""}`) || isNepalTopic(`${story.topic.title} ${baseFocus}`);
    const visionBefore = visionRequests;
    const visionCostsBefore = visionCosts.length;
    // Full video: one picture search per plan scene / b-roll idea, shared by both languages.
    const shared = long ? sharedPictures(story.id, recent) : null;
    // FULL VIDEO V2 (PERSON_RULES=off = before): the person this full video is about. Their REAL photos
    // (Wikipedia + Commons, found once per story) show on the lines that name them, and their name is
    // never sent to the stock sites (stock sites have no real people: 32 wrong clips for "Kami Rita").
    // PERSON SHORTS (owner, 2026-12-16; PERSON_SHORTS=off = before): a short about one person does the same.
    const personShort = !long && isPersonShort(story);
    const person = (long && personRulesOn()) || personShort ? (story.topic.category !== POLITICS_CATEGORY ? ((story.research as { person?: string } | null)?.person ?? "").trim() : "") : "";
    const personPhotos = person ? await personPhotosFor(story.id, person, job.dir) : [];
    let personTurn = 0;
    const personShot = (): FoundMedia | null => {
      const photo = personPhotos[personTurn % Math.max(1, personPhotos.length)];
      if (!photo) return null;
      const k = personTurn++;
      // "#k": the same photo may come back later (another moment, another camera move);
      // the no-repeat check below must not drop it.
      return { file: photo.file, kind: "image", sourceUrl: `${photo.pageUrl}#${k}`, provider: "commons", id: 0, credit: photo.credit, fit: "contain" };
    };
    const noPerson = (q: string) => (person ? withoutPerson(q, person) : q);
    // CONTENT RULES V3 (shorts, not news): the subject is on screen the whole time, and the strongest
    // picture of it (the research's "hero shot") plays under the hook on frame 1.
    const v3Research = story.research as { subject?: string; heroShot?: { query?: string; mustShow?: string } } | null;
    // FULL VIDEO V3 (2026-12-31): a full video has the subject, the hero shot, the thumbnail idea and the video check too. `v3Render` = shorts only.
    const v3Subject = contentRules() === "v3" && v2 && story.topic.category !== POLITICS_CATEGORY;
    const v3Render = v3Subject && !long;
    const subject = v3Subject ? (v3Research?.subject ?? "").trim() : "";
    const subjectList = subject ? subjectWords(subject) : [];
    // The picture check also fails a picture where the subject is not clearly visible
    // (only when the line itself does not already name the subject).
    // (A full video has 60-90 pictures and each line its own thing to show: there the subject only fills a gap, see anotherView.)
    const withSubject = (mustShow: string) =>
      !long && subject && !namesSubject(mustShow, subjectList) ? `${mustShow}. ${subject} must be clearly visible in the picture` : mustShow;
    // LOCKED SCRIPT (script store): its approved picture plan decides what each photo shows (plan-pictures.ts).
    const locked = Boolean(subject) && Boolean(await scriptOfStory(story.id));
    /** Planned pictures of something else than the subject (file -> what it shows), for the video check and the report. */
    const plannedNames = new Map<string, string>();
    // SUBJECT RULES (D): never 3 photos in a row when a moving clip of the right thing exists.
    const preferClip = () => subjectOn && wantClipNext(media.map((m) => m?.kind ?? null));
    // RIGHT PLACE (2026-12-26; ON_SUBJECT=off = before): the full video about Muktinath opened with Namche Bazaar. A story
    // about a known place shows that place, not another one; frame 1 and the thumbnail must NAME it. See right-place.ts.
    const places = onSubjectOn() && !person && story.topic.category !== POLITICS_CATEGORY ? placesOfStory(v3Research?.subject ?? "", story.topic.title) : [];
    const place: RightPlace | undefined = places.length ? { places } : undefined;
    const samePlace: RightPlace | undefined = place && { ...place, strict: true };
    const placeName = places.map((x) => x.en[0]).join(" and ");
    const findOnce = (key: string, queries: string[], mustShow: string, name: string, seconds: number, where = place) => {
      const opts = { preferClip: preferClip(), subject: keepSubject && !key.endsWith("-own") && (!long || key.startsWith("subject-") || key === "hero") ? subject : undefined, place: where };
      return shared
        ? shared.find(key, (dir, used2) => findCheckedMedia(queries, mustShow, focus, format, dir, `m-${key}`, used2, Math.max(seconds, 4), opts), job.dir, name)
        : findCheckedMedia(queries, mustShow, focus, format, job.dir, name, used, seconds, opts);
    };
    // ON SUBJECT (ON_SUBJECT=off = before): a line with no picture of the subject gets ANOTHER VIEW OF THE SUBJECT, not
    // any picture that fits its words. Not for a person (their own photos) or a comparison (both sides are right).
    const keepSubject = onSubjectOn() && subjectList.length > 0 && !person && !isComparisonSubject(subject);
    let views = keepSubject ? subjectViews(subject, v3Research?.heroShot?.query, broll, nepalStory) : [];
    let nextView = 0;
    let at = 0; // the shot we are looking for now
    const anotherView = async (name: string, seconds: number): Promise<FoundMedia | null> => {
      while (views.length) {
        const view = views[nextView % views.length]!;
        const found = await findOnce(`subject-${nextView}-${view.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`, [view], `${subject}, clearly visible as the main subject`, name, seconds);
        if (found) {
          console.log(`[pictures] ${language} shot ${at + 1}: another view of the subject ("${view}")`);
          nextView++;
          return found;
        }
        // Nothing new for these words: never ask for them again (each search costs a picture check).
        views = views.filter((v) => v !== view);
      }
      return null;
    };
    /** `own` = the line NAMES this real thing, so its own picture is right even without the subject. */
    const find = async (key: string, queriesRaw: string[], mustShowPerson: string, name: string, seconds: number, own = false): Promise<FoundMedia | null> => {
      const queries = [...new Set(queriesRaw.map(noPerson).filter(Boolean))];
      const mustShowRaw = noPerson(mustShowPerson) || mustShowPerson;
      if (queries.length === 0) return null;
      if (planShowsOther(locked, mustShowRaw, subjectList)) {
        const { picture, planned } = await findPlanned<FoundMedia>({
          queries,
          subjectList,
          search: (q) => findOnce(`${key}-own`, q, mustShowRaw, name, seconds),
          // A named thing that was not found: the caller looks for the line's own picture next.
          fallback: keepSubject && !own ? () => anotherView(name, seconds) : undefined,
        });
        if (picture && planned) {
          plannedNames.set(picture.file, mustShowRaw);
          console.log(`[pictures] ${language} shot ${at + 1}: as the picture plan says ("${mustShowRaw.slice(0, 80)}")`);
        }
        return picture;
      }
      const mustShow = withSubject(mustShowRaw);
      const found = await findOnce(key, queries, mustShow, name, seconds);
      // A line about something else (yaks, a herder) can never show the subject too: when no picture
      // passed WITH the subject, look once more for what the line itself says (instead of every
      // later search failing the same way and the video repeating an earlier picture).
      if (found) return found;
      if (keepSubject && !own) {
        const view = await anotherView(name, seconds);
        if (view) return view;
        // The picture before stays a little longer. Too long = the line's own picture, as before.
        if (!heldTooLong(shots, media, at)) return null;
      }
      if (mustShow === mustShowRaw) return found;
      return findOnce(`${key}-own`, queries, mustShowRaw, name, seconds);
    };
    const hero = v3Subject && v3Research?.heroShot?.query?.trim() ? v3Research.heroShot : null;
    let heroUsed = false;
    // EVERY picture shows what ITS line talks about (owner's rule: hydropower line -> hydropower,
    // heritage line -> heritage, mountains -> mountains). A line split into pieces shows other views
    // of the SAME subject (altQuery / backupQuery), not a random b-roll idea of the whole topic.
    // Shorts may still use a b-roll idea as the very last choice; a full video repeats the line's
    // own picture instead (a right picture twice beats a wrong one).
    const extraCount = new Map<number, number>();
    // 1st choice: YOUR pictures ("My pictures" on the Ready page). They take the news-photo lines
    // first, then lines spread over the video. 2nd: a REAL news photo (Wikimedia Commons, with
    // PIB / PM India photos) for lines about the event itself. 3rd: stock video of the line's subject.
    // Pictures added on the Ideas page (before the story existed) are copied to the story once,
    // so they also show (and can be changed) on the Ready page.
    if (!story.myPictures && story.topic.myPictures) {
      story.myPictures = story.topic.myPictures;
      await prisma.story.update({ where: { id: story.id }, data: { myPictures: story.topic.myPictures as Prisma.InputJsonValue } });
    }
    const mine = ((story.myPictures as unknown as MyPicture[] | null) ?? []).filter((m) => m?.key);
    const mySpots = pictureSpots(plan.map((q) => Boolean(q?.newsPhoto?.trim())), mine.length, mine.map((m) => m.line));
    /** Your picture was added for exactly this line: it stays for the whole line. */
    const isPinned = (order: number) => { const k = mySpots.get(order); return k !== undefined && mine[k]?.line === order; };
    const myMedia = async (k: number, name: string): Promise<FoundMedia | null> => {
      const m = mine[k]!;
      try {
        let file = `${name}-mine${path.extname(m.key) || (m.kind === "video" ? ".mp4" : ".jpg")}`;
        await writeFile(path.join(job.dir, file), await readFile(m.key));
        if (m.kind === "video") file = await easyClip(job.dir, file);
        return { file, kind: m.kind, sourceUrl: "", provider: "mine", id: 0, credit: m.credit || undefined, fit: m.kind === "image" ? "contain" : undefined };
      } catch (err) {
        console.warn(`My pictures: could not read ${m.key} (${(err as Error).message}).`);
        return null;
      }
    };
    const newsUsed = new Set<string>();
    const news = (key: string, query: string, mustShow: string, name: string) => {
      const search = (dir: string, file: string) =>
        findNewsPhoto(query, dir, file, newsPhotoCheck(mustShow, focus), newsUsed).then((r) =>
          r ? { file: r.file, kind: "image" as const, sourceUrl: r.pageUrl, provider: "commons", id: 0, credit: r.credit, fit: "contain" as const } : null,
        );
      return shared ? shared.find(key, (dir) => search(dir, `m-${key}`), job.dir, name) : search(job.dir, name);
    };
    // CLIP FLOW (2026-12-28; CLIP_FLOW=off = before): moving clips of the subject carry the lines they fit; the other lines
    // get their pictures below, as before. A person, a comparison and the news keep their own way.
    /** CLIP FLOW: what each cut-in picture shows (its file -> "spotted deer"), for the video check. */
    const cutInNames = new Map<string, string>();
    // FIRST PICTURE (2027-01-01): the approved opening of a locked script was skipped as soon as a clip of the subject could
    // carry line 1 (the electric car short opened with an ordinary car). Now the opening is looked for first, and the clips carry
    // the rest. Not found: as before. A person, a known place and your own picture have their own rule for frame 1.
    const firstLine = [...variant.scenes].sort((a, b) => a.order - b.order)[0];
    // FIX A HELD VIDEO (docs/fix-held-video.md): the good pictures of the held video come back, only the wrong lines are searched.
    const fixes = plan as { fixedAt?: string }[];
    const kept = v3Render && cine && locked ? await loadKept<(typeof shots)[number] & { flow?: FlowLook }>(story.id, language, voiceover.storageKey, job.dir) : null;
    const searchLines = kept ? linesToSearch(kept, fixes) : null;
    const isKept = (order: number) => Boolean(searchLines && !searchLines.has(order));
    if (kept && searchLines) {
      for (const [i, m] of kept.media.entries()) if (m?.id && isKept(kept.shots[i]!.order)) used.add(m.id);
      for (const [file, show] of kept.planned) plannedNames.set(file, show);
      for (const [file, show] of kept.cutIns) cutInNames.set(file, show);
      console.log(`[fix] ${language}: new pictures for line ${[...searchLines].sort((a, b) => a - b).join(", ")}, the others stay`);
    }
    const opening = !(firstLine && isKept(firstLine.order)) && v3Render && locked && firstLine && !person && !samePlace && !mySpots.has(firstLine.order) ? await findOpening(firstLine.text) : null;
    const flow = !kept && v3Render && cine && keepSubject && clipFlowOn() ? await findFlow() : null;
    async function findOpening(hook: string): Promise<FoundMedia | null> {
      if (!hero) return null;
      const show = hero.mustShow?.trim() || hero.query!.trim();
      const found = await findCheckedMedia([hero.query!.trim()], show, focus, format, job.dir, "opening", used, 4, {
        preferClip: true,
        aim: true,
        hook,
        place,
        subject: namesSubject(show, subjectList) ? subject : undefined,
      });
      console.log(`[opening] ${language}: ${found ? `${found.kind} ${found.provider}:${found.id}` : "nothing found"} for "${show.slice(0, 80)}"`);
      if (found && planShowsOther(locked, show, subjectList)) plannedNames.set(found.file, show);
      return found;
    }
    /** A wrong face is worse than none: only the main photo of the person's own article, and the article must fit this story. */
    async function personPicture(person: string, dir: string, name: string): Promise<FoundMedia | null> {
      const article = await wikipediaText(person, 1500).catch(() => null);
      if (!article || (nepalStory && !/nepal/i.test(article.text))) return null;
      const photo = await findArticlePhoto(article.title, dir, name, { shareAlike: personShareAlikeOn() });
      return photo ? { file: photo.file, kind: "image", sourceUrl: photo.pageUrl, provider: "commons", id: 0, credit: photo.credit } : null;
    }
    /**
     * VERSUS ENDING (CLIP_FLOW=off = none): the photos of "tiger or deer?", cut for their half of the screen. Both or none: a side
     * without a sure photo, or an AI that did not answer, leaves the ending as it is.
     */
    async function findVersus() {
      const choices = (variant.style as Partial<V2Text> | null)?.choices ?? [];
      const last = [...variant.scenes].sort((a, b) => a.order - b.order).at(-1);
      if (choices.length !== 2 || !last) return null;
      const names = choices.map((c) => c.name).join(" or ");
      const times = versusTimes(choices, { startMs: last.startMs ?? 0, endMs: last.endMs ?? durationMs }, words, durationMs);
      if (!times) {
        console.log(`[versus] ${language}: "${names}" is not said clearly in the last line, the ending stays as it is`);
        return null;
      }
      // An animal or a person: both heads the same size (heads.ts). A lake or a temple: the best tall cut.
      type Half = FoundMedia & { head?: Head };
      const withHeads = choices.every((c) => c.kind === "animal" || c.kind === "person");
      let media: FoundMedia[] = [];
      const heads: Head[] = [];
      for (const [k, c] of choices.entries()) {
        const half = async (dir: string, usedIds: Set<number>, name: string): Promise<Half | null> => {
          const mustShow = `${c.name} itself (exactly this one, the real thing), large, bright and seen at once${c.kind === "animal" ? ", ONE animal, its face looking at the camera, the whole head, with some room around it" : ""}`;
          const noHead: FoundMedia[] = [];
          let fromSide: Half | null = null;
          for (let tries = 0; tries < (c.kind === "person" ? 1 : withHeads ? 3 : 2); tries++) {
            const photo =
              c.kind === "person"
                ? await personPicture(c.name, dir, `${name}-${tries}`)
                : await findCheckedMedia(namedQueries(c.name, [], "", nepalStory), mustShow, focus, format, dir, `${name}-${tries}`, usedIds, 4, { photosOnly: true, place: c.kind === "place" ? undefined : place });
            if (!photo) break;
            const head = withHeads ? await findHead(photo, dir, c.name) : null;
            const fits = Boolean(head && headShares(head, HALF));
            if (fits && head!.front) return { ...photo, head: head! };
            if (fits) fromSide ??= { ...photo, head: head! };
            if (withHeads) console.log(`[versus] ${c.name}: the head in ${photo.provider}:${photo.id || photo.file} is ${fits ? "seen from the side" : head ? "too big or too small" : "not whole"}`);
            noHead.push(photo);
          }
          if (fromSide) return fromSide;
          // No head that can be matched (or a lake, a temple): the best tall cut. subjectX is only there when the AI really looked.
          for (const photo of noHead.slice(0, 2)) {
            photo.subjectX = undefined;
            if ((await aimPhoto(photo, dir, c.name, focus, HALF)) && photo.subjectX !== undefined) return photo;
          }
          return null;
        };
        // Both languages of a story show the same two photos.
        const key = `versus-${c.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
        const found: Half | null = await (shared ? shared.find(key, (dir, ids) => half(dir, ids, `m-${key}`), job.dir, `versus-${k + 1}`) : half(job.dir, used, `versus-${k + 1}`)).catch((err: Error) => {
          console.warn(`[versus] ${c.name}: ${err.message.split("\n")[0]!.slice(0, 160)}`);
          return null;
        });
        if (!found) {
          console.log(`[versus] ${language}: no sure photo of "${c.name}" for half a screen, the ending stays as it is`);
          return null;
        }
        media.push(found);
        if (found.head) heads.push(found.head);
      }
      const crops = heads.length === 2 ? matchHeads([heads[0]!, heads[1]!], HALF) : null;
      media = await Promise.all(
        media.map((m, k) => {
          const head = (m as Half).head;
          const crop = crops ? crops[k]! : head ? cropHead(head, k === 0 ? 0 : 1, HALF) : null;
          return crop ? cropPhoto(m, job.dir, `versus-${k + 1}`, crop, HALF) : cutHalf(m, job.dir, `versus-${k + 1}`);
        }),
      );
      console.log(`[versus] ${language}: ${names} side by side from ${(times[0] / 1000).toFixed(1)} s${crops ? ", heads of the same size" : ""}`);
      return { choices, times, media };
    }
    async function findFlow() {
      const scenes = [...variant.scenes].sort((a, b) => a.order - b.order);
      const withCard = new Set(((variant.style as Partial<V2Text> | null)?.cards ?? []).map((c) => c.order));
      const lines = scenes.map((s, i) => ({ order: s.order, purpose: s.purpose, startMs: i ? (s.startMs ?? 0) : 0, endMs: scenes[i + 1]?.startMs ?? durationMs, card: withCard.has(s.order) }));
      const mentions = ((variant.style as Partial<V2Text> | null)?.mentions ?? []) as Mention[];
      // Your own picture, a real news photo and a named real thing are better than a general clip.
      const keep = new Set(
        lines
          .filter(({ order }) => {
            const p = plan[order - 1] as { newsPhoto?: string; named?: string; mustShow?: string } | undefined;
            const named = p?.named?.trim() ?? "";
            const other = (named && !namesSubject(named, subjectList)) || planShowsOther(locked, p?.mustShow ?? "", subjectList);
            return mySpots.has(order) || Boolean(fixes[order - 1]?.fixedAt) || Boolean(p?.newsPhoto?.trim()) || (other && !mentions.some((m) => m.order === order));
          })
          .map((l) => l.order),
      );
      if (opening) keep.add(lines[0]!.order);
      const search = (queries: string[], mustShow: string, name: string, seconds: number, opts: Parameters<typeof findCheckedMedia>[8]) =>
        findCheckedMedia([...new Set(queries.map((q) => q.trim()).filter(Boolean))].slice(0, 3), mustShow, focus, format, job.dir, name, used, seconds, opts);
      const flowMustShow = `${subject}, clearly visible and easy to recognise as the main subject, in its real place (an animal in a zoo, a cage or in front of a man-made wall fails)`;
      const pictureOf = async (m: Mention, k: number): Promise<FoundMedia | null> => {
        const name = `cut-${k + 1}`;
        // It is on screen for 2-4 seconds only: a small dark deer in a forest is not seen, and foreign soldiers do not guard a park in Nepal.
        const mustShow = `${m.name} itself (exactly this one, the real thing), large, bright and seen at once as the main thing in the picture (small, far away, dark or half hidden fails)${
          m.kind === "animal" ? "; its head and face are clearly seen (only a body, or a head cut off by the edge, fails)" : ""
        }${
          nepalStory && m.kind !== "animal" ? "; this is a story about Nepal: soldiers, police, people, buildings or vehicles that look like another country's (a foreign uniform, a desert) fail" : ""
        }${m.kind === "thing" && plan[m.order - 1]?.idea ? `; the narrator says "${plan[m.order - 1]!.idea}", so a picture that shows something else than that fails (soldiers on patrol: a parade, a ceremony or a portrait fails)` : ""}`;
        if (m.kind !== "person") return search(namedQueries(m.name, [], "", nepalStory), mustShow, name, 5, { preferClip: true, aim: true, place });
        return personPicture(m.name, job.dir, name);
      };
      const result = await findClipFlow({
        lines,
        words,
        keep,
        mentions,
        anyClipFirst: !samePlace,
        clip: async (line, k) => {
          const p = plan[line.order - 1];
          const first = line.order === lines[0]!.order;
          // The clip shows the subject itself. A line about soldiers and tigers has no clip with both.
          const ofLine = [first ? hero?.query : "", p?.visualQuery, p?.altQuery].map((q) => q?.trim() ?? "").filter((q) => q && namesSubject(q, subjectList));
          const queries = [...ofLine.slice(0, 1), views[k % Math.max(1, views.length)] ?? subject, ...ofLine.slice(1)];
          // A number stands over this line: a face that fills the screen would be under it.
          const room = line.card ? "; seen whole from some distance with free room above it (a face that fills the picture fails)" : "";
          const found = await search(queries, flowMustShow + room, `flow-${k + 1}`, 12, { clipsOnly: true, subject, place: first ? samePlace : place });
          if (!found) return null;
          await skipBlack([{ media: found, needSec: found.durationSec ?? 0 }], job.dir);
          return (await goodClipParts([found], job.dir, flowMustShow, focus, place))[0] ?? null;
        },
        picture: async (m, k) => {
          let found = await pictureOf(m, k);
          if (found?.kind === "image" && m.kind === "animal" && !(await aimPhoto(found, job.dir, m.name, focus, { width: 1080, height: 1920 }))) {
            // One more photo (the first one is in `used` now), then rather none.
            found = await pictureOf(m, k + 10);
            if (found?.kind === "image" && !(await aimPhoto(found, job.dir, m.name, focus, { width: 1080, height: 1920 }))) found = null;
          }
          // One more look at soldiers, a boat, a tool: the first check took a marching soldier for a patrol twice (28 Dec).
          const says = plan[m.order - 1]?.idea;
          if (found?.kind === "image" && m.kind === "thing" && says) {
            const really = `${m.name}, really doing or being what the narrator says: "${says}" (marching, a parade ground, a ceremony or a posed portrait FAILS for people at work)`;
            if (!(await aimPhoto(found, job.dir, really, focus, { width: 1080, height: 1920 }))) found = null;
          }
          if (found) cutInNames.set(found.file, m.name);
          return found;
        },
      });
      const clips = result ? new Set(result.clipOf.values()).size : 0;
      console.log(`[flow] ${language}: ${result ? `${clips} clip(s) carry ${result.orders.size} of ${lines.length} lines, ${result.shown.length - clips} other picture(s) cut in` : "no moving clip of the subject, pictures as before"}`);
      return result;
    }
    for (const [i, shot] of shots.entries()) {
      at = i;
      const p = plan[shot.order - 1];
      if (flow?.orders.has(shot.order)) {
        media.push(flow.clipOf.get(shot.order) ?? null);
        continue;
      }
      // Kept: its picture is joined below. Your own picture of this line: it stays on until the next line.
      if (isKept(shot.order) || (isPinned(shot.order) && (shot.extra || shot.part !== 0))) {
        media.push(null);
        continue;
      }
      const seconds = (shot.endMs - shot.startMs) / 1000;
      if (i === 0 && opening) {
        heroUsed = true;
        media.push(opening);
        continue;
      }
      // PERSON SHORTS: frame 1 (under the hook) = the person's REAL photo (your own picture for this line still wins).
      if (i === 0 && personShort && mySpots.get(shot.order) === undefined) {
        const face = personShot();
        if (face) {
          console.log(`[render] ${language} frame 1: real photo of ${person}`);
          heroUsed = true;
          media.push(face);
          continue;
        }
      }
      // RIGHT PLACE: frame 1 is a picture that its own site says is this place: first the planned shot, then the place itself.
      if (i === 0 && samePlace && mySpots.get(shot.order) === undefined) {
        const planned = [...new Set([hero?.query, p?.visualQuery].map((q) => q?.trim() ?? "").filter(Boolean))];
        const itself = `${placeName} itself, the real place, clearly visible`;
        const best =
          (planned.length ? await findOnce("place-hero", planned, hero?.mustShow || p?.mustShow || itself, `shot-${i + 1}`, seconds, samePlace) : null) ??
          (await findOnce("place-first", places.map((x) => `${x.en[0]} nepal`), itself, `shot-${i + 1}`, seconds, samePlace));
        if (best) {
          console.log(`[place] ${language} frame 1 shows ${placeName}`);
          heroUsed = Boolean(hero);
          media.push(best);
          continue;
        }
        console.warn(`[place] ${language}: no free picture that names ${placeName} for frame 1.`);
      }
      // V3: frame 1 = the hero shot (your own picture for this line still wins).
      if (i === 0 && hero && mySpots.get(shot.order) === undefined) {
        const queries = [...new Set([hero.query, p?.visualQuery].map((q) => q?.trim() ?? "").filter(Boolean))];
        const best = await find("hero", queries, `${hero.mustShow || hero.query}, as the BIG main subject that fills most of the picture`, `shot-${i + 1}`, seconds);
        if (best) {
          console.log(`[render] ${language} hero shot on frame 1: ${hero.query}`);
          heroUsed = true;
          media.push(best);
          continue;
        }
      }
      if (!shot.extra && shot.part === 0) {
        const k = mySpots.get(shot.order);
        const own = k === undefined ? null : await myMedia(k, `shot-${i + 1}`);
        if (own) {
          media.push(own);
          continue;
        }
        // FULL VIDEO V2: a line about the person shows their real photo.
        if (person && p?.newsPhoto?.trim() && personNameMatches(p.newsPhoto, person)) {
          const face = personShot();
          if (face) {
            media.push(face);
            continue;
          }
        }
        if (p?.newsPhoto?.trim()) {
          const real = await news(`n${shot.order}`, p.newsPhoto, p.mustShow || p.newsPhoto, `shot-${i + 1}`);
          if (real) {
            media.push(real);
            continue;
          }
        }
      }
      const clean = (list: (string | undefined)[]) => [...new Set(list.map((q) => q?.trim() ?? "").filter(Boolean))];
      // Extra pieces show the whole line's subject; a line part shows what that part names.
      const lineMustShow = shot.extra
        ? p?.mustShow || p?.visualQuery || shot.mustShow || shot.visualQuery || story.topic.title
        : shot.mustShow || (shot.part === 0 ? p?.mustShow : "") || shot.visualQuery || p?.visualQuery || story.topic.title;
      if (shot.extra) {
        const k = (extraCount.get(shot.order) ?? 0) + 1;
        extraCount.set(shot.order, k);
        // Take turns between the line's other views, so two pieces of one line differ.
        const views = clean([p?.altQuery, p?.backupQuery, p?.visualQuery]);
        const queries = views.length ? [...views.slice((k - 1) % views.length), ...views.slice(0, (k - 1) % views.length)] : [];
        let found = queries.length ? await find(`p${shot.order}-x${k}`, queries, lineMustShow, `shot-${i + 1}`, seconds) : null;
        if (!found && !long && broll.length) {
          const bi = nextBroll++ % broll.length;
          const b = broll[bi]!;
          found = await find(`b${bi}`, clean([b.query]), b.mustShow || b.query, `shot-${i + 1}`, seconds);
        }
        media.push(found);
        continue;
      }
      // SUBJECT RULES (B): the line NAMES one real thing ("Kali Gandaki river", "rhododendron"):
      // its exact name first, so the viewer sees THAT thing while the voice says it.
      const named = subjectOn && shot.part === 0 ? (p as { named?: string } | undefined)?.named?.trim() ?? "" : "";
      if (named) {
        const exact = await find(`p${shot.order}-named`, namedQueries(named, [], "", nepalStory), `${named} itself (exactly this one, the real thing)`, `shot-${i + 1}`, seconds, true);
        if (exact) {
          console.log(`[render] ${language} shot ${i + 1}: the named "${named}"`);
          media.push(exact);
          continue;
        }
      }
      const similar = subjectOn ? (p as { similar?: string } | undefined)?.similar?.trim() ?? "" : "";
      // A part of a line shows the thing that part names ("yak", "jungle") first.
      // The second shot of a long line uses the simpler backup words first, for variety.
      const planned = shot.part === 0 ? [p?.visualQuery, p?.altQuery, p?.backupQuery] : [p?.backupQuery, p?.altQuery, p?.visualQuery];
      // The video's title is a poor stock search; a full video never uses it.
      // (SUBJECT RULES: a named thing that was not found -> a similar real picture from the same country.)
      let queries = clean([shot.visualQuery, ...planned, named ? similar : undefined, long ? undefined : story.topic.title]);
      // CINEMATIC: ask the stock sites for the planned kind of shot first ("... aerial", "... macro close up").
      if (cine) queries = cinematicQueries(queries, shotTypeOf(p?.shot, p?.visualQuery));
      let found = await find(`p${shot.order}-${shot.part}`, queries, lineMustShow, `shot-${i + 1}`, seconds);
      if (!found && !long && v2 && broll.length) {
        // Short: nothing passed for this line, so show a variety picture of the same topic.
        const bi = nextBroll++ % broll.length;
        const b = broll[bi]!;
        found = await find(`b${bi}`, [b.query], b.mustShow || b.query, `shot-${i + 1}`, seconds);
      }
      media.push(found);
    }
    if (person) {
      const faces = media.filter((m) => m?.provider === "commons" && /#\d+$/.test(m.sourceUrl)).length;
      console.log(`[person] ${language}: "${person}" is on screen in ${faces} of ${media.length} shots (${personPhotos.length} real photo(s)).`);
    }
    // CINEMATIC: replace weak scenes instead of hiding them. A shot with no picture gets one more
    // try with an on-topic b-roll idea that is not used yet; if that also fails, the shot before
    // simply stays on screen longer (one continuous shot), never a copy of another shot's picture.
    let finalShots: ((typeof shots)[number] & { flow?: FlowLook })[] = shots;
    let finalMedia: (FoundMedia | null)[] = media;
    if (cine) {
      for (let i = 0; i < media.length; i++) {
        if (media[i] || !broll.length || flow?.orders.has(shots[i]!.order) || isKept(shots[i]!.order) || isPinned(shots[i]!.order)) continue;
        at = i;
        const seconds = (shots[i]!.endMs - shots[i]!.startMs) / 1000;
        for (let tries = 0; tries < Math.min(2, broll.length) && !media[i]; tries++) {
          const bi = nextBroll++ % broll.length;
          const b = broll[bi]!;
          media[i] = await find(`b${bi}-r${i}`, [b.query], b.mustShow || b.query, `shot-${i + 1}-r`, seconds);
        }
      }
      // No repeats: the same clip twice (it can happen across parts of one line) counts as empty.
      const seen = new Set<string>();
      for (let i = 0; i < media.length; i++) {
        const m = media[i];
        if (!m || flow?.orders.has(shots[i]!.order)) continue; // a flow clip comes back on purpose
        const id = m.id ? `${m.provider}:${m.id}` : m.sourceUrl || m.file;
        if (seen.has(id)) media[i] = null;
        else seen.add(id);
      }
      ({ shots: finalShots, media: finalMedia } = kept && searchLines ? joinKept(shots, media, kept, searchLines) : mergeEmptyShots(shots, media));
    }
    if (flow) {
      ({ shots: finalShots, media: finalMedia } = joinFlow(finalShots, finalMedia, flow, (f) => ({ ...shots.find((s) => s.order === f.order)!, startMs: f.startMs, endMs: f.endMs })));
      for (const m of flow.shown) if (!media.includes(m)) media.push(m); // saved for the credits and the 30-day no-repeat
    }
    if (kept) for (const m of finalMedia) if (m && !media.includes(m)) media.push(m); // the same: credits and no-repeat
    const versus = v3Render && cine && !long && clipFlowOn() ? await findVersus() : null;
    for (const m of versus?.media ?? []) media.push(m); // saved for the credits and the 30-day no-repeat
    if (places.length) console.log(`[place] ${language}: ${finalMedia.filter((m) => m?.tags && namesPlace(m.tags, places)).length} of ${finalMedia.length} shots name ${placeName}`);
    // SUBJECT PICTURES (2026-12-25): how many shots really show the subject, by the photo sites' own words.
    const subjectShots = keepSubject ? finalMedia.map((m) => Boolean(m) && (m!.provider === "mine" || plannedNames.has(m!.file) || tagsNameSubject(m!.tags ?? m!.sourceUrl, subject))) : null;
    if (subjectShots) {
      const shown = subjectShots.filter(Boolean).length;
      console.log(`[pictures] ${language}: ${shown} of ${subjectShots.length} shots show the subject "${subject}"${plannedNames.size ? " or what the picture plan asks for" : ""}`);
      // An automatic short with NOT ONE picture of its subject is not worth posting: stop here, so the story gives its place
      // back and another topic is made (daily-count.ts). Your own ideas are always made; the quality report warns you.
      // Sites or a picture check that did not answer (no pictures, unchecked pictures) are no reason to lose a video.
      const looked = finalMedia.some(Boolean) && finalMedia.every((m) => !m || (m as { checked?: boolean }).checked !== false);
      if (shown === 0 && looked && story.topic.source === "DIRECTOR") {
        throw new StopError(`No free picture of "${subject}" was found, so this video would not show its own subject. Another topic takes its place.`);
      }
    }
    // Still nothing? Keep the picture before (or after) on screen: a plain colour looks cheap.
    if (v2 && !cine) {
      for (let i = 0; i < media.length; i++) media[i] ??= media.slice(0, i).reverse().find(Boolean) ?? media.slice(i + 1).find(Boolean) ?? null;
    }

    // A stock clip that fades in from black showed a black screen (Muktinath, 1:09): play its part without black.
    const trimmed = await skipBlack(
      finalMedia.map((m, i) => (m?.kind === "video" && !finalShots[i]!.flow && !kept?.media.includes(m) ? { media: m, needSec: (finalShots[i]!.endMs - finalShots[i]!.startMs) / 1000 } : null)).filter((x) => x !== null),
      job.dir,
    );
    if (trimmed) console.log(`[clips] ${language}: ${trimmed} clip(s) had a black part; it is not shown`);

    // "Namaste Facts" in English videos, "नमस्ते फ्याक्ट्स" in Nepali videos (BRAND_NAME_* settings).
    const brandInfo = brandFor(language);
    const brand = brandInfo.name;
    const accent = process.env.VIDEO_ACCENT || BRAND_COLORS.marigold;
    // durationSec lets the video loop a short clip smoothly instead of freezing on its last frame.
    const toMedia = (m: FoundMedia | null | undefined) =>
      m
        ? {
            src: job.url(m.file),
            kind: m.kind,
            durationSec: m.durationSec,
            ...(m.atSec ? { atSec: m.atSec } : {}),
            ...(m.credit ? { credit: m.credit } : {}),
            ...(m.fit ? { fit: m.fit } : {}),
            ...(m.subjectZone ? { subjectZone: m.subjectZone } : {}),
            ...(m.subjectX !== undefined ? { subjectX: m.subjectX } : {}),
          }
        : null;

    const flowLook = ({ cutIn: _word, inset, ...look }: FlowLook) => ({ ...look, inset: inset ? toMedia(inset)! : undefined });

    const videoFile = path.join(job.dir, "video.mp4");
    const started = Date.now();
    /** Pictures the VIDEO CHECK took out of the video: never the thumbnail either. */
    const takenOut = new Set<string>();
    if (v2) {
      // STYLE V2: hook on frame 1 (no logo intro), music + sound effects, key-word stickers,
      // number card, follow pill in the middle and a loop ending (no like & follow card).
      // CINEMATIC: the camera plan (a move + a transition per shot, from the story, never random).
      const lineOf = new Map(variant.scenes.map((sc) => [sc.order, sc]));
      const autoCamera = cine
        ? planCamera(
            finalShots.map((s, i) => ({
              startMs: s.startMs,
              endMs: s.endMs,
              order: s.order,
              purpose: lineOf.get(s.order)?.purpose ?? null,
              shot: shotTypeOf(plan[s.order - 1]?.shot, plan[s.order - 1]?.visualQuery),
              extra: i > 0 && finalShots[i - 1]!.order === s.order,
              year: hasYear(lineOf.get(s.order)?.text ?? ""),
              photo: finalMedia[i]?.kind === "image",
            })),
          )
        : null;
      const camera = autoCamera ? directCamera(autoCamera, finalShots, plan as { move?: string; transition?: string }[]) : autoCamera;
      if (direction) console.log(`[video idea] ${language}: pace ${direction.pace || "normal"}${direction.thumbnail ? `, thumbnail "${direction.thumbnail.show.slice(0, 80)}"` : ""}${direction.testing ? `, tries: ${direction.testing}` : ""}`);
      // MAP ZOOM: only for a normal short about ONE known place of Nepal (the list has checked coordinates).
      const place = v3Render && !long && mapZoomOn() ? storyPlace(story.topic.title, variant.scenes.map((sc) => sc.text)) : null;
      const props = await prepareV2({
        job,
        language,
        audioFile: job.url("voice.wav"),
        durationMs,
        words,
        lines: variant.scenes.map((s) => ({ order: s.order, purpose: s.purpose, startMs: s.startMs ?? 0, endMs: s.endMs ?? durationMs })),
        shots: finalShots.map((s, i) => ({ startMs: s.startMs, endMs: s.endMs, media: toMedia(finalMedia[i]), ...(camera?.[i] ?? {}), ...(s.flow ? flowLook(s.flow) : {}) })),
        cutIns: finalShots.filter((s) => s.flow?.cutIn).map((s) => ({ startMs: s.startMs, endMs: s.endMs })),
        versus: versus && {
          startMs: versus.times[0],
          sides: [
            { media: toMedia(versus.media[0])!, label: versus.choices[0]!.label, atMs: versus.times[0] },
            { media: toMedia(versus.media[1])!, label: versus.choices[1]!.label, atMs: versus.times[1] },
          ],
        },
        text: variant.style as Partial<V2Text> | null,
        fallbackHook: variant.thumbnailHeadline || variant.title || story.topic.title,
        brand,
        brandTag: brandInfo.tag,
        ...politicsOnScreen(story, language),
        news: await prepareNews(story, language, variant.style as Partial<V2Text> | null, job.dir, job.url, long, !long && isPersonShort(story)),
        ...(long ? fullVideoExtras(story.research, variant.style as Partial<V2Text> | null, variant.scenes, language, durationMs) : {}),
        cinema: cine ? { grade: gradeFor((story.research as { grade?: string } | null)?.grade, `${baseFocus} ${story.topic.title}`) } : null,
        mood: (() => {
          const name = moodOf(story);
          return name ? { name, seed: story.id } : null;
        })(),
        // FIX LIST (2026-12-10): zoom + text pop at 4 s on V3 shorts (RETENTION_RULES=off = no beat).
        beat: v3Render && retentionRulesOn(),
        hookFirstFrame: upgraded,
        place,
        look: v3Render && !long ? lookFor(story.id) : "documentary",
      });
      if (place) console.log(`[map] ${language}: ${placeLabel(place, "en").name}, ${props.map ? `${(props.map.startMs / 1000).toFixed(1)}-${(props.map.endMs / 1000).toFixed(1)} s` : "no free time for the map"}`);
      if (cine) {
        // FINAL QUALITY CHECK (the 12 questions of the owner's master prompt). Weak scenes were
        // already replaced above; the report is saved with the video and printed in the log.
        // STORY NUMBER: the report then also shows a number that is true but not the one the other language says.
        const facts = storyNumberOf(story)?.allowed ?? ((story.research as { facts?: { claim: string }[] } | null)?.facts ?? []).map((f) => f.claim);
        const qc = qualityCheck({
          language,
          hookLines: props.hook.lines,
          shots: finalShots.map((s, i) => {
            const m = finalMedia[i];
            return {
              // CLIP FLOW: another part of the same clip is not a repeated picture.
              id: m ? `${m.id ? `${m.provider}:${m.id}` : m.sourceUrl || m.file}${s.flow ? `@${m.atSec ?? 0}` : ""}` : null,
              checked: Boolean(m && ((m as { checked?: boolean }).checked || m.provider === "mine" || m.provider === "commons")),
              lowRes: (m?.sharpness ?? 1) < 0.6,
              durationMs: s.endMs - s.startMs,
              transition: props.shots[i]?.transition,
            };
          }),
          ...(subjectShots ? { subject: { name: subject, shown: subjectShots.filter(Boolean).length, first: subjectShots[0] ?? false } } : {}),
          spokenLines: variant.scenes.map((sc) => sc.text),
          captionWords: words.map((w) => w.text),
          // English videos are checked against the English facts. Nepali lines say numbers as words, so the
          // number check only sees the card numbers there.
          facts,
          cards: props.cards.map((c) => c.big),
          lastPurpose: [...variant.scenes].sort((a, b) => a.order - b.order).at(-1)?.purpose ?? null,
          musicVolume: props.musicVolume,
          logoScale: 0.7,
          devanagari: language === "ne" ? devanagariShare(variant.scenes.map((sc) => sc.text).join(" ")) : undefined,
          v3: v3Render
            ? (() => {
                const hookText = [...variant.scenes].sort((a, b) => a.order - b.order)[0]?.text ?? "";
                return { hookStrong: hookIsStrong(hookText), hookText, heroFirst: (heroUsed || Boolean(kept?.heroUsed && firstLine && isKept(firstLine.order))) && Boolean(finalMedia[0]), title: variant.title ?? "" };
              })()
            : undefined,
        });
        console.log(`[render] ${language} ${qcSummary(qc)}`);
        // SUBJECT RULES (D): how much of the video moves (goal: at least 1 shot in 3).
        console.log(`[render] ${language} moving clips: ${Math.round(clipShare(finalMedia.map((m) => m?.kind ?? null)) * 100)}% of shots`);
        await prisma.variant.update({
          where: { id: variant.id },
          data: { style: { ...((variant.style as Record<string, unknown> | null) ?? {}), qc } as unknown as Prisma.InputJsonValue },
        });
      }
      const raw = path.join(job.dir, "video-raw.mp4");
      const shown = upgraded ? { ...props, shots: reframeHeld(props.shots) } : props;
      if (upgraded) {
        const early = <T extends { startMs: number }>(list: T[]) => list.filter((s) => s.startMs < FAST_UNTIL_MS).length;
        console.log(`[first 8 s] ${language}: ${early(shown.shots)} views from ${early(props.shots)} pictures`);
      }
      // PHOTO DEPTH: the photos of a short move like a filmed scene (PHOTO_DEPTH=off = flat, as before).
      await renderVideoV2(long ? shown : await addPhotoDepth(shown, job), raw);
      // VIDEO CHECK (2026-12-27; VIDEO_CHECK=off = before): the AI looks at the finished video before it can be Ready.
      const checkMode = v3Subject && visionCheckOn() && process.env.GEMINI_API_KEY ? videoCheckMode() : "off";
      if (checkMode !== "off") {
        const trusted = new Set(finalMedia.filter((m) => m && (m.provider === "mine" || (person && m.provider === "commons"))).map((m) => job.url(m!.file)));
        // The clips of the subject run on under every line, on purpose, and their stills were checked. A framed photo is a person's own.
        for (const m of flow?.clipOf.values() ?? []) trusted.add(job.url(m.file));
        for (const file of kept?.clips ?? []) trusted.add(job.url(file));
        const sides = versus && props.versus ? [{ startMs: versus.times[0], endMs: durationMs + 300, name: `a split screen, ${versus.choices[0]!.name} on the left and ${versus.choices[1]!.name} on the right` }] : [];
        const cutIns = [...sides, ...finalShots.flatMap((s, i) => {
          const file = finalMedia[i]?.file ?? "";
          const name = s.flow?.cutIn ? cutInNames.get(file) : plannedNames.get(file);
          return name ? [{ startMs: s.startMs, endMs: s.endMs, name }] : [];
        })];
        const checked = await checkAndFix({
          props,
          mode: checkMode,
          trusted: (src) => trusted.has(src),
          look: (p) =>
            lookAtVideo(
              raw,
              p,
              {
                full: long,
                subject: subject || story.topic.title,
                facts: ((story.research as { facts?: { claim: string }[] } | null)?.facts ?? []).map((f) => f.claim),
                lines: variant.scenes.map((s) => ({ startMs: s.startMs ?? 0, endMs: s.endMs ?? durationMs, text: s.text })),
                cutIns,
                // A script with an approved picture plan: the judge knows what each line asked for, with its "Not ..." words.
                planned: locked
                  ? [...variant.scenes].sort((a, b) => a.order - b.order).flatMap((s, i) => {
                      const show = plan[i]?.mustShow?.trim();
                      return show ? [{ startMs: s.startMs ?? 0, endMs: s.endMs ?? durationMs, show }] : [];
                    })
                  : undefined,
              },
              path.join(job.dir, "look"),
            ),
          render: async (p) => {
            console.log(`[video check] ${language}: rendering once more without the fault`);
            // Its own file names: the first video's depth clips have other lengths.
            await renderVideoV2(long ? p : await addPhotoDepth(upgraded ? { ...p, shots: reframeHeld(p.shots) } : p, job, undefined, "again-"), raw);
          },
        });
        console.log(`[video check] ${language}: ${checked.state}${checked.note ? ` · ${checked.note}` : ""}`);
        const keptNow = new Set(checked.props.shots.map((s) => s.media?.src));
        for (const m of finalMedia) if (m && !keptNow.has(job.url(m.file))) takenOut.add(m.file);
        // Held: the pictures that are still wrong never come back either (until 2027-01-02 only the ones taken out were remembered).
        // Only what stood there from the start: a picture that was made longer over its neighbour's line is still right for its own line.
        const atFirst = new Set(faultPictures(props, checked.faults ?? []));
        const wrong = new Set(faultPictures(checked.props, checked.faults ?? []).filter((src) => atFirst.has(src)));
        const shownFirst = new Set(props.shots.map((s) => s.media?.src));
        // LEARNING: the next videos and the script project hear about it (docs/platform-checks.md).
        if (checked.state === "fixed" || checked.state === "held" || checked.state === "warn") {
          await rememberMistake(story.workspaceId, variant.id, {
            at: new Date().toISOString(),
            topic: story.topic.title,
            language,
            state: checked.state,
            note: checked.note,
            // Only pictures the check called wrong: an extra text that went takes no picture with it.
            pictures: /wrong picture/.test(checked.note) ? [...new Set([...finalMedia, ...finalShots.map((s) => (s.flow?.inset && wrong.has(job.url(s.flow.inset.file)) ? s.flow.inset : null))].flatMap((m) => (m && m.provider !== "mine" && (wrong.has(job.url(m.file)) || (shownFirst.has(job.url(m.file)) && !keptNow.has(job.url(m.file)))) ? [`${m.provider}:${m.id}`] : [])))] : [],
          });
        }
        if (checked.state === "held") {
          const seen = visionRequests - visionBefore;
          await recordCosts(story.workspaceId, story.id, [{ provider: "gemini-vision", units: seen, unitType: "requests", usd: 0 }]);
          const faults = checked.faults ?? [];
          // The Scripts page reads the exact times from here.
          const now = await prisma.variant.findUnique({ where: { id: variant.id }, select: { style: true } }); // the quality report was added to it above
          await prisma.variant.update({ where: { id: variant.id }, data: { style: { ...((now?.style as Record<string, unknown> | null) ?? {}), held: faults } as unknown as Prisma.InputJsonValue } });
          if (v3Render && cine && locked && !versus) {
            const shownInsets = new Set(checked.props.shots.map((s) => s.inset?.src));
            const gone = new Set([...finalMedia, ...finalShots.map((s) => s.flow?.inset)].flatMap((m) => (m && (takenOut.has(m.file) || wrong.has(job.url(m.file))) ? [m.file] : [])));
            for (const s of finalShots) if (s.flow?.inset && !shownInsets.has(job.url(s.flow.inset.file))) gone.add(s.flow.inset.file);
            await saveKept(story.id, language, job.dir, {
              voiceKey: voiceover.storageKey,
              savedAt: new Date().toISOString(),
              ...withoutGone(finalShots, finalMedia, gone),
              // The lines with a fault, and every line that lost its picture in the check.
              wrong: [...new Set([...faultLines(faults.filter((f) => f.kind === "wrong_picture"), variant.scenes, []).map((f) => f.order), ...finalShots.flatMap((s, i) => (gone.has(finalMedia[i]?.file ?? "") ? [s.order] : []))])],
              planned: [...plannedNames],
              cutIns: [...cutInNames],
              clips: [...[...(flow?.clipOf.values() ?? [])].map((m) => m.file), ...(kept?.clips ?? [])],
              heroUsed,
            });
          }
          throw new HeldError(`the AI looked at the finished ${language === "ne" ? "Nepali" : "English"} video and saw ${checked.note}.`);
        }
      }
      if (!(await normaliseLoudness(raw, videoFile))) await copyFile(raw, videoFile);
    } else {
      await renderVideo(
        {
          format,
          language,
          title: variant.thumbnailHeadline || (language === "ne" && variant.title ? nepaliDigits(variant.title) : variant.title) || story.topic.title,
          audioFile: job.url("voice.wav"),
          durationMs,
          brand,
          brandTag: brandInfo.tag, // always a string: "" = no label (see Root.tsx)
          accent,
          scenes: shots.map((s, i) => ({ startMs: s.startMs, endMs: s.endMs, text: s.text, media: toMedia(media[i]) })),
          // The "like and follow" card with the platform logos appears when the narrator
          // starts asking for it (the call-to-action line), or for the last 3.5 seconds.
          ctaStartMs:
            [...variant.scenes].reverse().find((s) => s.purpose === "call_to_action")?.startMs ?? Math.max(0, durationMs - 3500),
          cues: buildCues(words),
          // Word Pop subtitles need the time of every word.
          words,
          subtitleStyle: process.env.SUBTITLE_STYLE === "classic" ? "classic" : "word-pop",
          // Short animated intro with the channel name and a sound (INTRO_* settings).
          intro: await prepareIntro(language, job),
        },
        videoFile,
        (p) => console.log(`[render] ${language} ${Math.round(p * 100)}%`),
      );
    }
    console.log(`[render] ${language} video made in ${Math.round((Date.now() - started) / 1000)} s`);

    // Thumbnail: ONE picture in the video's own shape (owner's rule, 2026-12-02):
    //   short video -> 1080x1920 (9:16, Shorts / Reels / TikTok)
    //   full video  -> 1280x720 (16:9, YouTube)
    // It uses a photo of the video's main subject (the research step picks the search words).
    // No photo found: a frame from the first clip.
    const research = story.research as { thumbnailQuery?: string } | null;
    // V3: the thumbnail shows the same hero subject as frame 1, so title, thumbnail and video match.
    const thumbQuery = hero?.query?.trim() || research?.thumbnailQuery || plan[0]?.visualQuery || story.topic.title;
    // SUBJECT RULES (owner, 2026-12-07): the thumbnail photo is NEVER one of the pictures in this
    // video (it skips every picture the video uses, not only older videos' pictures), and a tall
    // thumbnail keeps everything inside the middle 3:4 that profile grids show.
    const photoIds = new Set<number>(subjectOn ? [...recent, ...used, ...finalMedia.map((m) => m?.id ?? 0).filter(Boolean)] : recent);
    // Picture check: the photo must really show the subject (no wrong place, no fake faces).
    const thumbCheck = { mustShow: hero?.mustShow?.trim() || thumbQuery, topic: story.topic.title, subject: keepSubject ? subject : undefined, place: samePlace };
    const mainSize = mainThumbnailSize(format);
    const tall = mainSize === "shorts";
    // Other words for the same subject: used when the first words only find photos the video already uses.
    const thumbQueries = [
      ...new Set(
        [thumbQuery, ...(subjectOn ? [research?.thumbnailQuery, v3Research?.subject, story.topic.title] : [])]
          .map((q) => q?.trim() ?? "")
          .filter(Boolean),
      ),
    ];
    // First a photo in the right shape; only if none is found, try the other shape.
    let thumbPhoto: FoundMedia | null = null;
    // PERSON SHORTS (owner OK'd 2026-12-16: "his real photo with 32"): the thumbnail is a real photo of the
    // person, the last one found (frame 1 uses the first, so with 2+ photos the thumbnail shows another one).
    const thumbFace = personShort ? personPhotos[personPhotos.length - 1] : undefined;
    if (thumbFace) {
      thumbPhoto = { file: thumbFace.file, kind: "image", sourceUrl: thumbFace.pageUrl, provider: "commons", id: 0, credit: thumbFace.credit };
      console.log(`[render] ${language} thumbnail: real photo of ${person}`);
    }
    // VIDEO IDEA: the thumbnail's own picture comes first. None is free: the same photo search as before.
    const idea = thumbFace ? undefined : direction?.thumbnail;
    if (idea) {
      const check = { ...thumbCheck, mustShow: idea.show, subject: planShowsOther(locked, idea.show, subjectList) ? undefined : thumbCheck.subject };
      thumbPhoto = await inBothShapes(tall, (upright) => findPhoto(idea.search, upright, job.dir, upright === tall ? "thumb-photo" : "thumb-photo-other", photoIds, check));
      console.log(`[video idea] ${language} thumbnail: ${thumbPhoto ? "the planned picture" : "no free photo of the planned picture, the usual search is used"}`);
    }
    for (const q of thumbFace || thumbPhoto ? [] : thumbQueries) {
      thumbPhoto =
        (await findPhoto(q, tall, job.dir, "thumb-photo", photoIds, thumbCheck)) ??
        (await findPhoto(q, !tall, job.dir, "thumb-photo-other", photoIds, thumbCheck));
      if (thumbPhoto) break;
    }
    // RIGHT PLACE: a place that is hard to show as asked ("the flame of Muktinath") still has photos of itself.
    if (!thumbPhoto && samePlace) {
      const itself = { ...thumbCheck, mustShow: `${placeName} itself, the real place` };
      for (const x of places) {
        thumbPhoto ??=
          (await findPhoto(`${x.en[0]} nepal`, tall, job.dir, "thumb-photo", photoIds, itself)) ??
          (await findPhoto(`${x.en[0]} nepal`, !tall, job.dir, "thumb-photo-other", photoIds, itself));
      }
    }
    if (subjectOn && !thumbPhoto) console.warn(`[render] ${language} thumbnail: no new photo of the subject; using a frame of the video.`);
    // (a frame of the place itself when the video has one: the first frame became all 8 Muktinath thumbnails)
    const firstClip = (places.length ? media.find((m) => m?.tags && !takenOut.has(m.file) && namesPlace(m.tags, places)) : null) ?? media.find((m) => m && !takenOut.has(m.file)) ?? null;
    if (places.length && !thumbPhoto && !(firstClip?.tags && namesPlace(firstClip.tags, places))) console.warn(`[place] ${language} thumbnail: no picture names ${placeName}; look at it before you post.`);
    const clipFrame: Media | null = firstClip ? { ...toMedia(firstClip)!, atSec: (firstClip.atSec ?? 0) + 1.5 } : null;
    const thumbEp = seriesEpisodeOf(story.topic, language);
    const thumbSeries = thumbEp ? { label: thumbEp.label, color: thumbEp.color, ink: thumbEp.ink } : null;
    // One of 5 styles (number / question / cinematic / close-up / Nepal map), rotated per story.
    // The title now has English digits (posted text); the thumbnail keeps Nepali digits on the Nepali video.
    const thumbHeadline = variant.thumbnailHeadline || (language === "ne" && variant.title ? nepaliDigits(variant.title) : variant.title) || story.topic.title;
    const thumbStyle = pickThumbnailStyle({
      headline: thumbHeadline,
      seed: story.id,
      topic: `${story.topic.title} ${thumbQuery}`,
      hasPicture: Boolean(thumbPhoto ?? clipFrame),
      forced: process.env.THUMBNAIL_STYLE,
    });
    console.log(`[render] ${language} thumbnail: ${mainSize} size, style ${thumbStyle}`);
    const thumbFile = path.join(job.dir, "thumbnail.jpg");
    const thumbCompact = (process.env.THUMB_TEXT ?? "").trim().toLowerCase() !== "big";
    // FULL PHOTO (owner, 2026-12-22): one sharp photo edge to edge, no blur bands. THUMB_LOOK=old = the look before.
    const thumbFull = (process.env.THUMB_LOOK ?? "").trim().toLowerCase() !== "old";
    // THUMB DEPTH: a number in the headline may stand behind the subject (THUMB_DEPTH=off = as before).
    const thumbProps = await addThumbnailDepth(
      {
        format,
        size: mainSize,
        language,
        headline: thumbHeadline,
        style: thumbStyle,
        media: thumbPhoto ? toMedia(thumbPhoto) : clipFrame,
        brand,
        brandTag: brandInfo.tag, // always a string: "" = no label (see Root.tsx)
        accent,
        // Growth series: the same coloured "NEPAL FACT #12" badge on every episode.
        ...(thumbSeries ? { series: thumbSeries } : {}),
        ...(subjectOn ? { safe: true } : {}),
        // SMALL TEXT (2026-12-11): smaller words, plain number, clean Nepali font. THUMB_TEXT=big = old look.
        ...(thumbCompact ? { compact: true } : {}),
        ...(thumbFull ? { fullPhoto: true, textBlur: true } : {}),
      },
      job,
    );
    await renderThumbnail(thumbProps, thumbFile);

    // Upload. The run number in the folder keeps a retry from overwriting older files.
    const folder = `stories/${story.id}/${language}/run-${data.run ?? 1}`;
    const videoKey = `${folder}/video.mp4`;
    const thumbKey = `${folder}/thumbnail.jpg`;
    await saveFile(videoKey, await readLocal(videoFile));
    await saveFile(thumbKey, await readLocal(thumbFile));
    // Optional: also keep a copy here (GitHub shows them as a download, so you can watch them).
    if (process.env.VIDEO_COPY_DIR) {
      await mkdir(process.env.VIDEO_COPY_DIR, { recursive: true });
      const name = `${story.topic.title}-${language}`.replace(/[^\p{L}\p{N}]+/gu, "-").slice(0, 80);
      await copyFile(videoFile, path.join(process.env.VIDEO_COPY_DIR, `${name}.mp4`));
      await copyFile(thumbFile, path.join(process.env.VIDEO_COPY_DIR, `${name}.jpg`));
    }

    // The picture check uses free Gemini requests: show them on the costs page.
    const visionUsed = visionRequests - visionBefore;
    if (visionUsed > 0) await recordCosts(story.workspaceId, story.id, [{ provider: "gemini-vision", units: visionUsed, unitType: "requests", usd: 0 }]);
    // Picture checks done by Claude cost a little money: record them too.
    const claudeVision = visionCosts.slice(visionCostsBefore);
    if (claudeVision.length > 0) {
      const usd = claudeVision.reduce((sum, c) => sum + c.usd, 0);
      const units = claudeVision.reduce((sum, c) => sum + c.units, 0);
      await recordCosts(story.workspaceId, story.id, [{ provider: `${claudeVision[0]!.provider}:vision`, units, unitType: "tokens", usd }]);
    }

    // Remember where each clip came from (credits).
    const assets = await Promise.all(
      media.map((m) =>
        m
          ? prisma.asset.create({
              data: {
                workspaceId: story.workspaceId,
                type: m.kind === "video" ? "VIDEO" : "IMAGE",
                storageKey: `${m.provider}:${m.id}`,
                license: licenceOf(m.provider),
                sourceUrl: m.sourceUrl,
                // Lets the other language of this story reuse the same pictures (see recent-pictures.ts).
                tags: [`story:${story.id}`],
              },
            })
          : null,
      ),
    );

    // Unsplash / Wikimedia photos need a credit: one "📷 Photos: ..." line in the description.
    const photoCredits = [...media, thumbPhoto].map((m) => m?.creditLine ?? "").filter(Boolean);
    // Full video: the chapter times go in the description, so YouTube shows the chapters.
    const withTimes = long ? withChapterTimes(variant.description, story.research, variant.style as Partial<V2Text> | null, variant.scenes, language, durationMs) : variant.description;
    const described = withPhotoCredits(withTimes, photoCredits, language);
    const newDescription = described !== (variant.description ?? "").trimEnd() ? described : undefined;

    await prisma.$transaction([
      ...variant.scenes.map((s) => {
        const first = shots.findIndex((shot) => shot.order === s.order);
        return prisma.scene.update({ where: { id: s.id }, data: { assetId: (first >= 0 ? assets[first]?.id : null) ?? null } });
      }),
      prisma.thumbnail.deleteMany({ where: { variantId: variant.id } }),
      prisma.thumbnail.create({
        data: { variantId: variant.id, storageKey: thumbKey, headline: variant.thumbnailHeadline, sizes: [] },
      }),
      prisma.renderJob.update({ where: { id: renderJob.id }, data: { status: "DONE", outputKey: videoKey } }),
      prisma.variant.update({
        where: { id: variant.id },
        data: {
          status: "READY",
          outputKey: videoKey,
          lastError: null,
          // Shorts cut from an older version of this full video do not belong to the new one.
          ...(long ? { clips: Prisma.DbNull } : {}),
          ...(newDescription !== undefined ? { description: newDescription } : {}),
        },
      }),
    ]);
  } catch (err) {
    await prisma.renderJob.update({
      where: { id: renderJob.id },
      data: { status: "FAILED", error: String((err as Error).message).slice(0, 500) },
    });
    throw err;
  } finally {
    await job.remove();
  }
  await dropKept(story.id, language); // a good video needs no kept pictures
  await settleStory(data.storyId); // when BOTH languages are done, the story is ready
};

/**
 * Publish: both videos are ready, so put them in the upload queue
 * (auto mode) or the approval list (approval mode). Manual mode does nothing here.
 * The actual uploads happen in the upload run after the videos are made
 * (`pnpm --filter @dualflow/worker upload`), at each channel's next free time slot.
 */
const publish: Step = async ({ storyId }) => {
  await planStory(storyId);
};

export const steps: Record<JobName, Step> = { research, script, voice, thumbnail, render, publish };

/**
 * Nepal Politics videos: the series name as the topic chip ("PM Files") and a small
 * "Source: ..." line, from the news the topic came from and the research's sources.
 */
function politicsOnScreen(
  story: { research: Prisma.JsonValue; topic: { category: string | null; series: string | null; episode?: number | null; sources: Prisma.JsonValue } },
  language: Language,
): { source?: string; seriesChip?: string } {
  if (story.topic.category !== POLITICS_CATEGORY) {
    // Growth series: "Nepal Fact #12" as the small series pill in the video.
    const ep = seriesEpisodeOf(story.topic, language);
    return ep ? { seriesChip: ep.label } : {};
  }
  const saved = (story.research ?? {}) as { facts?: { sourceUrl?: string }[]; sources?: { url: string; title: string }[] };
  const news = (story.topic.sources as TopicSource[] | null) ?? [];
  const line = sourceLine(language, [
    ...news.map((n) => ({ publisher: n.publisher, url: n.url })),
    ...(saved.sources ?? []).map((s) => ({ url: s.url, title: s.title })),
    ...(saved.facts ?? []).map((f) => ({ url: f.sourceUrl })),
  ], 2); // 2 names fit on one line; the Ready page lists all of them
  const series = politicsSeries(story.topic.series);
  return { source: line, seriesChip: series ? (language === "ne" ? series.nameNe : series.nameEn) : undefined };
}

/** "23 Nov 2026" / "२३ नोभेम्बर २०२६" (Nepal time). */
export function newsDate(date: Date, language: Language): string {
  const parts = new Intl.DateTimeFormat(language === "ne" ? "ne-NP" : "en-GB", {
    timeZone: "Asia/Kathmandu",
    day: "numeric",
    month: language === "ne" ? "long" : "short",
    year: "numeric",
  }).formatToParts(date);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("day")} ${get("month")} ${get("year")}`; // day month year in both languages
}

/**
 * News / politics videos: the news bar (series name + date of the news) and the news graphics,
 * with their flags (flagcdn.com) and Wikimedia Commons photos downloaded into the job folder.
 * A card whose picture cannot be found is left out. Normal videos: null.
 * FULL VIDEO V2 step 3 (FULL_CARDS=off = null): a facts / person full video gets its graphics
 * (headline, timeline, compare, route, quote) WITHOUT the news look (`plain`: no news bar, no news music).
 */
async function prepareNews(
  story: { createdAt: Date; topic: { category: string | null; series: string | null; sources: Prisma.JsonValue } },
  language: Language,
  text: Partial<V2Text> | null,
  dir: string,
  url: (name: string) => string,
  long = false,
  personShort = false,
) {
  if (story.topic.category !== POLITICS_CATEGORY) {
    // Full videos (FULL_CARDS) and person shorts (PERSON_SHORTS) get the plain documentary cards.
    const graphics = !long && !personShort; // SHORT UPGRADES: the script step only keeps them for a normal short
    if (long && !fullCardsOn()) return null;
    if (graphics && !shortUpgradesOn()) return null;
    const cards: NewsCardInput[] = (text?.newsCards ?? [])
      // Flags and people photos are politics graphics (the person's photos come from the person pack).
      .filter((c) => c.kind !== "photo" && c.kind !== "flags")
      .map((c) => ({ order: c.order, kind: c.kind, title: c.title, by: c.by, date: c.date, from: c.from, to: c.to, flags: [], points: c.points, photo: null }))
      .map((c) => (graphics ? asShortGraphic(c, language) : c));
    if (cards.length) console.log(`[cards] ${language}: ${cards.map((c) => c.kind).join(", ")}`);
    return cards.length ? { label: "", date: "", cards, plain: true, overNumbers: graphics } : null;
  }
  const series = politicsSeries(story.topic.series);
  const news = (story.topic.sources as TopicSource[] | null) ?? [];
  const when = news[0]?.publishedAt ? new Date(news[0].publishedAt) : story.createdAt;
  const flagCache = new Map<string, string | null>();
  const flag = async (code: string) => {
    if (!flagCache.has(code)) flagCache.set(code, await fetchFlag(code, dir));
    return flagCache.get(code) ? url(flagCache.get(code)!) : null;
  };
  // One photo per person (the same file is used each time they are named).
  const photoCache = new Map<string, Promise<CommonsPhoto | null>>();
  const photoOf = (person: string) => {
    const key = person.toLowerCase();
    if (!photoCache.has(key)) photoCache.set(key, findCommonsPhoto(person, dir, photoCache.size));
    return photoCache.get(key)!;
  };
  const cards: NewsCardInput[] = [];
  // People: their real photo shows at the moment the narration says their name.
  for (const p of text?.people ?? []) {
    const found = await photoOf(p.person);
    if (!found) continue;
    cards.push({ order: p.order, kind: "photo", title: p.role, by: p.name, date: "", from: "", to: "", flags: [], points: [], say: p.name, photo: { src: url(found.file), credit: found.credit } });
  }
  for (const c of text?.newsCards ?? []) {
    const flags = (await Promise.all(c.countries.map(flag))).filter((f): f is string => Boolean(f));
    let photo: V2NewsCard["photo"] = null;
    if (c.kind === "photo") {
      const found = await photoOf(c.person);
      if (!found) continue;
      photo = { src: url(found.file), credit: found.credit };
    }
    if (c.kind === "flags" && flags.length === 0) continue;
    cards.push({ order: c.order, kind: c.kind, title: c.title, by: c.by, date: c.date, from: c.from, to: c.to, flags, points: c.points, photo });
  }
  return {
    label: series ? (language === "ne" ? series.nameNe : series.nameEn).toUpperCase() : language === "ne" ? "समाचार" : "NEWS",
    date: newsDate(when, language),
    cards,
  };
}

/**
 * The previous episode of a series short in one language ({ label: "Nepal Fact #5", title }), or null
 * (episode 1, or the previous one was never made / deleted). Same workspace, same series, episode - 1.
 */
async function previousEpisodeOf(
  story: { workspaceId: string; topic: { category: string | null; series: string | null; episode?: number | null } },
  language: Language,
): Promise<{ label: string; title: string } | null> {
  const { topic } = story;
  if (topic.category !== GROWTH_CATEGORY || !topic.series || !topic.episode || topic.episode < 2) return null;
  const series = growthSeries(topic.series);
  if (!series) return null;
  const prev = await prisma.variant.findFirst({
    where: {
      language,
      title: { not: null },
      story: { workspaceId: story.workspaceId, topic: { category: GROWTH_CATEGORY, series: topic.series, episode: topic.episode - 1 } },
    },
    orderBy: { createdAt: "desc" },
    select: { title: true },
  });
  if (!prev?.title?.trim()) return null;
  return { label: seriesLabel(series, language, topic.episode - 1), title: prev.title };
}

/**
 * Growth series episode of a topic ("Nepal Fact #12"), in one language, or null.
 * Used for the title, the follow pill, the series pill in the video and the thumbnail badge.
 */
export function seriesEpisodeOf(topic: { category: string | null; series: string | null; episode?: number | null }, language: Language) {
  if (topic.category !== GROWTH_CATEGORY || !topic.episode) return null;
  const series = growthSeries(topic.series);
  if (!series) return null;
  return {
    id: series.id,
    episode: topic.episode,
    label: seriesLabel(series, language, topic.episode),
    playlist: seriesPlaylist(series, language),
    follow: seriesFollowText(series, language, topic.episode),
    color: series.color,
    ink: series.ink,
  };
}
