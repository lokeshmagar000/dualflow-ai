/**
 * SCRIPT STORE, the other side: turns a finished story of the script-only Claude Code project into the block that the
 * owner pastes on the Scripts page. It uses the same checks and the same lock as the dashboard (script-format.ts).
 *
 * In that project this file is one bundled tool without any package: `pnpm --filter @dualflow/queue build:tool`
 * writes tools/script-pack/dualflow.mjs. It reads files and writes text files, nothing else: no network, no keys.
 *
 *   node tools/dualflow.mjs check <story...>             is the script ready for DualFlow?
 *   node tools/dualflow.mjs page  <story...>             approval.md for the owner, all stories on one page
 *   node tools/dualflow.mjs lock  <story...> --approved  after the owner said yes to exactly this text
 *   node tools/dualflow.mjs block <story...>             to-dualflow.json: the block to paste
 *
 * A story folder holds: claims.json, script.ne.json, script.en.json (as in the old project) and dualflow.json
 * (pictures and the text on screen). The lock is saved in locked.json.
 */
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { checkScript, lockOf, readScripts, SCRIPT_FORMAT, variantFromScript, type StoreScript } from "./script-format";

type Claim = {
  id: string;
  claim: string;
  status: string;
  as_of?: string;
  single_origin?: boolean;
  numbers?: { value: number; unit: string }[];
  sources?: { url: string }[];
};
type Sentence = { id: string; text: string; claims?: string[]; say?: Record<string, string> };
type Texts = {
  sentences: Sentence[];
  title: { text: string; claims?: string[] };
  description: { text: string; claims?: string[] };
  thumbnail: { text: string; claims?: string[] };
  comment: { text: string };
  hashtags: string[];
};
/** dualflow.json: what a script needs besides its words. `scenes` is keyed by sentence id. */
type Extra = { scenes: Record<string, { purpose: string; picture: Record<string, string> }>; ne: Record<string, unknown>; en: Record<string, unknown> } & Record<string, unknown>;
export type StoryFiles = { id: string; claims: { claims: Claim[] }; ne: Texts; en: Texts; extra: Extra };

/** "2019" becomes "twenty nineteen": the voice gets words. Only `say` entries with a digit; the others are hints for people. */
export function spokenText(s: Pick<Sentence, "text" | "say">): string {
  return Object.entries(s.say ?? {})
    .filter(([written]) => /[0-9०-९]/.test(written))
    .sort(([a], [b]) => b.length - a.length)
    .reduce((text, [written, spoken]) => {
      const escaped = written.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      return text.replace(new RegExp(`(?<![0-9०-९.,])${escaped}(?![0-9०-९]|[.,][0-9०-९])`, "gu"), () => spoken);
    }, s.text);
}

/** The claim with every number it proves, also the calculated ones the sentence leaves out ("70 percent (70 of 100)"). */
function claimText(c: Claim): string {
  const missing = (c.numbers ?? []).filter((n) => !c.claim.replace(/,/g, "").includes(String(n.value)));
  const percent = (c.numbers ?? []).filter((n) => n.unit === "percent").map((n) => `${n.value} of 100`);
  const extra = [...missing.map((n) => (n.unit === "year" ? `year ${n.value}` : `${n.value} ${n.unit}`)), ...percent];
  return extra.length ? `${c.claim} (${extra.join("; ")})` : c.claim;
}

/** One story in the store's format, without the lock. */
export function buildScript({ id, claims, ne, en, extra }: StoryFiles): Record<string, unknown> {
  const named = (t: Texts) => [...t.sentences, t.title, t.description, t.thumbnail].flatMap((l) => l.claims ?? []);
  const used = new Set([...named(ne), ...named(en)]);
  const facts = claims.claims.filter((c) => used.has(c.id));
  const factNumber = new Map(facts.map((c, i) => [c.id, i + 1]));
  const { scenes, ne: neScreen, en: enScreen, ...about } = extra;
  const post = (t: Texts, screen: Record<string, unknown>) => ({
    title: t.title.text,
    description: t.description.text,
    hashtags: t.hashtags,
    thumbnail: t.thumbnail.text,
    question: t.comment.text,
    ...screen,
  });
  return {
    id,
    ...about,
    facts: facts.map((c) => ({
      claim: claimText(c),
      sources: (c.sources ?? []).map((s) => s.url),
      note: [c.as_of ? `True for: ${c.as_of}.` : "", c.single_origin ? "All sources go back to one count or one study." : ""].filter(Boolean).join(" "),
    })),
    scenes: ne.sentences.map((line) => {
      const twin = en.sentences.find((x) => x.id === line.id);
      const plan = scenes?.[line.id];
      return {
        purpose: plan?.purpose,
        ne: spokenText(line),
        en: twin ? spokenText(twin) : "",
        facts: [...new Set([...(line.claims ?? []), ...(twin?.claims ?? [])])].flatMap((c) => factNumber.get(c) ?? []).sort((a, b) => a - b),
        picture: plan?.picture ?? {},
      };
    }),
    ne: post(ne, neScreen),
    en: post(en, enScreen),
  };
}

