/** The script faults of the Muktinath full video (26 Dec 2026). Lines are from the real scripts. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { namesSource } from "./spoken-sources";
import { numberFixPrompt } from "./numberfix";

test("lines that say where a fact was read are found", () => {
  for (const line of [
    "Wikipedia says the shrine is sacred to both Hindus and Buddhists.",
    "One guide says the flame was an offering made by Brahma himself.",
    "Tour sources link the shrine with sacred Shaligram stones, which stand for earth.",
    "A sacred-places site says Rama installed a linga at the nearby Jwala Mai temple.",
    "A travel operator says natural gas, mostly methane, seeps up through rock faults.",
    "Sources disagree: Wikipedia says natural gas, while travel sites say methane.",
    "Some guides name three flames but say only two burn now.",
    "विकिपिडियाले भन्छ, यो मन्दिर हिन्दु र बौद्ध दुवैका लागि पवित्र हो।",
    "स्रोतअनुसार उचाइ तीन हजार सात सय दसदेखि तीन हजार आठ सयसम्म छ।",
    "पर्यटन स्रोतहरूका अनुसार यहाँ पवित्र शालिग्राम ढुङ्गा छन्।",
    "एउटा गाइडका अनुसार, यो आगो ब्रह्मा आफैले चढाएको आहुति थियो।",
    "एउटा पवित्र स्थलको स्रोतले भन्छ, रामले लिङ्ग स्थापना गरे।",
    "पर्यटन स्रोतहरूले यहाँ पाँच तत्व सूचीबद्ध गर्छन्।",
    "यो आगो के हो? एक यात्रा सञ्चालक भन्छन्, मुख्यतः मिथेन ग्यास चट्टानको चीरबाट निस्कन्छ।",
    "केही गाइडहरूले तीनवटा आगो भने पनि अहिले दुईवटा मात्र बल्छ भन्छन्।",
  ]) assert.ok(namesSource(line), line);
});

test("normal lines, springs and legends are not sources", () => {
  for (const line of [
    "Buddhist tradition says Padmasambhava meditated at this place.",
    "The Skanda Purana describes Brahma's fire sacrifice at this place.",
    "Its water sources lie high in the mountains.",
    "Sherpa guides carry the ropes up the icefall.",
    "Scientists say the glacier is melting.",
    "यो पानीको स्रोत हिउँबाट बन्छ।",
    "स्कन्द पुराणले यस ठाउँमा ब्रह्माको अग्नि यज्ञको वर्णन गर्छ।",
    "गाइडहरूले डोरी बोक्छन्।",
  ]) assert.ok(!namesSource(line), line);
});

test("the fix request explains what to do with a source line, and leaves other requests alone", () => {
  const line = { order: 14, parts: ["Wikipedia says the shrine is sacred."], numbers: [] };
  assert.match(numberFixPrompt("en", ["a"], [{ ...line, source: true }]).prompt, /Scene 14 \(names a source\)/);
  assert.match(numberFixPrompt("en", ["a"], [{ ...line, source: true }]).prompt, /Keep the doubt/);
  assert.doesNotMatch(numberFixPrompt("en", ["a"], [line]).prompt, /names a source/);
  assert.match(numberFixPrompt("ne", ["a"], [line]).prompt, /एक सय दस दशमलव सात छ/);
});
