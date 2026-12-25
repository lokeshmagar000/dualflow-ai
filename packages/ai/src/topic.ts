/**
 * AI Content Director: picks the NEXT video topic by itself.
 *
 * The automatic run (apps/worker/src/auto-ideas.ts) calls this when you have
 * no unused ideas waiting. We send the titles of recent videos, so the AI
 * does not repeat a topic.
 *
 * Costs: 1 Gemini request (free) or 1 small Claude request.
 */
import { z } from "zod/v4";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { claude, currentModel, fallbackOptions } from "./client";
import { claudeCost, type CostLine } from "./cost";
import { isMockAI } from "./mock";
import { withGeminiBackup } from "./provider";
import { askGeminiJson } from "./gemini";
import { notesWithPerson } from "./topic-person";
import { hasBigNumberOrRecord, topicFocusNote, topicFocusOn, worldTopicThisWeek } from "./topic-focus";
import { spareTopics } from "./spare-topics";
import { repeatedTopic, topicRepeatOn, usedSubjectsNote, type RecentTopic } from "./topic-repeat";
import {
  contentRules,
  hasNepalLink,
  hookIsStrong,
  hookSaysSurpriseFirst,
  isDateHistoryTopic,
  isWeakTopic,
  LOSING_EXAMPLES,
  onSubjectOn,
  retentionRulesOn,
  RETENTION_LOSERS,
  RETENTION_WINNERS,
  HERO_STORY_IDEA,
  WINNING_EXAMPLES,
} from "@dualflow/shared";

export const TopicIdeaSchema = z.object({
  title: z.string().describe("The video topic in English, 4-12 words, e.g. 'Why Mount Everest grows taller every year'"),
  notes: z.string().describe("One or two sentences: the angle of the video and why viewers will care"),
  hook: z
    .string()
    .default("")
    .describe("The first sentence of the video in English, under 8 words: the most surprising fact or a bold true claim, e.g. 'Nepal's flag breaks a world rule.'"),
  person: z
    .string()
    .default("")
    .describe("ONLY when the video is about ONE real, named person: their name exactly as the title of their English Wikipedia article, e.g. 'Kami Rita'. Empty string for every other topic"),
  subject: z
    .string()
    .default("")
    .describe("What the camera films in the whole video, in English, 1-3 words, the common name photo sites use, e.g. 'Himalayan tahr', 'Lukla airport', 'yak'. No numbers, no verbs"),
});
export type TopicIdea = Omit<z.infer<typeof TopicIdeaSchema>, "subject"> & { subject?: string };

/**
 * What the channel is about. Change it with the AUTO_TOPIC_NICHE setting.
 * Growth plan (2026-11-29): the English channel grows as "the Nepal facts channel", and the
 * Nepali channel as world facts explained in Nepali; one topic feeds both, so most topics are
 * about Nepal or have a clear Nepal link.
 */
export const DEFAULT_NICHE =
  "Surprising but true facts about Nepal (Everest and the Himalayas, culture, history, wildlife, records and firsts), plus world science, space, nature and history facts with a Nepal comparison";

const SYSTEM = `You are the content director of "Namaste Facts", a short-video channel made in Nepali and English.
You choose ONE topic for the next 60-second vertical video.
Rules:
- The topic must be true, family friendly, and easy to check with reliable sources.
- No politics, religion fights, tragedies, medical advice, or news that may change tomorrow.
- It must interest viewers in Nepal AND worldwide. At least 2 topics in 3 are about Nepal or have a clear Nepal link:
  the world is curious about Nepal (Everest, Gurkhas, the Kumari, the flag, Lumbini, Sherpas) and few English channels cover it.
- The topic MUST have a surprising-fact hook: one true sentence under 8 words that makes people stop scrolling
  in the first 2 seconds. Topics without a surprise are boring: skip them.
- Never repeat or closely copy a recent topic.`;

/**
 * CONTENT RULES V3 (views report, 2026-12-04): our winners were Nepal stories with ONE big number
 * or comparison; space and weather facts were the weakest everywhere.
 */
const V3_RULES = `
What our viewers REALLY watch (our own numbers, December 2026):
- Winners: ${WINNING_EXAMPLES.join("; ")}.
- Losers: ${LOSING_EXAMPLES.join("; ")}.
So:
- The topic MUST carry ONE big, checkable number or comparison that can be said in the first second
  ("only 100 left, now 752", "Nepal fits inside Chile 5 times", "8 of the 14 highest peaks").
  The "hook" field says that number or comparison in its first 4 words. No number or comparison = pick another topic.
- Prefer Nepal: its animals, places, people, records, and Nepal compared with the world.
- NO space or weather topics for now (planets, stars, the moon, clouds, rain, storms, the sky), unless the topic is about Nepal.
- The subject must be something a camera can film (an animal, a place, people, a building, a mountain), so every
  second of the video can show it.`;

