// TEMPORARY: a story with a ready plan on the empty test database (removed before merge). The night code does the rest.
import { prisma } from "@dualflow/db";
import { enqueue } from "@dualflow/queue";
import { JOB_NAMES } from "@dualflow/shared";

const scene = (purpose: string, idea: string, visualQuery: string, mustShow: string, altQuery = "bengal tiger walking") => ({ purpose, idea, visualQuery, backupQuery: "bengal tiger", altQuery, newsPhoto: "", mustShow, proves: "", named: "", similar: "", shot: "close" });
const facts = [
  "Nepal's 2026 census counted 429 wild tigers. In 2009 there were only 121.",
  "Tigers in Chitwan live in tall grassland and forest beside herds of chital (spotted deer), their main prey.",
  "King Mahendra approved the plan for Chitwan National Park in 1970. Hunting ended there.",
  "Soldiers of the Nepal Army patrol the park against poachers.",
];
const say: [string, string][] = [
  ["hook", "नेपालमा अहिले चार सय उनन्तीस जंगली बाघ छन्।"],
  ["point", "तर सन् दुई हजार नौमा जम्मा एक सय एक्काइस मात्र थिए।"],
  ["point", "बाघ अग्लो घाँसे मैदानमा बस्छ, र त्यहीँ बस्ने चित्तलको सिकार गर्छ।"],
  ["point", "राजा महेन्द्रले चितवनमा राष्ट्रिय निकुञ्ज बनाउने योजना स्वीकृत गरे, र त्यहाँ सिकार खेल्न रोकियो।"],
  ["payoff", "अहिले नेपाली सेनाका जवानहरू दिनरात जङ्गलमा गस्ती गर्छन्। त्यसैले बाघ फर्किए।"],
  ["loop_back", "बाघ कि चित्तल, तपाईं पहिले कुन हेर्न चाहनुहुन्छ?"],
];
const VARIANT = {
  language: "ne" as const, title: "नेपालमा अब 429 जंगली बाघ", description: "नेपालका बाघहरू", hashtags: ["नेपाल"], thumbnailHeadline: "429 जंगली बाघ",
  scenes: { create: say.map(([purpose, text], i) => ({ order: i + 1, purpose, text })) },
  style: {
    hookLines: ["429 जंगली बाघ", "अहिले नेपालमा"], hookHighlight: 0, topicChip: "नेपालका बाघ", emphasis: [], followText: "थप तथ्यका लागि फलो गर्नुहोस्", popText: "", payoffText: "बाघ फर्किए",
    cards: [{ order: 1, kind: "number", big: "429", small: "जंगली बाघ" }, { order: 2, kind: "number", big: "121", small: "बाघ मात्र" }],
    mentions: [
      { order: 3, word: "चित्तलको", name: "Chital", kind: "animal" },
      { order: 4, word: "महेन्द्रले", name: "Mahendra of Nepal", kind: "person" },
      { order: 5, word: "सेनाका", name: "Nepal Army patrol", kind: "thing" },
    ],
    choices: [
      { word: "बाघ", label: "बाघ", name: "Bengal tiger", kind: "animal" },
      { word: "चित्तल", label: "चित्तल", name: "Chital", kind: "animal" },
    ],
  },
};
const workspace = await prisma.workspace.upsert({ where: { slug: "default" }, update: {}, create: { slug: "default", name: "DualFlow" } });
await prisma.budget.create({ data: { workspaceId: workspace.id, period: "DAILY", capUsd: 5 } });
const topic = await prisma.topic.create({ data: { workspaceId: workspace.id, title: "Nepal now has 429 wild tigers", source: "MANUAL", status: "USED" } });
const story = await prisma.story.create({
  data: {
    workspaceId: workspace.id, topicId: topic.id, format: "SHORT", status: "GENERATING",
    variants: { create: [VARIANT] },
    visualPlan: [
      scene("hook", "429 wild tigers now live in Nepal", "bengal tiger face", "a Bengal tiger"),
      scene("point", "In 2009 only 121 tigers were left", "bengal tiger alone", "one Bengal tiger alone"),
      scene("point", "They live in tall grassland, where spotted deer live too, and hunt them", "bengal tiger tall grass", "a Bengal tiger in tall grass"),
      scene("point", "King Mahendra approved a national park in Chitwan in 1970, and hunting ended", "bengal tiger forest", "a Bengal tiger in a forest"),
      scene("payoff", "Soldiers patrol the forest day and night, so the tigers came back", "bengal tiger walking", "a Bengal tiger walking"),
      scene("loop_back", "Question: tiger or deer, which one would you like to see first?", "bengal tiger water", "a Bengal tiger near water"),
    ],
    research: {
      summary: facts.join(" "), facts: facts.map((claim) => ({ claim, sourceUrl: "" })), thumbnailQuery: "bengal tiger face", focus: "Wild Bengal tigers in Nepal",
      broll: ["bengal tiger close up", "bengal tiger walking forest", "bengal tiger cub", "bengal tiger drinking water", "bengal tiger resting", "bengal tiger running"].map((query) => ({ query, mustShow: "a Bengal tiger" })),
      subject: "Bengal tiger", heroShot: { query: "bengal tiger face", mustShow: "a Bengal tiger looking at the camera" }, place: "Nepal", people: "", grade: "wildlife", mood: "pride",
      chapters: [], person: "", personCheck: null, hookMoments: [], personHeadlines: [], sources: [], factsChecked: true, avoidNumbers: [],
    },
  },
  include: { variants: true },
});
for (const v of story.variants) await enqueue(JOB_NAMES.voice, { storyId: story.id, variantId: v.id, run: story.run });
console.log(`Sample story added (${story.id})`);
await prisma.$disconnect();
