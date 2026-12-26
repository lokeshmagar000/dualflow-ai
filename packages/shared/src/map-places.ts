/**
 * MAP ZOOM (part 3): known places of Nepal, and which one a story is about.
 *
 * The coordinates are written by hand and checked: each one lies in the district named here, and the mountains
 * were compared with free elevation data (docs/looks-and-map.md). The AI never gives a coordinate: a pin in the
 * wrong place would be a false fact on screen. An unknown place = no map.
 * MAP_ZOOM=off = no map in any video.
 */
type Env = Record<string, string | undefined>;
const envOf = (): Env => (globalThis as { process?: { env: Env } }).process?.env ?? {};

export function mapZoomOn(env: Env = envOf()): boolean {
  return (env.MAP_ZOOM ?? "").trim().toLowerCase() !== "off";
}

export type NepalPlace = {
  /** All spellings, the one shown on screen first. */
  en: string[];
  ne: string[];
  district: { en: string; ne: string };
  lat: number;
  lon: number;
};

const D = {
  Solukhumbu: "सोलुखुम्बु", Kaski: "कास्की", Mustang: "मुस्ताङ", Manang: "मनाङ", Gorkha: "गोरखा", Taplejung: "ताप्लेजुङ",
  Sankhuwasabha: "सङ्खुवासभा", Rasuwa: "रसुवा", Dolakha: "दोलखा", Myagdi: "म्याग्दी", Mugu: "मुगु", Dolpa: "डोल्पा", Chitwan: "चितवन",
  Bardiya: "बर्दिया", Rupandehi: "रुपन्देही", Kathmandu: "काठमाडौं", Lalitpur: "ललितपुर", Bhaktapur: "भक्तपुर", Dhanusa: "धनुषा",
  Ilam: "इलाम", Humla: "हुम्ला", Palpa: "पाल्पा", Sunsari: "सुनसरी", Darchula: "दार्चुला", Kanchanpur: "कञ्चनपुर", Tanahu: "तनहुँ",
  Kavrepalanchok: "काभ्रेपलाञ्चोक", Jumla: "जुम्ला", Dailekh: "दैलेख", Nuwakot: "नुवाकोट", Parbat: "पर्वत", Kapilbastu: "कपिलवस्तु", Khotang: "खोटाङ",
} as const;

const at = (en: string[], ne: string[], district: keyof typeof D, lat: number, lon: number): NepalPlace => ({ en, ne, district: { en: district, ne: D[district] }, lat, lon });