const withLock = (script: Record<string, unknown>) => ({ ...script, lock: lockOf(script) });
const blockOf = (scripts: Record<string, unknown>[]) => JSON.stringify({ format: SCRIPT_FORMAT, count: scripts.length, scripts }, null, 1);

export type Checked = { id: string; script: StoreScript | null; built: Record<string, unknown>; errors: string[]; warnings: string[] };

/** The same answer the dashboard will give, without what only the dashboard knows (used topics). */
export function checkStoryFiles(files: StoryFiles): Checked {
  const built = withLock(buildScript(files));
  const read = readScripts(blockOf([built]));
  const one = read.scripts[0];
  const errors = [...(read.problem ? [read.problem] : []), ...(one?.errors ?? [])];
  const sentences = [files.ne, files.en].map((t) => t.sentences.map((s) => s.id).join(","));
  if (sentences[0] !== sentences[1]) errors.push("Nepali and English must have the same sentence ids in the same order");
  const checked = one?.script ? checkScript(one.script) : { errors: [], warnings: [] };
  return { id: files.id, script: one?.script ?? null, built, errors: [...errors, ...checked.errors], warnings: checked.warnings };
}

/** The video idea, only when the script has one. */
function videoIdea(s: StoreScript): string[] {
  const d = s.direction;
  const camera = s.scenes.flatMap((x, i) => {
    const how = [x.picture.move, x.picture.transition && `comes in with ${x.picture.transition}`].filter(Boolean).join(", ");
    return how ? [`${i + 1}: ${how}`] : [];
  });
  const lines = [
    d?.idea && `Idea: ${d.idea}`,
    d?.testing && `This video tries: ${d.testing}`,
    d?.pace && `Pace after 8 seconds: ${d.pace}`,
    s.mood && `Voice and music: ${s.mood}`,
    `First picture: ${s.opening.show}`,
    d?.thumbnail && `Thumbnail picture: ${d.thumbnail.show}`,
    camera.length && `Camera: ${camera.join("; ")}`,
  ].filter(Boolean);
  return d || camera.length ? ["", "**Video idea**", "", ...lines.map((l) => `- ${l}`)] : [];
}

