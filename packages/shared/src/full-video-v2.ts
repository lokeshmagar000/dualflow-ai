/**
 * FULL VIDEO V2 (owner, 2026-12-14): "a video about a person must SHOW that person, and a short
 * cut from the full video must start with a hook, not a plain chapter cut".
 *
 * Two switches (GitHub Actions variables), both ON by default:
 *   PERSON_RULES=off  -> person videos work as before (no photo check, research may run without web search)
 *   HOOK_SHORTS=off   -> shorts from a full video are whole chapters again (the old way)
 * And two settings:
 *   PERSON_NO_PHOTO=stop (default) | go   what to do when no free photo of the person exists
 *   PERSON_SHARE_ALIKE=on                 also use CC BY-SA photos of the person (default off)
 */
type Env = Record<string, string | undefined>;
const envOf = (): Env => (globalThis as { process?: { env: Env } }).process?.env ?? {};
const off = (v: string | undefined) => /^(off|no|false|0)$/i.test((v ?? "").trim());

export function personRulesOn(env: Env = envOf()): boolean {
  return !off(env.PERSON_RULES);
}

export function hookShortsOn(env: Env = envOf()): boolean {
  return !off(env.HOOK_SHORTS);
}

/** CC BY-SA photos of the person: off until the owner says yes (share-alike licence risk). */
export function personShareAlikeOn(env: Env = envOf()): boolean {
  return /^(on|yes|true|1)$/i.test((env.PERSON_SHARE_ALIKE ?? "").trim());
}

/** Real photos of the person a full video needs to be made the normal way. */
export const PERSON_MIN_PHOTOS = 2;

/**
 * The photo gate: go (enough photos), warn (only one: made, with a warning on the Ready page),
 * stop (none: the video is not made, unless PERSON_NO_PHOTO=go). "My pictures" count too.
 */
export type PersonGate = "go" | "warn" | "stop";
export function personGate(freePhotos: number, myPictures: number, env: Env = envOf()): PersonGate {
  const total = Math.max(0, freePhotos) + Math.max(0, myPictures);
  if (total >= PERSON_MIN_PHOTOS) return "go";
  if (total === 1) return "warn";
  return /^go$/i.test((env.PERSON_NO_PHOTO ?? "").trim()) ? "warn" : "stop";
}

/** What the research step saves about the person (shown on the Ready page). */
export type PersonCheck = { person: string; photos: number; mine: number; gate: PersonGate };

/** The line the dashboard shows for a person check, or "" when there is nothing to say. */
export function personCheckNote(check: PersonCheck | null | undefined): string {
  if (!check?.person) return "";
  if (check.gate === "go") return `${check.person}: ${check.photos + check.mine} real photos found.`;
  if (check.gate === "warn") return `Only ${check.photos + check.mine} real photo of ${check.person}. Add "My pictures" and press Remake for a better video.`;
  return `No free photo of ${check.person} was found, so this video was not made. Add "My pictures" to the idea, or pick another person.`;
}

/**
 * Stock sites never have a specific person, so their name must not be a stock search
 * ("Kami Rita Sherpa smiling in mountaineering gear" looked at 32 clips and found none).
 * Removes the person's name from a stock query; the rest of the words stay. A clan or group name
 * at the end ("Sherpa" in "Kami Rita Sherpa") stays when it stands alone, because "sherpa guide"
 * is a fine stock search.
 */
export function withoutPerson(query: string, person: string): string {
  const parts = person.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return query;
  const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  // The full name first, then the name without its last word ("Kami Rita").
  const phrases = [parts, parts.length >= 3 ? parts.slice(0, -1) : parts.slice(0, 1)].map((p) => p.map(escape).join("\\s+"));
  let out = query;
  for (const p of phrases) out = out.replace(new RegExp(`(^|\\s)${p}(?=\\s|$)`, "giu"), " ");
  return out.replace(/\s+/g, " ").trim();
}

/* ------------------------------------------------------------------------------------------------
 * FULL VIDEO V2, steps 3 + 4 (owner, 2026-12-14: "start this too").
 *   FULL_CARDS=off    -> full videos about facts/people get no headline / timeline / compare / quote / route cards
 *   CHAPTER_PLAN=off  -> no chapter picture-mix rules, no cap on a repeated named place, no number rewrite
 * ---------------------------------------------------------------------------------------------- */

export function fullCardsOn(env: Env = envOf()): boolean {
  return !off(env.FULL_CARDS);
}

export function chapterPlanOn(env: Env = envOf()): boolean {
  return !off(env.CHAPTER_PLAN);
}

/**
 * News sites whose page titles are real headlines (a web-search hit on one of them can become a
 * newspaper-clipping card). Wikipedia, blogs and shops are never headlines.
 */
const NEWS_SITES: Record<string, string> = {
  "kathmandupost.com": "The Kathmandu Post",
  "ekantipur.com": "Kantipur",
  "myrepublica.nagariknetwork.com": "Republica",
  "nagariknews.nagariknetwork.com": "Nagarik",
  "thehimalayantimes.com": "The Himalayan Times",
  "nepalitimes.com": "Nepali Times",
  "risingnepaldaily.com": "The Rising Nepal",
  "english.onlinekhabar.com": "Onlinekhabar",
  "onlinekhabar.com": "Onlinekhabar",
  "setopati.com": "Setopati",
  "annapurnaexpress.com": "The Annapurna Express",
  "bbc.com": "BBC",
  "bbc.co.uk": "BBC",
  "reuters.com": "Reuters",
  "apnews.com": "AP News",
  "aljazeera.com": "Al Jazeera",
  "theguardian.com": "The Guardian",
  "nytimes.com": "The New York Times",
  "washingtonpost.com": "The Washington Post",
  "cnn.com": "CNN",
  "edition.cnn.com": "CNN",
  "npr.org": "NPR",
  "thehindu.com": "The Hindu",
  "hindustantimes.com": "Hindustan Times",
  "indianexpress.com": "The Indian Express",
  "timesofindia.indiatimes.com": "The Times of India",
  "nationalgeographic.com": "National Geographic",
  "outsideonline.com": "Outside",
  "explorersweb.com": "ExplorersWeb",
  "guinnessworldrecords.com": "Guinness World Records",
  "independent.co.uk": "The Independent",
  "france24.com": "France 24",
  "dw.com": "DW",
  "scmp.com": "South China Morning Post",
};