export const NEPAL_PLACES: readonly NepalPlace[] = [
  // Mountains
  at(["Mount Everest", "Everest", "Sagarmatha", "Mt Everest"], ["सगरमाथा", "एभरेस्ट", "माउन्ट एभरेस्ट"], "Solukhumbu", 27.986, 86.923),
  at(["Lhotse"], ["ल्होत्से"], "Solukhumbu", 27.96, 86.932),
  at(["Ama Dablam"], ["अमा दब्लम", "आमा दब्लम", "अमादब्लम"], "Solukhumbu", 27.861, 86.861),
  at(["Cho Oyu"], ["चोयु", "चो ओयु"], "Solukhumbu", 28.092, 86.66),
  at(["Makalu"], ["मकालु"], "Sankhuwasabha", 27.888, 87.087),
  at(["Kanchenjunga", "Kangchenjunga"], ["कञ्चनजङ्घा", "कञ्चनजंघा", "कञ्चनजङ्गा"], "Taplejung", 27.702, 88.144),
  at(["Machapuchare", "Machhapuchhre", "Machapuchhre", "Fishtail"], ["माछापुच्छ्रे", "माछापुच्छे"], "Kaski", 28.495, 83.949),
  at(["Annapurna", "Annapurna I"], ["अन्नपूर्ण", "अन्नपूर्णा"], "Kaski", 28.594, 83.819),
  at(["Dhaulagiri"], ["धवलागिरी", "धौलागिरी", "धवलागिरि"], "Myagdi", 28.696, 83.493),
  at(["Manaslu"], ["मनास्लु"], "Gorkha", 28.549, 84.56),
  at(["Langtang"], ["लाङटाङ", "लाङटाङ्ग", "लामटाङ"], "Rasuwa", 28.213, 85.52),
  at(["Gauri Shankar", "Gaurishankar"], ["गौरीशङ्कर", "गौरीशंकर"], "Dolakha", 27.953, 86.333),
  // Lakes, rivers, valleys
  at(["Rara Lake", "Rara"], ["रारा ताल", "रारा", "रारा दह"], "Mugu", 29.527, 82.085),
  at(["Phoksundo Lake", "Phoksundo", "Shey Phoksundo"], ["फोक्सुन्डो ताल", "फोक्सुन्डो", "शे फोक्सुन्डो"], "Dolpa", 29.195, 82.95),
  at(["Tilicho Lake", "Tilicho"], ["तिलिचो ताल", "तिलिचो"], "Manang", 28.683, 83.855),
  at(["Gosaikunda", "Gosainkunda"], ["गोसाइँकुण्ड", "गोसाईंकुण्ड", "गोसाइकुण्ड"], "Rasuwa", 28.082, 85.415),
  at(["Gokyo Lakes", "Gokyo"], ["गोक्यो ताल", "गोक्यो"], "Solukhumbu", 27.953, 86.694),
  at(["Phewa Lake", "Phewa"], ["फेवा ताल", "फेवाताल", "फेवा"], "Kaski", 28.215, 83.945),
  at(["Koshi Tappu"], ["कोशी टप्पु", "कोसी टप्पु"], "Sunsari", 26.65, 87.0),
  at(["Khumbu"], ["खुम्बु"], "Solukhumbu", 27.89, 86.73),
  // Holy and old places
  at(["Lumbini"], ["लुम्बिनी"], "Rupandehi", 27.469, 83.276),
  at(["Tilaurakot"], ["तिलौराकोट"], "Kapilbastu", 27.576, 83.054),
  at(["Muktinath"], ["मुक्तिनाथ"], "Mustang", 28.817, 83.871),
  at(["Pashupatinath"], ["पशुपतिनाथ"], "Kathmandu", 27.7105, 85.3487),
  at(["Swayambhunath", "Swayambhu"], ["स्वयम्भूनाथ", "स्वयम्भू", "स्वयम्भु"], "Kathmandu", 27.715, 85.2904),
  at(["Boudhanath", "Bouddha Stupa", "Boudha"], ["बौद्धनाथ", "बौद्धनाथ स्तूप"], "Kathmandu", 27.7215, 85.362),
  at(["Changu Narayan", "Changunarayan"], ["चाँगुनारायण", "चाँगु नारायण"], "Bhaktapur", 27.716, 85.428),
  at(["Janakpur", "Janakpurdham"], ["जनकपुर", "जनकपुरधाम"], "Dhanusa", 26.73, 85.926),
  at(["Halesi"], ["हलेसी"], "Khotang", 27.19, 86.62),
  at(["Pathibhara"], ["पाथीभरा", "पाथिभरा"], "Taplejung", 27.43, 87.767),
  at(["Tengboche"], ["तेङ्बोचे", "टेङ्बोचे"], "Solukhumbu", 27.836, 86.764),
  // Towns and villages
  at(["Kathmandu"], ["काठमाडौं", "काठमाडौँ", "काठमाण्डौं"], "Kathmandu", 27.7045, 85.307),
  at(["Bhaktapur"], ["भक्तपुर"], "Bhaktapur", 27.672, 85.428),
  at(["Pokhara"], ["पोखरा"], "Kaski", 28.21, 83.985),
  at(["Lo Manthang"], ["लो मन्थाङ", "लोमन्थाङ", "लोमान्थाङ"], "Mustang", 29.183, 83.957),
  at(["Jomsom"], ["जोमसोम"], "Mustang", 28.782, 83.73),
  at(["Lukla", "Tenzing-Hillary Airport"], ["लुक्ला"], "Solukhumbu", 27.688, 86.731),
  at(["Namche Bazaar", "Namche"], ["नाम्चे बजार", "नाम्चे"], "Solukhumbu", 27.805, 86.713),
  at(["Bandipur"], ["बन्दीपुर", "बन्दिपुर"], "Tanahu", 27.938, 84.407),
  at(["Tansen"], ["तानसेन"], "Palpa", 27.867, 83.547),
  at(["Panauti"], ["पनौती"], "Kavrepalanchok", 27.585, 85.515),
  at(["Simikot"], ["सिमिकोट"], "Humla", 29.971, 81.818),
  at(["Kalinchowk"], ["कालिञ्चोक", "कालिन्चोक"], "Dolakha", 27.755, 86.04),
  // Whole areas: the pin stands inside them
  at(["Upper Mustang", "Mustang"], ["माथिल्लो मुस्ताङ", "मुस्ताङ"], "Mustang", 29.0, 83.9),
  at(["Manang"], ["मनाङ"], "Manang", 28.667, 84.018),
  at(["Dolpa", "Dolpo"], ["डोल्पा", "डोल्पो"], "Dolpa", 29.15, 82.9),
  at(["Humla"], ["हुम्ला"], "Humla", 30.0, 81.85),
  at(["Jumla"], ["जुम्ला"], "Jumla", 29.275, 82.183),
  at(["Ilam"], ["इलाम"], "Ilam", 26.91, 87.925),
  at(["Chitwan National Park", "Chitwan"], ["चितवन राष्ट्रिय निकुञ्ज", "चितवन"], "Chitwan", 27.52, 84.42),
  at(["Bardiya National Park", "Bardiya", "Bardia"], ["बर्दिया राष्ट्रिय निकुञ्ज", "बर्दिया"], "Bardiya", 28.45, 81.4),
  at(["Shuklaphanta"], ["शुक्लाफाँटा", "शुक्लाफाटा"], "Kanchanpur", 28.86, 80.22),
  at(["Limpiyadhura"], ["लिम्पियाधुरा"], "Darchula", 30.455, 80.608),
  at(["Kalapani"], ["कालापानी"], "Darchula", 30.21, 80.98),
];