/**
 * FIX LIST (owner's analytics, 2026-12-10): repeat the winners. "Nepal vs World" and record facts won
 * (Bird 275 views + 39 shares, Gorge 296, Snow Leopard 232); a date-history topic ("first climbed in 1953") got 6 views.
 * Replaces the V3 winners/losers lines. RETENTION_RULES=off = the V3 prompt above.
 */
const RETENTION_RULES_TEXT = `
What our viewers REALLY watch (our own numbers, December 2026):
- Winners: ${RETENTION_WINNERS.join("; ")}.
- Losers: ${RETENTION_LOSERS.join("; ")}.
So:
- Pick a "Nepal vs World" comparison or a RECORD fact: Nepal's deepest / highest / only / most, "X% of the world's ...",
  "3 times deeper than ...", "fits inside ... 5 times". ONE big, checkable number or comparison that can be said in the first second.
  The "hook" field says that surprise in its first 4 words ("9% of Earth's birds live here.", "3x deeper than the Grand Canyon."),
  or compares it with everyday life in its first 10 words ("He has stood on top of the world more times than most people have flown in a plane.").
- NEW, try it sometimes: ${HERO_STORY_IDEA}. The angle is the record, not a life story. Only records that reliable sources
  state, and say them as they are true TODAY (a record someone later broke is "in 2019 he became the youngest ...").
  Never start the hook with "Discover", "Learn", "Meet" or "Did you know".
- ONE fact with ONE payoff: the whole video is 25-30 seconds, so the topic must not need a long story.
- NO date-history topics (when something was first climbed, founded, built or signed): a year is not a surprise.
- NO space or weather topics, unless the topic is about Nepal.
- The subject must be something a camera can film (an animal, a place, people, a building, a mountain), so every
  second of the video can show it.`;

/** The system prompt for the current content rules. */
function systemPrompt() {
  if (contentRules() !== "v3") return SYSTEM;
  if (!retentionRulesOn()) return `${SYSTEM}\n${V3_RULES}`;
  // ON SUBJECT (ON_SUBJECT=off = without this line): the AI kept picking the examples themselves.
  const fresh = onSubjectOn() ? "\n- Every subject named above as an example or a winner is ALREADY USED. Copy the style, never the subject or its number." : "";
  return `${SYSTEM}\n${RETENTION_RULES_TEXT}${fresh}`;
}

/** A growth-plan series episode the topic must fit (packages/shared/src/growth.ts). */
export type TopicSeries = { name: string; episode: number; brief: string };

function prompt(niche: string, recentTitles: string[], series?: TopicSeries, extra?: string) {
  const recent = recentTitles.length ? recentTitles.map((t) => `- ${t}`).join("\n") : "(none yet)";
  const seriesText = series
    ? `\nThis video is episode #${series.episode} of the series "${series.name}". The topic must be: ${series.brief}.${contentRules() === "v3" ? " It must have a big number or comparison, and it must NOT be about space or weather." : ""}\n`
    : "";
  return `Channel niche: ${niche}
${seriesText}${extra ? `\n${extra}\n` : ""}
Recent videos (do NOT repeat these or make something very similar):
${recent}

Pick the topic for the next video.`;
}

/** Practice mode: free topics from a fixed list, no AI call. */
const PRACTICE_TOPICS = [
  "Why Mount Everest grows a little taller every year",
  "How honey bees talk to each other with a dance",
  "Why the sky is blue but sunsets are orange",
  "The one-horned rhino of Chitwan and how it came back",
  "How octopuses can taste with their arms",
  "Why we cannot tickle ourselves",
  "How the Himalayas were made by two moving continents",
  "Why the Moon always shows us the same face",
];

/** How many times the AI may be asked for one topic (each ask = 1 request). */
const MAX_TOPIC_ASKS = 3;

