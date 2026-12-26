/**
 * FULL VIDEO SCRIPT (2026-12-26): "Wikipedia says ...", "एउटा गाइडका अनुसार ..." in the voice sounds like homework, not like a
 * documentary (Muktinath had 8 such lines). The sources stay in the description; the voice says the fact, or says that it is
 * only probable. News videos are different: there the narration must say who reported a claim.
 */
const EN = [
  /\bwikipedia\b/i,
  /\baccording to (?:(?:a|an|one|some|the|our|most|many|several|tour|travel|trekking|online) )*(?:sources?|guides?|guidebooks?|websites?|sites?|blogs?|articles?|operators?)\b/i,
  /\b(?:a|an|one|some|most|many|several|other|these|the|tour|travel|trekking)\s+(?:[\w-]+\s+)?(?:guides?|guidebooks?|websites?|sites?|blogs?|articles?|operators?)\s+(?:say|claim|report|state|name|list|disagree)s?\b/i,
  /\bsources\s+(?:[\w-]+\s+)?(?:say|claim|report|state|name|list|link|give|describe|disagree|differ)\b/i,
];
// "पानीको स्रोत" (a spring) is not a source of facts: only "स्रोतअनुसार", "स्रोतहरूले" and "... स्रोतले भन्छ" count.
const NE = [
  /विकि(?:पि|पी)डिया/u,
  /स्रोत(?:हरू|हरु)?(?:का|को)?\s*अनुसार/u,
  /स्रोत(?:हरू|हरु)(?:ले)?\s+(?:यहाँ|भन्|बाझि|फरक|.{0,40}(?:गर्छन्|भन्छन्|दिन्छन्))/u,
  /स्रोतले\s+भन्/u,
  /(?:गाइड|वेबसाइट|साइट|सञ्चालक|ब्लग|लेख)(?:हरू|हरु)?(?:का|को)\s+अनुसार/u,
  /(?:गाइड|वेबसाइट|साइट|सञ्चालक|ब्लग)(?:हरू|हरु)?ले\s.{0,60}(?:भन्छ|भने)/u,
  /सञ्चालक(?:हरू|हरु)?\s+भन्छ/u,
];

/** Does this spoken line name where the fact was read? */
export function namesSource(line: string): boolean {
  const t = line.normalize("NFC");
  return [...EN, ...NE].some((r) => r.test(t));
}
