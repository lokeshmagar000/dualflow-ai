/**
 * NO REPEATED TOPICS (owner, 2026-12-22; TOPIC_REPEAT=off = not used).
 *
 * The AI always got the list of recent titles with "do NOT repeat these", but nothing checked its answer.
 * From 10 to 22 December it picked butterflies 5 times and the national flower (rhododendron) 3 times, each
 * time with new words: "more than Europe", "over 800", "over 700". So the SUBJECT is now checked by code:
 *   - the same subject may not come back within 45 days (TOPIC_REPEAT_DAYS),
 *   - "Nepal has N species of ..." is one kind of video: at most one a week, whatever the animal or plant.
 *
 * 2026-12-23: tigers came back after 18 days. The check named the wrong old video (snow leopards, because of the word
 * "wild"), so the AI kept offering tigers, and after 3 rejected ideas the last one was used anyway. Now the same
 * subject is looked for in ALL recent videos before single words, and a spare topic replaces a repeat (spare-topics.ts).
 */
export type RecentTopic = { title: string; createdAt: Date };

type Env = Record<string, string | undefined>;
const DAY = 24 * 60 * 60_000;
const SPECIES_COUNT_DAYS = 7;
/** How many past topics to read for the check (45 days x 2-3 videos a day fits easily). */
export const RECENT_TOPICS = 200;

export function topicRepeatOn(env: Env = process.env): boolean {
  return !/^(off|no|false|0)$/i.test((env.TOPIC_REPEAT ?? "").trim());
}

/** Days a subject stays blocked. Empty or not a number = 45. */
export function topicRepeatDays(env: Env = process.env): number {
  const days = Number(env.TOPIC_REPEAT_DAYS);
  return days > 0 ? days : 45;
}

/** Subjects we have made videos about, with the different words the AI uses for the same thing. */
const SUBJECTS: [name: string, words: RegExp][] = [
  ["butterflies", /\bbutterfl(y|ies)\b/i],
  ["birds", /\bbirds?\b/i],
  ["rhododendrons (the national flower)", /\brhododendrons?\b|\bnational flower\b|\blaligura(n|ns|s)\b/i],
  ["orchids", /\borchids?\b/i],
  ["ferns", /\bferns?\b/i],
  ["the highest mountains (8 of the top 10 or 14)", /\b(highest|tallest|biggest) (peaks|mountains|summits)\b|\b(eight|8) .*\b(peaks|mountains|giants)\b/i],
  ["Tilicho / the highest lake", /\btilicho\b|\bhighest lake\b/i],
  ["the Kali Gandaki gorge", /\bkali gandaki\b|\bgorge\b|\bgrand canyon\b/i],
  ["Nepal's flag", /\bflag\b/i],
  ["rhinos", /\brhinos?(ceros(es)?)?\b/i],
  ["snow leopards", /\bsnow leopards?\b/i],
  ["tigers", /\btigers?\b/i],
  ["elephants", /\belephants?\b/i],
  ["Swayambhunath", /\bswayambhu(nath)?\b|\bmonkey temple\b/i],
  ["red pandas", /\bred pandas?\b/i],
  ["honeybees", /\b(honey ?)?bees?\b/i],
  ["spiders", /\bspiders?\b/i],
  ["glaciers", /\bglaciers?\b/i],
  ["rivers", /\brivers?\b/i],
  ["languages", /\blanguages?\b/i],
  ["how many times Nepal fits in a country", /\bfits? (inside|in|into)\b/i],
  ["the living goddess Kumari", /\bkumari\b|\bliving goddess\b/i],
  ["Kami Rita", /\bkami rita\b/i],
];

/** Words too general to be a subject ("Nepal", "highest", "climb"): sharing one of them is not a repeat. */
const GENERAL = new Set(
  (
    "nepal nepali nepalese himalaya himalayan everest mount mountain peak summit sherpa kathmandu world earth europe asia america " +
    "african american india indian china britain united kingdom states continent continental country countries national " +
    "species animal plant living human people person place area story mystery secret record history " +
    "climb climbed climber climbing conquered reach reached grow grows live lives stand stands sleep sleeping spend spends carry pack packs host hosts hold holds " +
    "break breaks rule bloom blooms color colors stop stops wear wears make makes fit fits sit sits above below inside entire tiny every single strand " +
    "highest tallest largest biggest smallest deepest steepest longest oldest higher taller larger bigger smaller deeper longer older " +
    "more most less than over under almost only half double twice times year years day days meter meters high hundred thousand million " +
    // 2026-12-23: these blocked good topics ("shelter", "wild") and sent the research to pages about ShelterBox and a queen.
    "shelter shelters wild wildest royal stare stares watch watches hide hides protect protects survive survives thrive thrives lowland " +
    // 2026-12-23, found by replaying all our real titles: these matched topics that have nothing in common.
    "actually about never almost back altitude giant giants celebrate celebrates doubled tripled population " +
    "one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen twenty thirty forty fifty sixty seventy eighty ninety " +
    "that this with from into their they have been your what when where which while the and for are has its how why who does can"
  ).split(" "),
);