/** The page the owner reads: exactly the words that will be spoken and posted. */
export function approvalPage(list: Checked[], notes: Record<string, string[]> = {}): string {
  const out = [`# ${list.length} script(s) for approval`, ""];
  for (const { id, script: s, errors, warnings } of list) {
    out.push(`## ${s?.video === "full" ? "FULL VIDEO: " : ""}${s?.topic ?? id}`, "", errors.length ? "**STOPPED: this script can not be used yet.**" : "**Passed.**", "");
    for (const p of [...errors.map((e) => `STOP: ${e}`), ...(notes[id] ?? []), ...warnings]) out.push(`- ${p}`);
    if (!s) continue;
    out.push("", "| | नेपाली | English | Picture |", "| --- | --- | --- | --- |");
    s.scenes.forEach((x, i) => out.push(`| ${i + 1} | ${x.ne} | ${x.en} | ${x.picture.show} |`));
    if (s.video === "full") {
      out.push("", "**Chapters**", "", ...s.chapters.map((c) => `- Scene ${c.scene}: ${c.ne} / ${c.en}`));
      if (s.graphics.length) out.push("", "**Graphics**", "", ...s.graphics.map((g) => `- Scene ${g.scene}, ${g.kind}: ${g.ne.title}. ${g.ne.labels.map((l, i) => [l, g.values[i]].filter(Boolean).join(" ")).join(g.kind === "trip" ? " -> " : ", ")}`));
    }
    out.push(...videoIdea(s));
    for (const lang of ["ne", "en"] as const) {
      const t = s[lang];
      out.push("", `**${lang.toUpperCase()} title:** ${t.title}`, "", t.description, "", `Thumbnail: ${t.thumbnail}. On screen: ${t.hookLines.join(" / ")}. Pinned comment: ${t.question}`, "", `Hashtags as posted: ${variantFromScript(s, lang).hashtags.map((h) => `#${h.replace(/^#/, "")}`).join(" ")}`);
    }
    out.push("", "**Facts**", "");
    s.facts.forEach((f, i) => out.push(`${i + 1}. ${f.claim} ${f.note} ${f.sources.map((u) => `[${new URL(u).hostname.replace(/^www\./, "")}](${u})`).join(", ")}`));
    out.push("");
  }
  return out.join("\n");
}

/* ---------------------------------------------------------------- the command */

const SAVED = "locked.json";

function load(dir: string): StoryFiles {
  const read = (name: string) => {
    const file = path.join(dir, name);
    if (!existsSync(file)) throw new Error(`${file} is missing`);
    return JSON.parse(readFileSync(file, "utf8"));
  };
  return { id: path.basename(path.resolve(dir)), claims: read("claims.json"), ne: read("script.ne.json"), en: read("script.en.json"), extra: read("dualflow.json") };
}

/** The fact gate of the project (sources, quotes, checker). It must pass before anything here is locked. */
function factGate(dir: string): { ok: boolean; text: string[] } {
  const tool = path.join(path.dirname(fileURLToPath(import.meta.url)), "check-story.mjs");
  const run = spawnSync(process.execPath, [tool, "check", dir], { encoding: "utf8" });
  return { ok: run.status === 0, text: `${run.stdout}\n${run.stderr}`.split("\n").map((l) => l.trim()).filter((l) => /^(STOP:|note: (single-origin|caveat))/.test(l)) };
}

function main() {
  const args = process.argv.slice(2);
  const approved = args.includes("--approved");
  const [command, ...dirs] = args.filter((a) => !a.startsWith("--"));
  if (!["check", "page", "lock", "block"].includes(command ?? "") || !dirs.length) {
    throw new Error("Usage: node tools/dualflow.mjs <check|page|lock|block> <story folders...> [--approved]");
  }
  const stories = dirs.map((dir) => ({ dir, gate: factGate(dir), ...checkStoryFiles(load(dir)) }));
  const stopped = stories.filter((s) => s.errors.length || !s.gate.ok);
  for (const s of stories) {
    console.log(`${s.id}: ${s.errors.length || !s.gate.ok ? "STOPPED" : "ready"}`);
    for (const e of s.errors) console.log(`  STOP: ${e}`);
    if (!s.gate.ok) for (const e of s.gate.text.filter((t) => t.startsWith("STOP"))) console.log(`  ${e}`);
    for (const w of s.warnings) console.log(`  look: ${w}`);
  }
  if (command === "page") {
    const notes = Object.fromEntries(stories.map((s) => [s.id, s.gate.text.map((t) => t.replace(/^note: /, ""))]));
    // A story the fact gate stopped must not look fine on the page.
    writeFileSync("approval.md", approvalPage(stories.map((s) => (s.gate.ok ? s : { ...s, errors: ["the fact gate did not pass (see below)", ...s.errors] })), notes));
    console.log("Wrote approval.md");
    return;
  }
  if (stopped.length) {
    process.exitCode = 1;
    if (command !== "check") console.log("Nothing was written.");
    return;
  }
  if (command === "lock") {
    if (!approved) throw new Error("lock needs --approved, after the owner said yes to exactly this text");
    for (const s of stories) writeFileSync(path.join(s.dir, SAVED), `${JSON.stringify(s.built, null, 1)}\n`);
    console.log(`Locked ${stories.length} script(s).`);
  }
  if (command === "block") {
    const locked = stories.map((s) => {
      const file = path.join(s.dir, SAVED);
      if (!existsSync(file)) throw new Error(`${s.id} is not locked yet: show it to the owner first`);
      const saved = JSON.parse(readFileSync(file, "utf8")) as Record<string, unknown>;
      if (saved.lock !== s.built.lock || lockOf(saved) !== saved.lock) throw new Error(`${s.id} was changed after the owner approved it: show it again`);
      return saved;
    });
    writeFileSync("to-dualflow.json", `${blockOf(locked)}\n`);
    console.log(`Wrote to-dualflow.json with ${locked.length} script(s). On a Mac copy it with: pbcopy < to-dualflow.json`);
  }
}

if (process.argv[1] && existsSync(process.argv[1]) && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main();
  } catch (err) {
    console.error((err as Error).message);
    process.exitCode = 1;
  }
}
