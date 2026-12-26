/**
 * CLIP LIBRARY (part 4): our own list of moving clips of Nepal, each one looked at by us before it went in.
 *
 * Why: Pixabay's search gives 20 clips for a phrase and often misses the good Nepal ones, so most shots were photos.
 * The list (nepal-clips.json) holds only the Pixabay number and our own true words for each clip, never the file.
 * A clip from here is still checked by the picture check, still counts for the 30-day no-repeat, and costs nothing.
 * "nepal" is in the words only when the clip's own page says it was filmed in Nepal.
 *   CLIP_LIBRARY=off   search only, as before
 */
import clips from "./nepal-clips.json" with { type: "json" };
import { isNepalTopic } from "./freephotos";
import { keywords } from "./stock-words";

export type LibraryClip = { id: number; words: string };

export const clipLibraryOn = (env: Record<string, string | undefined> = process.env) => (env.CLIP_LIBRARY ?? "").trim().toLowerCase() !== "off";

/** Words that fit almost every clip here, so they say nothing about which clip is right. */
const COMMON = new Set(["nepal", "nepali", "nepalese", "himalaya", "himalayan", "asia", "asian", "beautiful", "view", "video", "footage", "background", "aerial", "drone", "closeup", "shot", "scene"]);

/** A named mountain must be that mountain: "Everest snow peak" may not get another snowy peak. */
const PEAKS = ["everest", "sagarmatha", "lhotse", "makalu", "manaslu", "dhaulagiri", "kanchenjunga", "annapurna", "machapuchare", "dablam", "k2"];

/** The clips that show what one of the searches asks for, best first. Empty for a story that is not about Nepal. */
export function libraryClips(queries: string[], topic: string, used: ReadonlySet<number>, max = 4, list: LibraryClip[] = clips): LibraryClip[] {
  if (!isNepalTopic(topic)) return [];
  return list
    .filter((c) => !used.has(c.id))
    .map((clip) => {
      const have = new Set(keywords(clip.words));
      const share = (query: string) => {
        if (keywords(query).some((w) => PEAKS.includes(w) && !have.has(w))) return 0;
        const want = keywords(query).filter((w) => !COMMON.has(w));
        return want.length ? want.filter((w) => have.has(w)).length / want.length : 0;
      };
      return { clip, score: Math.max(0, ...queries.map(share)) };
    })
    .filter((c) => c.score > 0.5) // more than half of the words
    .sort((a, b) => b.score - a.score)
    .slice(0, max)
    .map((c) => c.clip);
}