/** "Clouds weigh more than a million elephants" is about clouds: what comes after "than" is only the comparison. */
const withoutComparison = (title: string) => title.replace(/\bthan\b.*$/i, "");

function subjectsOf(title: string): string[] {
  return SUBJECTS.filter(([, words]) => words.test(withoutComparison(title))).map(([name]) => name);
}

/** Special words of a title, without "'s" and the plural s: "Nepal's Sky Caves" -> ["cave"]. */
function specialWords(title: string): Set<string> {
  const words = withoutComparison(title).toLowerCase().replace(/[’']s\b/g, "").match(/[\p{L}\p{M}]+/gu) ?? [];
  return new Set(
    words
      .filter((w) => w.length >= 4 && !GENERAL.has(w))
      .map((w) => (w.length > 4 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w))
      .filter((w) => !GENERAL.has(w)),
  );
}

/** The words that name a title's subject ("Nepal's 800 Butterfly Species" -> ["butterfly"]), used to check research pages. */
export function topicKeywords(title: string): string[] {
  return [...specialWords(title)];
}

const isSpeciesCount = (title: string) => /\bspecies\b/i.test(title) || /\b(more|times more|percent of|% of) .*\b(birds|butterflies|orchids|ferns|plants|mammals)\b/i.test(title);

/**
 * The recent video this title repeats, and what is repeated. Null = a new subject.
 * `hook` = the idea's first sentence: it names the subject when the title hides it ("Nepal's striped comeback").
 */
export function repeatedTopic(
  title: string,
  recent: RecentTopic[],
  opts: { now?: Date; days?: number; hook?: string } = {},
): { subject: string; title: string } | null {
  const now = (opts.now ?? new Date()).getTime();
  const inside = (t: RecentTopic, days: number) => now - t.createdAt.getTime() < days * DAY;
  const titleSubjects = subjectsOf(title);
  const subjects = titleSubjects.length ? titleSubjects : subjectsOf(opts.hook ?? "");
  const special = specialWords(title);
  const blocked = recent.filter((t) => inside(t, opts.days ?? topicRepeatDays())).map((t) => ({ title: t.title, subjects: subjectsOf(t.title) }));

  // 1. The same known subject, in every recent video. This goes first: the AI must hear the real reason ("tigers").
  for (const old of blocked) {
    const same = old.subjects.find((s) => subjects.includes(s));
    if (same) return { subject: same, title: old.title };
  }
  // 2. The same special word, for subjects that are not in the list.
  for (const old of blocked) {
    // Both titles have a known subject and they differ (tigers / snow leopards): a shared verb is not a repeat.
    if (subjects.length && old.subjects.length) continue;
    const word = [...specialWords(old.title)].find((w) => special.has(w));
    if (word) return { subject: word, title: old.title };
  }
  if (isSpeciesCount(title)) {
    const old = recent.find((t) => inside(t, SPECIES_COUNT_DAYS) && isSpeciesCount(t.title));
    if (old) return { subject: "how many species Nepal has", title: old.title };
  }
  return null;
}

/** One line for the topic prompt: the subjects that are blocked now ("" when there are none). */
export function usedSubjectsNote(recent: RecentTopic[], opts: { now?: Date; days?: number } = {}): string {
  const since = (opts.now ?? new Date()).getTime() - (opts.days ?? topicRepeatDays()) * DAY;
  const used = new Set(recent.filter((t) => t.createdAt.getTime() > since).flatMap((t) => subjectsOf(t.title)));
  if (used.size === 0) return "";
  return `Subjects already used, so your topic will be REJECTED if it is about one of them, even with another number or comparison: ${[...used].join("; ")}. Copy the STYLE of our winners, not their subject.`;
}
