/**
 * TOPIC TEST (owner, 2026-12-28; TOPIC_TEST=off = not used): is our Nepal topic weak, or only its angle?
 *
 * After 48 shorts none has passed 10,000 views, while other new channels got 20,000 to 245,000 with the same subjects.
 * Their topics touch the viewer's life (roads, power, a lake above the villages) or compare Nepal with its neighbours.
 * So the automatic videos take turns: one topic from this list, then one the AI picks as before. Both are made by the
 * same system, so the two groups can be compared fairly. When the list is used up, everything is as before.
 *
 * These are only angles: the free checks (number on a real page, enough pictures) run before a topic is taken, and the
 * research step still checks every fact. `subject` must be the thing the video itself will show: the expressway was
 * checked as "Nepal road" on the first night and its video then stopped, because nobody has free photos of the expressway. A test topic is recognised by its title, so do not edit a title that was used.
 */
import type { TopicIdea } from "./topic";
import { repeatedTopic, topicRepeatOn, type RecentTopic } from "./topic-repeat";

const angle = (subject: string, title: string, hook: string, notes: string): TopicIdea => ({ title, hook, notes, person: "", subject });

export const TEST_TOPICS: TopicIdea[] = [
  angle("Mustang caves", "Who dug the 10,000 Mustang caves in Nepal?", "10,000 caves, and nobody knows who dug them.", "Thousands of rooms cut high into the cliffs of Upper Mustang. Tell the mystery: how did people climb up there, and what were the caves used for?"),
  angle("Nepal road", "How the Kathmandu-Terai Expressway changes travel in Nepal", "70 kilometers instead of hours of mountain bends.", "The expressway from Kathmandu to Nijgadh, still being built. What changes for a family that travels to the Terai? Give no opening date."),
  angle("Kangchenjunga", "Why Kangchenjunga belongs to both Nepal and India", "India's highest mountain is also in Nepal.", "Kangchenjunga stands on the border between Nepal and India. Compare the two countries' highest points on a map, friendly and neutral."),
  angle("Tsho Rolpa", "How Tsho Rolpa lake in Nepal was made safer", "Thousands of people live below this one lake.", "A glacial lake held back by loose rock in Rolwaling. Who lives downstream, and what engineers did to lower the water. Calm and factual: never say that it will burst."),
  angle("suspension bridge", "How suspension bridges in Nepal save hours of walking", "Faster than hours of walking: one long bridge.", "Villages on two sides of a deep valley, before and after a footbridge. How is a long bridge built where no road goes? Sources disagree about the height of the Kushma bridges, so do not give a height."),
  angle("Mount Everest", "How Mount Everest became the border of Nepal and China", "The highest border on Earth is one step wide.", "The line between Nepal and China runs over the summit. How did two countries agree to share it? Neutral, no politics."),
  angle("hydropower dam", "Why Nepal sells hydropower to India and then buys power back", "Nepal sells more power in summer than it can keep.", "Rivers are full in the monsoon and low in winter, so the power flows both ways. What does this mean for the light in your home?"),
  angle("Kathmandu valley", "Where Nepal got its name: the etymology of Nepal", "Nepal's name is older than the country itself.", "The oldest records of the name and the best known explanations. Say clearly what is known and what is only a story."),
  angle("Himalaya", "Himalaya geology: why Nepal has earthquakes but no volcano", "The highest mountains on Earth, and not one volcano.", "Two continents push into each other under Nepal. Why does that make mountains and earthquakes, but no lava?"),
  angle("boat Nepal", "Nepal's inland waterways: could ships ever reach the sea?", "Hundreds of kilometers from any sea, Nepal still studied ships.", "The studies about boats on the Narayani and Koshi rivers, and why it is hard. Say clearly that it is only a plan."),
];

type Env = Record<string, string | undefined>;

export function topicTestOn(env: Env = process.env): boolean {
  return !/^(off|no|false|0)$/i.test((env.TOPIC_TEST ?? "").trim());
}

const key = (title: string) => title.trim().toLowerCase();
const TEST_TITLES = new Set(TEST_TOPICS.map((t) => key(t.title)));

export function isTestTopic(title: string): boolean {
  return TEST_TITLES.has(key(title));
}

type MadeTopic = { title: string; source: string; category: string | null; stories: { format: string; status: string }[] };

/**
 * The titles that count as a turn: shorts the system picked by itself (no own ideas, politics or full videos).
 * A story that failed made no video, so it takes no turn (night of 2026-12-29); its topic still counts as used.
 */
export function turnTitles(topics: MadeTopic[]): string[] {
  return topics
    .filter((t) => t.source === "DIRECTOR" && t.category !== "politics" && !t.stories.some((s) => s.format === "LONG" || s.status === "FAILED"))
    .map((t) => t.title);
}

/**
 * The test topics that may be made now, in order; [] = the AI picks as before.
 * `autoTitles` = titles of the videos the system picked by itself, newest first (your own ideas do not take a turn).
 */
export function testTopicsForTurn(autoTitles: string[], recent: RecentTopic[], opts: { now?: Date; env?: Env } = {}): TopicIdea[] {
  const env = opts.env ?? process.env;
  if (!topicTestOn(env)) return [];
  if (autoTitles[0] !== undefined && isTestTopic(autoTitles[0])) return []; // the last one was a test topic: now a normal one
  const used = new Set([...autoTitles, ...recent.map((t) => t.title)].map(key));
  return TEST_TOPICS.filter((t) => !used.has(key(t.title)) && !(topicRepeatOn(env) && repeatedTopic(t.title, recent, { now: opts.now, hook: t.hook })));
}

/** The first of these topics that passes the free checks, or null. Uses no AI request. */
export async function firstUsable(topics: TopicIdea[], checks: (((idea: TopicIdea) => Promise<string>) | undefined)[]): Promise<TopicIdea | null> {
  for (const topic of topics) {
    let problem = "";
    for (const check of checks) {
      if (check) problem = await check(topic);
      if (problem) break;
    }
    if (!problem) return topic;
    console.warn(`[topic test] "${topic.title}" ${problem}. Trying the next one.`);
  }
  return null;
}
