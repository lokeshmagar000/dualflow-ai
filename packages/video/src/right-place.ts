/**
 * RIGHT PLACE (2026-12-26; ON_SUBJECT=off = not used): when a story or a line names a known place of Nepal, the
 * picture must be of that place. The full video about Muktinath opened with Namche Bazaar, and because no thumbnail
 * photo passed the check, that same frame became all 8 thumbnails.
 *
 * Plain code on the photo site's own words, no AI call:
 *   - every shot: a picture whose words name ANOTHER known place is never used;
 *   - `strict` (frame 1 and the thumbnail): the words must name the place itself.
 *   - every shot (since the Lumbini video of 2026-12-26): a picture of a whole building, town or landscape must say that it
 *     is in Nepal, and no picture may name another country. See fromSomewhereElse.
 * Many photo sites do not say where a picture was taken. For those the picture check gets one more rule (placeRule).
 */
import { placesIn, type NepalPlace } from "@dualflow/shared";
import { isNepalTopic } from "./freephotos";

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

/** Countries (and their famous sights) that stock sites name. Only for a story about a known place of Nepal. */
const OTHER_COUNTRIES =
  /\b(china|chinese|tibet|tibetan|india|indian|england|english|britain|british|uk|ireland|irish|greece|greek|meteora|spain|spanish|portugal|russia|russian|usa|america|american|europe|european|bhutan|myanmar|burma|cambodia|angkor|laos|taiwan|mongolia|malaysia|singapore|bangladesh|pakistan|egypt|morocco|mexico|brazil|australia)\b/gi;
/**
 * Words of a picture that shows a whole place: these look wrong at once when they are from somewhere else. Mountains and
 * trails too: a story about Manaslu was full of peaks that looked like the Alps (2026-12-27).
 */
const WHOLE_PLACE =
  /\b(temples?|monaster(y|ies)|gompas?|pagodas?|stupas?|shrines?|abbeys?|church(es)?|cathedrals?|mosques?|castles?|palaces?|ruins?|buildings?|architecture|villages?|towns?|city|cities|cityscape|skyline|landscapes?|countryside|valleys?|mountains?|peaks?|summits?|alpine|meadows?|trails?|hiking)\b/i;
/** Words of a close picture of a thing, a person or an animal: it may be from anywhere, the picture check looks at it. */
const CLOSE_THING =
  /\b(close ?up|macro|portrait|persons?|people|m[ae]n|wom[ae]n|child(ren)?|monks?|nuns?|pilgrims?|hands?|lamps?|candles?|incense|bells?|flowers?|lea(f|ves)|statues?|flags?|food|books?|maps?|animals?|wildlife|birds?|eagles?|yaks?|horses?|cows?|goats?|sheep|deer|elephants?|rhinos?|tigers?)\b/i;

/**
 * The photo site's words do not say Nepal, and the picture is from another country or shows a whole place somewhere.
 * In the Lumbini video a temple gate in China, an old European abbey and a cliff monastery stood for Lumbini: their words
 * named no KNOWN PLACE OF NEPAL, so the rule above let them through, and the light picture check passed them too.
 * A country that the line itself talks about is fine, but "the Chinese monastery in Lumbini" is not a temple in China.
 */
function fromSomewhereElse(tags: string, line: string): boolean {
  const saysNepal = (text: string) => isNepalTopic(text) || placesNamed(text).length > 0;
  if (saysNepal(tags)) return false;
  const said = line.toLowerCase();
  const countries = [...tags.matchAll(OTHER_COUNTRIES)].map((m) => m[0].toLowerCase());
  if (countries.some((c) => !said.includes(c))) return true;
  // Left: no country at all, or only one that the line names.
  if (countries.length && !saysNepal(line)) return false;
  return WHOLE_PLACE.test(tags) && !CLOSE_THING.test(tags);
}

/** People whose clothes say which country they are from. */
const IN_UNIFORM = /\b(soldiers?|army|armies|military|troops?|infantry|paratroopers?|commandos?|regiments?|battalions?|militia|police(m[ae]n|wom[ae]n)?|cops?|sergeants?|border guards?|honou?r guards?)\b/i;

/**
 * "Nepali soldier" showed a soldier of another army (owner, 2026-12-29): a story without a known place of Nepal had no
 * country check. In a story about Nepal, soldiers and police must be tagged Nepal by the photo site. Only when the line
 * itself speaks of another country ("the British army") may its people show. Animals and nature are not touched.
 */
export function foreignUniform(tags: string, line: string, topic: string): boolean {
  if (!isNepalTopic(`${topic} ${line}`) || !IN_UNIFORM.test(tags)) return false;
  if (isNepalTopic(tags) || placesNamed(tags).length) return false;
  const said = line.toLowerCase();
  const countries = [...tags.matchAll(OTHER_COUNTRIES)].map((m) => m[0].toLowerCase());
  return !(countries.length && countries.every((c) => said.includes(c)));
}

/** True when this picture may not be used. `line` = the search words and what the picture must show. */
export function wrongPlace(tags: string, line: string, right: RightPlace | undefined): boolean {
  const said = placesNamed(line);
  const allowed = [...said, ...(right?.places ?? [])];
  if (!allowed.length) return false;
  if (right?.strict) return !namesPlace(tags, right.places);
  if (right?.places.length && fromSomewhereElse(tags, line)) return true;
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