/** The small line under the name: "Kaski district", or "Nepal" when the place has the name of its district. */
export function placeLabel(place: NepalPlace, language: "ne" | "en"): { name: string; area: string } {
  const name = place[language][0]!;
  const district = place.district[language];
  if (name === district) return { name, area: language === "ne" ? "नेपाल" : "Nepal" };
  return { name, area: language === "ne" ? `${district} जिल्ला` : `${district} district` };
}

/** What may follow a Nepali place name in the same word: "पोखरामा", "सगरमाथाको". Anything else is another word. */
const SUFFIX = /^(?:मा|को|का|की|ले|लाई|बाट|देखि|सम्म|भन्दा|तिर|नजिक|नजिकै|सँग|स्थित|जस्तै|जस्तो|हिमाल|हिमालको|हिमालमा|ताल|तालको|तालमा|वरिपरि|भित्र|माथि)*$/u;

const wordsOf = (text: string) => text.normalize("NFC").split(/[\s\-–—]+/).map((w) => w.toLowerCase().replace(/[^\p{L}\p{M}\p{N}'’]/gu, "").replace(/['’]s?$/u, "")).filter(Boolean);
const NAMES = NEPAL_PLACES.flatMap((place) =>
  (["en", "ne"] as const).flatMap((language) => place[language].map((name) => ({ place, language, parts: wordsOf(name) }))),
).sort((a, b) => b.parts.length - a.parts.length); // "Rara Lake" before "Rara"

function nameAt(words: string[], i: number) {
  return NAMES.find(({ parts, language }) =>
    parts.every((part, k) => {
      const word = words[i + k];
      if (word === part) return true;
      return language === "ne" && k === parts.length - 1 && Boolean(word?.startsWith(part)) && SUFFIX.test(word!.slice(part.length));
    }),
  );
}

/** Every known place in a text, in order. `index` = the word (split at spaces) where the name starts. */
export function placesIn(text: string[]): { place: NepalPlace; index: number }[] {
  const found: { place: NepalPlace; index: number }[] = [];
  // One spoken "word" can hold two ("Everest-region"), so remember where each part came from.
  const flat = text.flatMap((w, index) => wordsOf(w).map((word) => ({ word, index })));
  const words = flat.map((f) => f.word);
  for (let i = 0; i < words.length; i++) {
    const hit = nameAt(words, i);
    if (!hit) continue;
    found.push({ place: hit.place, index: flat[i]!.index });
    i += hit.parts.length - 1;
  }
  return found;
}

/**
 * The ONE place a story is about: the only known place in its title, else the only one in the whole script.
 * Two or more places = no map, because a pin on a place that is only mentioned would mislead.
 */
export function storyPlace(title: string, lines: string[]): NepalPlace | null {
  for (const text of [title, lines.join(" ")]) {
    const places = [...new Set(placesIn(text.split(/\s+/)).map((f) => f.place))];
    if (places.length) return places.length === 1 ? places[0]! : null;
  }
  return null;
}