/** The paper's name for a news URL, or "" when it is not a known news site. */
export function newsPublisherOf(url: string): string {
  let host = "";
  try {
    host = new URL(url).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return "";
  }
  const exact = NEWS_SITES[host];
  if (exact) return exact;
  // A sub-domain of a known site ("english.ekantipur.com").
  const parent = Object.keys(NEWS_SITES).find((site) => host.endsWith(`.${site}`));
  return parent ? (NEWS_SITES[parent] ?? "") : "";
}

/**
 * REAL headlines for a full video: the titles of the news pages the research's web search found.
 * Nothing is written by the AI, so a headline card can never show an invented headline.
 * " - The Kathmandu Post" / " | BBC News" endings are removed; very short or very long titles are skipped.
 */
export function headlinesFromSources(sources: { url: string; title: string }[], max = 6): { title: string; publisher: string }[] {
  const out: { title: string; publisher: string }[] = [];
  const seen = new Set<string>();
  for (const s of sources) {
    const publisher = newsPublisherOf(s.url);
    if (!publisher) continue;
    const title = ((s.title ?? "").split(/\s+[|–—]\s+|\s+-\s+(?=[^-]*$)/)[0] ?? "")
      .replace(/\s+/g, " ")
      .trim();
    const words = title.split(" ").length;
    if (words < 4 || words > 22) continue;
    const key = title.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ title, publisher });
    if (out.length >= max) break;
  }
  return out;
}

/**
 * The digit numbers a "compare" card shows ("32", "8,849 m" -> "8849"). Used to check that every
 * bar of a record comparison is a number from the researched facts.
 */
export function compareValue(text: string): number | null {
  const m = text.replace(/[०-९]/g, (d) => String("०१२३४५६७८९".indexOf(d))).match(/\d[\d,]*(?:\.\d+)?/);
  if (!m) return null;
  const n = Number(m[0].replace(/,/g, ""));
  return Number.isFinite(n) ? n : null;
}

/**
 * CHAPTER PLAN: a named place / thing ("Mount Everest") may be the exact shot of at most `max`
 * scenes of a full video. On 2026-12-11 "Mount Everest" was the same named shot 6 times; the rest
 * now fall back to their own visualQuery (a different view of the story). Returns a new plan.
 */
export function capNamedRepeats<T extends { named?: string }>(plan: T[], max = 2): T[] {
  const used = new Map<string, number>();
  return plan.map((scene) => {
    const key = (scene.named ?? "").trim().toLowerCase();
    if (!key) return scene;
    const n = (used.get(key) ?? 0) + 1;
    used.set(key, n);
    return n > max ? { ...scene, named: "" } : scene;
  });
}

/* ------------------------------------------------------------------------------------------------
 * PERSON SHORTS (owner, 2026-12-16: "make the Kami Rita short like the full video").
 *   PERSON_SHORTS=off -> a short about one person works as before (no photo gate, no fact pack,
 *                        no number fix, no documentary cards)
 * Until now every person rule above only worked for FULL videos, so the 15-16 Dec Kami Rita short
 * had no photo of him and facts that no web page had checked.
 * ---------------------------------------------------------------------------------------------- */
export function personShortsOn(env: Env = envOf()): boolean {
  return !off(env.PERSON_SHORTS);
}

/** The person rules that apply to one story: full videos use PERSON_RULES, shorts PERSON_SHORTS. */
export function personRulesFor(format: string, env: Env = envOf()): boolean {
  return format === "LONG" ? personRulesOn(env) : personShortsOn(env);
}

/* ------------------------------------------------------------------------------------------------
 * PERSON FIRST (owner, 2026-12-21: "search the person's real photo BEFORE the script; none = no video").
 *   PERSON_FIRST=off -> as before: the photo check runs only after the research step.
 * When the AI picks a topic about one person, their free real photos are looked up right away
 * (Wikipedia + Wikimedia Commons, no AI request). None found = that topic is dropped and the AI
 * picks another one, so no research or script request is spent on a video that would stop later.
 * ---------------------------------------------------------------------------------------------- */
export function personFirstOn(env: Env = envOf()): boolean {
  return !off(env.PERSON_FIRST);
}

/* ------------------------------------------------------------------------------------------------
 * FULL RESEARCH (owner, 2026-12-21: no full video on Friday 18 Dec).
 *   FULL_RESEARCH=strict -> as before: a full video with no web search behind it stops.
 * Default ("pack"): when no AI could search the web (Claude key invalid, Gemini's Google Search too slow),
 * the research is checked against a FREE fact pack instead (Wikipedia article + newest Google News
 * headlines), so the weekly video is still made with facts from real pages.
 * ---------------------------------------------------------------------------------------------- */
export function fullResearchStrict(env: Env = envOf()): boolean {
  return (env.FULL_RESEARCH ?? "").trim().toLowerCase() === "strict";
}
