/**
 * The channel brand: "Namaste Facts".
 *
 * One brand, two channels, like the final logo files:
 *   English videos: "Namaste Facts"
 *   Nepali videos:  "Namaste Facts" + a red "नेपाली" label Colours and fonts come from the final logo
 * (Palm Bulb with red sparks, project files logos/final, copy in assets/brand/).
 *
 * Settings (environment variables, all optional):
 *   BRAND_NAME_EN / BRAND_NAME_NE        channel name written in the video
 *   BRAND_TAG_EN / BRAND_TAG_NE          small red label after the name (Nepali: "नेपाली", English: none)
 *   BRAND_TAGLINE_EN / BRAND_TAGLINE_NE  small line under the name
 *   BRAND_HASHTAGS_EN / BRAND_HASHTAGS_NE  your own hashtags added to every video (comma separated)
 *   SOCIAL_TAGS=off                      no handle line and no channel hashtag in the posted text (before 2026-12-23)
 */
import type { Language } from "./index";

/** Logo colours (same as make_final.py). */
export const BRAND_COLORS = {
  ink: "#13203F", // dark navy background
  crimson: "#C8102E", // rhododendron red: sparks and glow
  marigold: "#F5A623", // the bulb glass, highlights
  gold: "#E8901A",
  snow: "#F3F6FA",
} as const;

const DEFAULTS: Record<Language, Brand> = {
  en: { name: "Namaste Facts", tag: "", tagline: "Small facts, big wonder", hashtags: ["NamasteFacts"] },
  ne: { name: "Namaste Facts", tag: "नेपाली", tagline: "सानो तथ्य, ठूलो अचम्म", hashtags: ["NamasteFacts", "NamasteFactsNepali"] },
};

/**
 * The channel's own accounts (owner's list, 2026-11-27). The handles differ per platform, so the posted
 * text names each one. No URLs: Facebook's free plan refuses text with a link in it.
 *
 * INSTAGRAM IS LEFT OUT since 2026-12-27: @namastefacts.official was disabled by Instagram and @namastefacts.nepali
 * could not be opened. When an account is back, add its line again after YouTube:
 *   en: ["Instagram", "@namastefacts.official"],   ne: ["Instagram", "@namastefacts.nepali"],
 */
const CHANNELS: Record<Language, { follow: string; handles: [platform: string, handle: string][]; hashtag: string }> = {
  en: {
    follow: "Follow us",
    handles: [
      ["YouTube", "@namastefacts.official"],
      ["TikTok", "@namaste.facts"],
      ["Facebook", "@namastefactsofficial"],
    ],
    hashtag: "NamasteFactsOfficial",
  },
  ne: {
    follow: "हामीलाई फलो गर्नुहोस्",
    handles: [
      ["YouTube", "@namastefactsnepali"],
      ["TikTok", "@namaste.facts.nep"],
      ["Facebook", "@namastefacts.nepali"],
    ],
    hashtag: "NamasteFactsNepali",
  },
};

/** Starts the handle line, so code can find it again in a saved description. */
export const FOLLOW_MARK = "📲";

/** "📲 Follow us: YouTube @a · TikTok @b · Facebook @c": this language's accounts only. */
export function followLine(language: Language): string {
  const c = CHANNELS[language];
  return `${FOLLOW_MARK} ${c.follow}: ${c.handles.map(([platform, handle]) => `${platform} ${handle}`).join(" · ")}`;
}

/** Two brand hashtags: the brand (#NamasteFacts) and this channel's own handle (#NamasteFactsNepali). */
export function channelHashtags(language: Language, env: Env = processEnv()): string[] {
  const all = [...brandFor(language, env).hashtags, CHANNELS[language].hashtag];
  return all.filter((t, i) => all.findIndex((x) => x.toLowerCase() === t.toLowerCase()) === i).slice(0, 2);
}

/** `tag` is the small red label after the name ("" = none). */
export type Brand = { name: string; tag: string; tagline: string; hashtags: string[] };

type Env = Record<string, string | undefined>;
const processEnv = (): Env => (globalThis as { process?: { env: Env } }).process?.env ?? {};

/** The brand for one language (settings first, then the defaults above). */
export function brandFor(language: Language, env: Env = processEnv()): Brand {
  const up = language.toUpperCase();
  const d = DEFAULTS[language];
  const tags = (env[`BRAND_HASHTAGS_${up}`] ?? "")
    .split(/[,\s]+/)
    .map((t) => t.replace(/^#/, "").trim())
    .filter(Boolean);
  return {
    name: (env[`BRAND_NAME_${up}`] || d.name).trim(),
    tag: (env[`BRAND_TAG_${up}`] ?? d.tag).trim(),
    tagline: (env[`BRAND_TAGLINE_${up}`] ?? d.tagline).trim(),
    hashtags: tags.length ? tags : d.hashtags,
  };
}
