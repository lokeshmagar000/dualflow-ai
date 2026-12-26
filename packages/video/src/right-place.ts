/**
 * RIGHT PLACE (2026-12-26; ON_SUBJECT=off = not used): when a story or a line names a known place of Nepal, the
 * picture must be of that place. The full video about Muktinath opened with Namche Bazaar, and because no thumbnail
 * photo passed the check, that same frame became all 8 thumbnails.
 *
 * Plain code on the photo site's own words, no AI call:
 *   - every shot: a picture whose words name ANOTHER known place is never used;
 *   - `strict` (frame 1 and the thumbnail): the words must name the place itself.
 * Many photo sites do not say where a picture was taken. For those the picture check gets one more rule (placeRule).
 */
import { placesIn, type NepalPlace } from "@dualflow/shared";

export type RightPlace = {
  /** The place(s) the story is about. */
  places: NepalPlace[];
  /** The picture's own words must name the place. */
  strict?: boolean;
};

/** Every known place in a text, each one once. */
export function placesNamed(text: string): NepalPlace[] {
  return [...new Set(placesIn(text.split(/[\s,;|/()"_]+/)).map((f) => f.place))];
}

/**
 * The place a story is ABOUT, from its subject ("Muktinath Temple"), else (no subject) from its title. The rhinos of
 * Chitwan are not a place: a good rhino photo often does not say where it was taken. Empty = no rule for the story.
 */
export function placesOfStory(subject: string, title: string): NepalPlace[] {
  return placesNamed(subject.trim() || title);
}

/** A place with the name of its district ("Mustang") holds every other place of that district. */
const isArea = (p: NepalPlace) => p.en.includes(p.district.en);
const inside = (p: NepalPlace, area: NepalPlace) => isArea(area) && p.district.en === area.district.en;

/** Do the photo site's words name one of these places, or a place inside it? */
export function namesPlace(tags: string, places: NepalPlace[]): boolean {
  return placesNamed(tags).some((t) => places.some((p) => t === p || inside(t, p)));
}

/** True when this picture may not be used. `line` = the search words and what the picture must show. */
export function wrongPlace(tags: string, line: string, right: RightPlace | undefined): boolean {
  const said = placesNamed(line);
  const allowed = [...said, ...(right?.places ?? [])];
  if (!allowed.length) return false;
  if (right?.strict) return !namesPlace(tags, right.places);
  const shown = placesNamed(tags);
  // Words that only name the area around the place ("Mustang" for Muktinath) are fine.
  return shown.length > 0 && !namesPlace(tags, allowed) && !shown.some((t) => allowed.some((p) => inside(p, t)));
}

/** The extra rule for the picture check, for pictures whose words do not say where they were taken. */
export function placeRule(right: RightPlace | undefined): string {
  if (!right?.places.length) return "";
  const names = right.places.map((p) => (isArea(p) ? p.en[0] : `${p.en[0]} (${p.district.en} district)`)).join(" and ");
  return `- THE PLACE of this video is ${names}, Nepal. A picture of a whole temple, monastery, town, village, valley or mountain passes ONLY
  when it really is that place or its surroundings, or the other place that this line itself names. When the photo site's words
  do not say where it is and you do not recognise the place, FAIL it. A close picture of a thing, an animal or a person may be
  from anywhere in Nepal.
`;
}