export async function suggestTopic(input: {
  recentTitles: string[];
  /** The recent topics with their dates: a subject among them is not made again (topic-repeat.ts). */
  recent?: RecentTopic[];
  niche?: string;
  /** Growth series episode this topic is for. */
  series?: TopicSeries;
  /** true = this series asks for a world topic, so the "one world topic a week" check is skipped. */
  worldAllowed?: boolean;
  /** More context, e.g. big days coming up. */
  extra?: string;
  /**
   * PERSON FIRST (owner, 2026-12-21): checks that free real photos of the person exist (true = yes).
   * A topic about a person with no photo is dropped before any research or script request is spent on it.
   */
  hasPersonPhotos?: (person: string) => Promise<boolean>;
  /**
   * SHORT FACTS (2026-12-24): what is wrong with the idea's number, "" = a real page confirms it. Free, no AI request.
   * "Over five hundred wild elephants" was invented by the topic AI (about 230 is the real estimate).
   */
  numberProblem?: (idea: TopicIdea) => Promise<string>;
  /**
   * SUBJECT PICTURES (2026-12-25): why the idea's subject cannot be shown, "" = enough free pictures exist. No AI request.
   * The Himalayan tahr video was made without one picture of a tahr.
   */
  pictureProblem?: (idea: TopicIdea) => Promise<string>;
}): Promise<{ idea: TopicIdea; costs: CostLine[] }> {
  const niche = input.niche?.trim() || DEFAULT_NICHE;

  if (isMockAI()) {
    const used = new Set(input.recentTitles.map((t) => t.toLowerCase()));
    const title = PRACTICE_TOPICS.find((t) => !used.has(t.toLowerCase())) ?? `${PRACTICE_TOPICS[0]} (${Date.now()})`;
    return { idea: { title, notes: "Practice topic (AI_PROVIDER=mock).", hook: "", person: "" }, costs: [] };
  }

  const recent = topicRepeatOn() ? (input.recent ?? []) : [];
  // TOPIC FOCUS: Nepal + a number first; a topic with no Nepal link at most once a week.
  const focus = topicFocusOn() && !input.worldAllowed;
  const world = focus ? worldTopicThisWeek(input.recent ?? []) : null;
  const text = prompt(niche, input.recentTitles, input.series, [input.extra, usedSubjectsNote(recent), focus ? topicFocusNote(Boolean(world)) : ""].filter(Boolean).join("\n"));
  const ask = (t: string) =>
    withGeminiBackup(
      "Topic",
      () => topicWithClaude(t),
      async () => {
        const { value, cost } = await askGeminiJson(TopicIdeaSchema, { system: systemPrompt(), prompt: t });
        return { idea: value, costs: [cost] };
      },
    );

  const v3 = contentRules() === "v3";
  const costs: CostLine[] = [];
  const rejected: string[] = [];
  let pickLine = "";
  let wrongNumbers = 0;
  let best: { idea: TopicIdea; badness: number } | null = null;
  for (let n = 1; n <= MAX_TOPIC_ASKS; n++) {
    let answer: { idea: TopicIdea; costs: CostLine[] };
    try {
      answer = await ask(rejected.length ? `${text}\n\n${rejected.join("\n")}\n${pickLine}` : text);
    } catch (err) {
      // No idea yet = the caller handles it (as before). A usable idea in hand is better than none.
      if (!best || best.badness >= NO_PHOTO) throw err;
      console.warn(`Topic: asking again failed (${(err as Error).message.slice(0, 150)}). Keeping "${best.idea.title}".`);
      break;
    }
    costs.push(...answer.costs);
    const { idea } = answer;

    // A repeated subject or a person without a photo (or a 2nd world topic this week) is always asked again; a weak hook only once.
    const repeat = repeatedTopic(idea.title, recent, { hook: idea.hook });
    const person = (idea.person ?? "").trim();
    const noPhoto = !repeat && Boolean(person) && input.hasPersonPhotos !== undefined && !(await input.hasPersonPhotos(person));
    const worldAgain = world !== null && !hasNepalLink(`${idea.title}\n${idea.hook ?? ""}`);
    const wrongNumber = !repeat && !noPhoto && !worldAgain && !person && input.numberProblem ? await input.numberProblem(idea) : "";
    const noPictures = !repeat && !noPhoto && !worldAgain && !wrongNumber && !person && input.pictureProblem ? await input.pictureProblem(idea) : "";
    const problem = repeat
      ? `repeats the subject "${repeat.subject}" of our recent video "${repeat.title}"`
      : noPhoto
        ? `is about ${person}, and no free real photo of them exists. Do NOT pick a topic about one person now: pick an animal, a place, nature or a record`
        : worldAgain
          ? `has no Nepal link, and this week already has a world topic ("${world!.title}"). Name Nepal or the Nepali place in the title`
          : wrongNumber || noPictures || (v3 ? topicProblem(idea) : "");
    if (!problem) return { idea, costs };

    const weak = v3 && (isWeakTopic(idea.title) || (retentionRulesOn() && isDateHistoryTopic(`${idea.title}\n${idea.hook ?? ""}`)));
    const badness = noPhoto ? NO_PHOTO : repeat || worldAgain || wrongNumber || noPictures ? REPEATED : weak ? 2 : 1;
    if (!best || badness <= best.badness) best = { idea, badness };
    if (n > 1 && best.badness < REPEATED) break;
    console.warn(`Topic: "${idea.title}" ${problem}.${n < MAX_TOPIC_ASKS ? " Asking once more." : ""}`);
    // A good subject with a wrong number may come back with the real one: that needs fewer asks than a new subject.
    pickLine = wrongNumber
      ? "Use the same subject with a number the real pages give, or pick a different topic. Follow every rule."
      : "Pick a DIFFERENT topic that follows every rule.";
    // Two unconfirmed numbers = the AI is guessing: a spare topic saves the third request for the scripts.
    if (wrongNumber && ++wrongNumbers >= 2) break;
    rejected.push(`Your idea "${idea.title}" was rejected: it ${problem}.`);
  }
  if (best!.badness >= REPEATED) {
    // Every idea was a repeat, had an unconfirmed number, or its subject cannot be shown: never make it. A spare topic costs no AI request.
    const spares = topicRepeatOn() ? spareTopics(recent) : [];
    let spare = spares[0] ?? null;
    for (const s of input.pictureProblem ? spares : []) {
      const problem = await input.pictureProblem!(s);
      if (!problem) {
        spare = s;
        break;
      }
      console.warn(`Topic: the spare topic "${s.title}" ${problem}.`);
    }
    if (spare) {
      console.warn(`Topic: no new idea from the AI, so the spare topic "${spare.title}" is used.`);
      return { idea: spare, costs };
    }
    console.warn(`Topic: no better idea and no spare topic left, so "${best!.idea.title}" is used.`);
  }
  return { idea: best!.idea, costs };
}

