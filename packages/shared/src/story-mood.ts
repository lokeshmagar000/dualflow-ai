/**
 * STORY MOOD (owner's choice by ear, 2026-12-25): one feeling per story. The voice and the music both use it.
 * The research request names the mood, so no extra AI request is needed.
 * STORY_MOOD=off = the voice and the music as before.
 */
export const STORY_MOODS = ["mystery", "pride", "wonder", "calm", "tension", "sad"] as const;
export type StoryMood = (typeof STORY_MOODS)[number];

type Env = Record<string, string | undefined>;
const envOf = (): Env => (globalThis as { process?: { env: Env } }).process?.env ?? {};

export function storyMoodOn(env: Env = envOf()): boolean {
  return (env.STORY_MOOD ?? "").trim().toLowerCase() !== "off";
}

/** Only used when the AI gave no mood. The first match wins, so the strongest feelings come first. */
const BY_WORDS: [StoryMood, RegExp][] = [
  ["sad", /\b(died|death|deaths|tragedy|tragic|lost forever|extinct|disaster|earthquake|last speakers?|disappearing)\b/i],
  ["tension", /\b(danger|dangerous|deadly|deadliest|killer|venom|venomous|attacks?|predator|survive|survival|storm|avalanche|war|battle)\b/i],
  ["mystery", /\b(mystery|mysterious|secrets?|hidden|unknown|unclimbed|sacred|legend|yeti|living goddess|forbidden|ghost)\b/i],
  ["pride", /\b(first|record|records|brave|bravest|hero|heroes|flag|gurkhas?|never colonized|independent|independence|highest|world'?s only|won|medal)\b/i],
  ["calm", /\b(lakes?|rivers?|birds?|flowers?|forests?|butterfl(y|ies)|orchids?|rhododendrons?|valley|sunrise|tea)\b/i],
];

/** The AI's mood -> a known mood; anything else = a guess from the (English) topic words. */
export function storyMoodFor(value: string | null | undefined, topic: string): StoryMood {
  const v = (value ?? "").trim().toLowerCase();
  if ((STORY_MOODS as readonly string[]).includes(v)) return v as StoryMood;
  return BY_WORDS.find(([, words]) => words.test(topic))?.[0] ?? "wonder";
}
