// TEMPORARY: does the script AI fill `choices` when it should, and leave it empty when it should?
import { writeScript, type Script } from "@dualflow/ai";
const topics = [
  { title: "Red pandas in Nepal live only high in bamboo forest", subject: "Red panda", facts: ["Red pandas live between 2,200 and 4,800 m in Nepal.", "They eat almost only bamboo leaves.", "Snow leopards hunt them.", "Red pandas sleep in trees."], ask: "Question: red panda or snow leopard, which one do you like more?" },
  { title: "Tilicho Lake lies at 4,919 m", subject: "Tilicho Lake", facts: ["Tilicho Lake lies at 4,919 m in Manang.", "Rara Lake is the biggest lake of Nepal, at 2,990 m.", "Tilicho freezes in winter.", "It lies near the Annapurna range."], ask: "Question: Tilicho or Rara, which lake would you visit?" },
  { title: "Nepal's flag is the only one that is not a rectangle", subject: "Flag of Nepal", facts: ["Nepal's flag is the only national flag that is not a rectangle.", "It has two triangles.", "The sun and the moon are on it.", "The constitution explains how to draw it."], ask: "Question: did you know this?" },
  { title: "Honey hunters of Nepal climb cliffs", subject: "Himalayan giant honey bee", facts: ["The Himalayan giant honey bee is up to 3 cm long.", "It builds nests on cliffs.", "Gurung honey hunters climb rope ladders.", "They collect honey twice a year."], ask: "Question: would you climb it, yes or no?" },
];
const visual = (purpose: string, idea: string, q: string) => ({ purpose, idea, visualQuery: q, backupQuery: q, altQuery: q, newsPhoto: "", mustShow: q, proves: "", named: "", similar: "", shot: "close" });
await Promise.all(topics.flatMap((t) => (["ne", "en"] as const).map(async (language) => {
  const research = { summary: t.facts.join(" "), facts: t.facts.map((claim) => ({ claim, sourceUrl: "" })), thumbnailQuery: t.subject, focus: t.subject, broll: [], subject: t.subject, heroShot: { query: t.subject, mustShow: t.subject }, place: "Nepal", people: "", grade: "wildlife", mood: "pride", chapters: [], person: "", hookMoments: [],
    visualPlan: [...t.facts.map((f, i) => visual(["hook", "point", "point", "payoff"][i]!, f, t.subject.toLowerCase())), visual("loop_back", t.ask, t.subject.toLowerCase())] };
  try {
    const { script } = await writeScript({ language, title: t.title, format: "SHORT", research: research as never });
    const s = script as Script;
    console.log(`[choices] ${language} "${s.scenes.at(-1)?.text}" -> ${JSON.stringify(s.choices)}`);
  } catch (err) { console.log(`[choices] ${language} ${t.title}: ${(err as Error).message.slice(0, 200)}`); }
})));