/** How bad an idea is when nothing better comes (REPEATED = also a number no page confirms, or a subject without pictures): a person video without a photo would only be stopped later. */
const REPEATED = 4;
const NO_PHOTO = 8;

/** Why a V3 topic idea is not good enough, or "" when it is fine. */
export function topicProblem(idea: Pick<TopicIdea, "title" | "hook" | "notes">): string {
  if (isWeakTopic(idea.title)) return "is a space or weather topic (our weakest kind)";
  if (!hookIsStrong(idea.hook ?? "")) return "has no big number or comparison in its hook";
  // A hook like "it stares at everyone" let a year become the video's number (night of 2026-12-22).
  if (topicFocusOn() && !hasBigNumberOrRecord(`${idea.title}\n${idea.hook ?? ""}`)) return "has no big number, record or comparison (a year does not count)";
  if (retentionRulesOn()) {
    // Fix list (2026-12-10): date-history topics lose; the hook must say the surprise in its first words.
    if (isDateHistoryTopic(`${idea.title}\n${idea.hook ?? ""}`)) return "is a date-history topic (a year is not a surprise; our weakest kind)";
    if (!hookSaysSurpriseFirst(idea.hook ?? "")) return 'does not say the surprise in the first 4 words of its hook (or starts with "Discover"/"Did you know")';
  }
  return "";
}

/** Topic notes saved for research: the angle plus the hook idea (the script's first line builds on it). */
export function topicNotes(idea: TopicIdea): string {
  const lines = [idea.notes];
  if (idea.hook?.trim()) lines.push(`Hook idea (first 2 seconds): ${idea.hook.trim()}`);
  // PERSON FIRST: the research uses the same name the photos were found with.
  return notesWithPerson(lines.join("\n"), idea.person);
}

async function topicWithClaude(text: string): Promise<{ idea: TopicIdea; costs: CostLine[] }> {
  const model = currentModel();
  const res = await claude().beta.messages.parse({
    model,
    max_tokens: 2000,
    ...fallbackOptions(),
    output_config: { effort: "low", format: betaZodOutputFormat(TopicIdeaSchema) },
    system: systemPrompt(),
    messages: [{ role: "user", content: text }],
  });
  if (!res.parsed_output) throw new Error("Could not read the topic from the model.");
  return { idea: res.parsed_output, costs: [claudeCost(model, res.usage)] };
}
