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
import { contentRules, hookIsStrong, isWeakTopic, LOSING_EXAMPLES, WINNING_EXAMPLES } from "@dualflow/shared";

export const TopicIdeaSchema = z.object({
  title: z.string().describe("The video topic in English, 4-12 words, e.g. 'Why Mount Everest grows taller every year'"),
  notes: z.string().describe("One or two sentences: the angle of the video and why viewers will care"),
  hook: z
    .string()
    .default("")
    .describe("The first sentence of the video in English, under 8 words: the most surprising fact or a bold true claim, e.g. 'Nepal's flag breaks a world rule.'"),
});
export type TopicIdea = z.infer<typeof TopicIdeaSchema>;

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

/** The system prompt for the current content rules. */
function systemPrompt() {
  return contentRules() === "v3" ? `${SYSTEM}\n${V3_RULES}` : SYSTEM;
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

export async function suggestTopic(input: {
  recentTitles: string[];
  niche?: string;
  /** Growth series episode this topic is for. */
  series?: TopicSeries;
  /** More context, e.g. big days coming up. */
  extra?: string;
}): Promise<{ idea: TopicIdea; costs: CostLine[] }> {
  const niche = input.niche?.trim() || DEFAULT_NICHE;

  if (isMockAI()) {
    const used = new Set(input.recentTitles.map((t) => t.toLowerCase()));
    const title = PRACTICE_TOPICS.find((t) => !used.has(t.toLowerCase())) ?? `${PRACTICE_TOPICS[0]} (${Date.now()})`;
    return { idea: { title, notes: "Practice topic (AI_PROVIDER=mock).", hook: "" }, costs: [] };
  }

  const text = prompt(niche, input.recentTitles, input.series, input.extra);
  const ask = (t: string) =>
    withGeminiBackup(
      "Topic",
      () => topicWithClaude(t),
      async () => {
        const { value, cost } = await askGeminiJson(TopicIdeaSchema, { system: systemPrompt(), prompt: t });
        return { idea: value, costs: [cost] };
      },
    );
  const first = await ask(text);
  if (contentRules() !== "v3") return first;
  // V3: a space/weather topic or a hook without a number or comparison gets ONE more try.
  const problem = topicProblem(first.idea);
  if (!problem) return first;
  console.warn(`Topic: "${first.idea.title}" ${problem}. Asking once more.`);
  const again = await ask(`${text}\n\nYour last idea "${first.idea.title}" was rejected: it ${problem}. Pick a DIFFERENT topic that follows every rule.`);
  const costs = [...first.costs, ...again.costs];
  // Still not right: keep the better of the two (the second unless it is a space/weather topic).
  return { idea: isWeakTopic(again.idea.title) && !isWeakTopic(first.idea.title) ? first.idea : again.idea, costs };
}

/** Why a V3 topic idea is not good enough, or "" when it is fine. */
export function topicProblem(idea: Pick<TopicIdea, "title" | "hook" | "notes">): string {
  if (isWeakTopic(idea.title)) return "is a space or weather topic (our weakest kind)";
  if (!hookIsStrong(idea.hook ?? "")) return "has no big number or comparison in its hook";
  return "";
}

/** Topic notes saved for research: the angle plus the hook idea (the script's first line builds on it). */
export function topicNotes(idea: TopicIdea): string {
  return idea.hook?.trim() ? `${idea.notes}\nHook idea (first 2 seconds): ${idea.hook.trim()}` : idea.notes;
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
