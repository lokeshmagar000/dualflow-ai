/**
 * PERSON FIRST for EVERY idea (owner, 2026-12-22): "choose only the topic; then: is it about a person?
 * then look for their photo; only then the research and the script, or the tokens are wasted."
 *
 * The AI-picked topics already come with the person's name. Your own ideas do not, so on 21 December the
 * Kami Rita idea used its AI research requests before the photo check stopped it. This file finds the
 * person from the title alone:
 *   1. a name saved in the notes ("The video is about: Kami Rita."),
 *   2. FREE: names in the title, looked up on Wikipedia + Wikidata (is this page a human?),
 *   3. only for a title without English capital letters (e.g. in Nepali): one small AI question.
 */
import { z } from "zod/v4";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { claude, currentModel, fallbackOptions } from "./client";
import { claudeCost, type CostLine } from "./cost";
import { askGeminiJson } from "./gemini";
import { isMockAI } from "./mock";
import { withGeminiBackup } from "./provider";

const UA = { "user-agent": "NamasteFactsBot/1.1 (https://github.com/lokeshmagar000/dualflow-ai; educational short videos)" };
const NOTE = /^The video is about: (.+)\.$/m;

/** The person saved in a topic's notes, or "". */
export function personFromNotes(notes: string | null | undefined): string {
  return NOTE.exec(notes ?? "")?.[1]?.trim() ?? "";
}

/** The notes with the person's name on their own line, so the research uses the name the photos were found with. */
export function notesWithPerson(notes: string | null | undefined, person: string | null | undefined): string {
  const name = person?.trim();
  if (!name || personFromNotes(notes)) return notes ?? "";
  return [notes?.trim(), `The video is about: ${name}.`].filter(Boolean).join("\n");
}

/** Possible names in a title: 2-4 words in a row that start with a capital. Longest first, at most 50 (one Wikipedia call). */
export function nameCandidates(title: string): string[] {
  const out = new Set<string>();
  const runs = title.replace(/[’']s\b/g, " |").match(/\p{Lu}[\p{L}.-]*(?: \p{Lu}[\p{L}.-]*)+/gu) ?? [];
  for (const run of runs) {
    const words = run.split(" ");
    for (let size = Math.min(4, words.length); size >= 2; size--) {
      for (let i = 0; i + size <= words.length; i++) out.add(words.slice(i, i + size).join(" "));
    }
  }
  return [...out].sort((a, b) => b.split(" ").length - a.split(" ").length).slice(0, 50);
}

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { headers: UA, signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`${new URL(url).hostname} said ${res.status}`);
  return (await res.json()) as T;
}

/** The one human named in the title (their Wikipedia title), or "" for none or several. Throws when a site does not answer. */
async function humanInTitle(title: string): Promise<string> {
  const names = nameCandidates(title);
  if (names.length === 0) return "";
  const q = new URLSearchParams({ action: "query", format: "json", titles: names.join("|"), redirects: "1", prop: "pageprops", ppprop: "wikibase_item", origin: "*" });
  const wiki = await getJson<{ query?: { pages?: Record<string, { title?: string; pageprops?: { wikibase_item?: string } }> } }>(`https://en.wikipedia.org/w/api.php?${q}`);
  const pages = Object.values(wiki.query?.pages ?? {}).filter((p) => p.title && p.pageprops?.wikibase_item);
  if (pages.length === 0) return "";
  const ids = [...new Set(pages.map((p) => p.pageprops!.wikibase_item!))];
  const d = new URLSearchParams({ action: "wbgetentities", format: "json", ids: ids.join("|"), props: "claims", origin: "*" });
  type Claims = { claims?: { P31?: { mainsnak?: { datavalue?: { value?: { id?: string } } } }[] } };
  const data = await getJson<{ entities?: Record<string, Claims> }>(`https://www.wikidata.org/w/api.php?${d}`);
  // P31 = "instance of", Q5 = "human".
  const humans = ids.filter((id) => data.entities?.[id]?.claims?.P31?.some((c) => c.mainsnak?.datavalue?.value?.id === "Q5"));
  // Two people in one title ("Tenzing Norgay and Edmund Hillary") is a story about an event, not about one person.
  return humans.length === 1 ? pages.find((p) => p.pageprops!.wikibase_item === humans[0])!.title! : "";
}

const PersonSchema = z.object({
  person: z
    .string()
    .describe("ONLY when the video is about ONE real, named person: their name exactly as the title of their English Wikipedia article, e.g. 'Kami Rita'. Empty string for every other topic"),
});

async function askPerson(title: string): Promise<{ person: string; costs: CostLine[] }> {
  const system = "You read the topic of a video and say if it is about one real, named person.";
  const prompt = `Topic: "${title}"`;
  return withGeminiBackup(
    "Person check",
    async () => {
      const model = currentModel();
      const res = await claude().beta.messages.parse({
        model,
        max_tokens: 1000,
        ...fallbackOptions(),
        output_config: { effort: "low", format: betaZodOutputFormat(PersonSchema) },
        system,
        messages: [{ role: "user", content: prompt }],
      });
      if (!res.parsed_output) throw new Error("Could not read the person check from the model.");
      return { person: res.parsed_output.person.trim(), costs: [claudeCost(model, res.usage)] };
    },
    async () => {
      const { value, cost } = await askGeminiJson(PersonSchema, { system, prompt });
      return { person: value.person.trim(), costs: [cost] };
    },
  );
}

/**
 * The one real person a topic is about, or "". Never throws: when it cannot be found out, the research goes on
 * and the photo check after it still protects the script.
 * `mayAsk`: is one small AI request allowed now? (Only asked for titles the free way cannot read.)
 */
export async function findTopicPerson(topic: { title: string; notes?: string | null }, mayAsk: () => Promise<boolean>): Promise<{ person: string; costs: CostLine[] }> {
  const saved = personFromNotes(topic.notes);
  if (saved || isMockAI()) return { person: saved, costs: [] };
  try {
    if (/\p{Lu}/u.test(topic.title)) return { person: await humanInTitle(topic.title), costs: [] };
    return (await mayAsk()) ? await askPerson(topic.title) : { person: "", costs: [] };
  } catch (err) {
    console.warn(`[person-first] Could not check if "${topic.title}" is about a person (${(err as Error).message.slice(0, 150)}).`);
    return { person: "", costs: [] };
  }
}
