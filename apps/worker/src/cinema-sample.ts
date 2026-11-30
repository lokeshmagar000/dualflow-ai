/**
 * CINEMATIC SAMPLE: one real story ("the big cat that cannot roar", the snow leopard of Nepal)
 * made in the new cinematic documentary look, in English and Nepali, with the same functions the
 * pipeline uses: shot-type searches + documentary picture check, no repeated pictures, camera plan,
 * colour grade, kinetic captions, sound design, then the final quality check.
 *
 * Run: VOICE_PROVIDER=gemini PIXABAY_API_KEY=... GEMINI_API_KEY=... \
 *      pnpm --filter @dualflow/worker exec tsx src/cinema-sample.ts <out folder> [en|ne]
 * Uses one Gemini voice request per language + about 20 picture-check requests.
 */
import { execFileSync } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { brandFor } from "@dualflow/shared";
import { edgeVoice, getVoiceProvider, pcmDurationMs, pcmToWav, silence, type SpeechResult, type WordTiming } from "@dualflow/voice";
import {
  cinematicQueries,
  closeRenderer,
  findCheckedMedia,
  makeJobFolder,
  mergeEmptyShots,
  planCamera,
  prepareV2,
  qcSummary,
  qualityCheck,
  renderVideoV2,
  splitLongShots,
  type FoundMedia,
  type ShotType,
} from "@dualflow/video";

const out = path.resolve(process.argv[2] ?? "cinema-out");
const only = process.argv[3] as "ne" | "en" | undefined;
const FOCUS = "the snow leopard (a wild big cat of the Himalayas, Nepal)";

/**
 * Checked facts (sources):
 *  - Snow leopards cannot roar; they purr, chuff, hiss and yowl (Snow Leopard Trust; Britannica).
 *  - They usually live at 3,000-4,500 m, sometimes higher (WWF; Snow Leopard Trust).
 *  - Wide, fur-covered paws act like natural snowshoes (Snow Leopard Trust).
 *  - The thick tail is nearly as long as the body (80-105 cm), used for balance and wrapped around the face for warmth (WWF; Snow Leopard Trust).
 *  - Nepal has an estimated 301-400 snow leopards (WWF Nepal / DNPWC estimate).
 *  - Nicknamed "the ghost of the mountains" (WWF).
 */
const FACTS = [
  "Snow leopards cannot roar; they purr, chuff, hiss and yowl.",
  "Snow leopards usually live between 3,000 and 4,500 metres, sometimes higher.",
  "Their wide, fur-covered paws act like natural snowshoes.",
  "The thick tail (80-105 cm) is nearly as long as the body; it helps balance and is wrapped around the face for warmth.",
  "Nepal has an estimated 301-400 snow leopards.",
  "The snow leopard is nicknamed the ghost of the mountains.",
];

type Scene = { purpose: string; shot: ShotType; q: string[]; alt: string[]; must: string };
const SCENES: Scene[] = [
  { purpose: "hook", shot: "close", q: ["snow leopard face", "snow leopard"], alt: ["snow leopard eyes"], must: "a real snow leopard (pale grey fur with dark rosettes), its face or head clearly visible" },
  { purpose: "point", shot: "aerial", q: ["himalaya mountains", "snowy mountains peaks"], alt: ["himalaya snow ridge", "nepal mountains"], must: "high snowy Himalayan mountain peaks" },
  { purpose: "point", shot: "tracking", q: ["snow leopard walking snow", "snow leopard walking"], alt: ["snow leopard snow"], must: "a real snow leopard walking or standing on snow or rocks" },
  { purpose: "open_loop", shot: "wide", q: ["snowy mountain ridge", "mountain snow wind"], alt: ["himalaya glacier"], must: "a wild snowy mountain landscape" },
  { purpose: "example", shot: "tracking", q: ["snow leopard rocks", "snow leopard tail"], alt: ["snow leopard climbing"], must: "a real snow leopard on rocks or a cliff, its long thick tail visible" },
  { purpose: "point", shot: "close", q: ["snow leopard resting", "snow leopard lying"], alt: ["snow leopard sleeping"], must: "a real snow leopard resting or lying down" },
  { purpose: "payoff", shot: "close", q: ["snow leopard portrait", "snow leopard face"], alt: ["snow leopard yawn"], must: "a close view of a real snow leopard's face" },
  { purpose: "point", shot: "wide", q: ["nepal himalaya", "annapurna mountains", "everest mountains"], alt: ["himalaya village nepal"], must: "the Himalaya mountains of Nepal" },
  { purpose: "loop_back", shot: "close", q: ["snow leopard snow", "snow leopard winter"], alt: ["snow leopard"], must: "a real snow leopard in snow" },
];

const STORY = {
  en: {
    lines: [
      "This big cat cannot roar.",
      "The snow leopard lives in the Himalayas, usually above three thousand metres.",
      "Its wide, furry paws work like snowshoes on deep snow.",
      "But its strangest secret is not in its paws.",
      "Its thick tail is almost as long as its body, and keeps it balanced on cliffs.",
      "On freezing nights, it wraps that tail around its face like a scarf.",
      "And unlike lions and tigers, it cannot roar. It purrs and chuffs instead.",
      "Only about three hundred to four hundred live in Nepal's mountains.",
      "That's why they call it the silent ghost of the mountains.",
    ],
    text: {
      hookLines: ["This big cat", "can't roar"],
      hookHighlight: 1,
      topicChip: "Snow leopard",
      emphasis: ["roar", "himalayas", "snowshoes", "strangest", "tail", "scarf", "purrs", "nepal's", "ghost"],
      cards: [{ order: 8, kind: "number" as const, big: "300-400", small: "in Nepal" }],
      followText: "Follow for Part 2",
    },
  },
  ne: {
    lines: [
      "यो ठूलो बिरालो गर्जन सक्दैन।",
      "हिउँ चितुवा हिमालमा, प्रायः तीन हजार मिटरभन्दा माथि बस्छ।",
      "यसका फराकिला, भुत्लादार पन्जा हिउँमा हिँड्ने जुत्ताजस्तै काम गर्छन्।",
      "तर यसको सबैभन्दा अनौठो रहस्य पन्जामा छैन।",
      "यसको बाक्लो पुच्छर झन्डै शरीरजत्तिकै लामो हुन्छ, र भीरमा सन्तुलन मिलाउँछ।",
      "चिसो रातमा, यसले त्यही पुच्छर मफलरजस्तै अनुहारमा बेर्छ।",
      "अनि सिंह र बाघजस्तो यो गर्जन सक्दैन, बरु घुरघुर आवाज निकाल्छ।",
      "नेपालका हिमालमा यस्ता चितुवा जम्मा तीन सयदेखि चार सयजति मात्र छन्।",
      "त्यसैले यसलाई हिमालको मौन भूत भनिन्छ।",
    ],
    text: {
      hookLines: ["यो ठूलो बिरालो", "गर्जन सक्दैन"],
      hookHighlight: 1,
      topicChip: "हिउँ चितुवा",
      emphasis: ["गर्जन", "हिमालमा", "जुत्ताजस्तै", "अनौठो", "पुच्छर", "मफलरजस्तै", "घुरघुर", "नेपालका", "भूत"],
      cards: [{ order: 8, kind: "number" as const, big: "३००-४००", small: "नेपालमा" }],
      followText: "भाग २ का लागि फलो गर्नुहोस्",
    },
  },
};

/** Checked pictures, found once and shared by both languages (fewer picture checks). */
const found = new Map<string, FoundMedia | null>();
const usedIds = new Set<number>();
const report: string[] = [];

async function speak(texts: string[], language: "ne" | "en"): Promise<SpeechResult[]> {
  const provider = getVoiceProvider("cinema-sample");
  try {
    if (provider.speakMany) return (await provider.speakMany(texts, language)).pieces;
    const res: SpeechResult[] = [];
    for (const t of texts) res.push(await provider.speak(t, language));
    return res;
  } catch (err) {
    console.warn(`Voice ${provider.name} failed (${(err as Error).message}); using Edge TTS instead.`);
    const edge = edgeVoice();
    const res: SpeechResult[] = [];
    for (const t of texts) res.push(await edge.speak(t, language));
    return res;
  }
}

function glue(pieces: SpeechResult[], gapMs: number) {
  const pcm: Buffer[] = [];
  const words: WordTiming[] = [];
  const lines: { startMs: number; endMs: number }[] = [];
  let t = 0;
  pieces.forEach((p, i) => {
    if (i > 0) {
      pcm.push(silence(gapMs));
      t += gapMs;
    }
    words.push(...p.words.map((w) => ({ text: w.text, startMs: w.startMs + t, endMs: w.endMs + t })));
    const len = pcmDurationMs(p.pcm);
    lines.push({ startMs: t, endMs: t + len });
    pcm.push(p.pcm);
    t += len;
  });
  const all = Buffer.concat(pcm);
  return { wav: pcmToWav(all), durationMs: pcmDurationMs(all), words, lines };
}

async function picture(key: string, queries: string[], must: string, dir: string, seconds: number) {
  if (!found.has(key)) {
    const m = await findCheckedMedia(queries, must, FOCUS, "SHORT", dir, `pick-${key}`, usedIds, seconds);
    found.set(key, m ? { ...m, file: path.join(dir, m.file) } : null);
    report.push(`${key}: ${m ? `${m.kind} ${m.sourceUrl} sharp ${Math.round((m.sharpness ?? 1) * 100)}% zone ${m.subjectZone ?? "?"}${m.checked ? " (checked)" : " (NOT checked)"}` : "nothing passed -> the shot before stays on longer"}`);
  }
  return found.get(key) ?? null;
}

async function make(language: "ne" | "en") {
  const story = STORY[language];
  const brand = brandFor(language);
  const job = await makeJobFolder();
  console.log(`[${language}] voice...`);
  const voice = glue(await speak(story.lines, language), 140);
  await writeFile(path.join(job.dir, "voice.wav"), voice.wav);

  // Shots: one per line; a line longer than ~3.2 s is cut into pieces that show other views of the SAME subject.
  type Shot = { startMs: number; endMs: number; order: number; extra: boolean };
  const shots: Shot[] = [];
  voice.lines.forEach((l, i) => {
    const end = i + 1 < voice.lines.length ? voice.lines[i + 1]!.startMs : voice.durationMs;
    for (const piece of splitLongShots([{ startMs: l.startMs, endMs: end, order: i + 1 }])) shots.push(piece);
  });
  const media: (FoundMedia | null)[] = [];
  const pieceNo = new Map<number, number>();
  for (const s of shots) {
    const sc = SCENES[s.order - 1]!;
    const k = pieceNo.get(s.order) ?? 0;
    pieceNo.set(s.order, k + 1);
    const seconds = (s.endMs - s.startMs) / 1000;
    const queries = k === 0 ? cinematicQueries(sc.q, sc.shot) : [...sc.alt.slice((k - 1) % sc.alt.length), ...sc.q];
    media.push(await picture(`${s.order}-${k}`, queries, sc.must, job.dir, seconds));
  }
  // No repeats: the same clip twice counts as empty, then empty shots are merged into the one before.
  const seen = new Set<string>();
  const unique = media.map((m) => {
    if (!m) return null;
    const id = `${m.provider}:${m.id}`;
    if (seen.has(id)) return null;
    seen.add(id);
    return m;
  });
  const merged = mergeEmptyShots(shots, unique);
  const camera = planCamera(
    merged.shots.map((s, i) => ({
      ...s,
      purpose: SCENES[s.order - 1]!.purpose,
      shot: SCENES[s.order - 1]!.shot,
      extra: i > 0 && merged.shots[i - 1]!.order === s.order,
      year: false,
      photo: merged.media[i]?.kind === "image",
    })),
  );
  const toUrl = async (m: FoundMedia, i: number) => {
    const file = `shot-${i}${path.extname(m.file)}`;
    execFileSync("cp", [m.file, path.join(job.dir, file)]);
    return { src: job.url(file), kind: m.kind, durationSec: m.durationSec, ...(m.subjectZone ? { subjectZone: m.subjectZone } : {}) };
  };
  const shotProps = [];
  for (const [i, s] of merged.shots.entries()) {
    const m = merged.media[i];
    shotProps.push({ startMs: s.startMs, endMs: s.endMs, media: m ? await toUrl(m, i) : null, ...camera[i]! });
  }

  const props = await prepareV2({
    job,
    language,
    audioFile: job.url("voice.wav"),
    durationMs: voice.durationMs,
    words: voice.words,
    lines: voice.lines.map((l, i) => ({ order: i + 1, purpose: SCENES[i]!.purpose, ...l })),
    shots: shotProps,
    text: story.text,
    fallbackHook: story.text.hookLines.join(" "),
    brand: brand.name,
    brandTag: brand.tag,
    cinema: { grade: "wildlife" },
  });
  const qc = qualityCheck({
    language,
    hookLines: props.hook.lines,
    shots: merged.shots.map((s, i) => {
      const m = merged.media[i];
      return { id: m ? `${m.provider}:${m.id}` : null, checked: Boolean(m && (m as { checked?: boolean }).checked), lowRes: (m?.sharpness ?? 1) < 0.6, durationMs: s.endMs - s.startMs, transition: props.shots[i]?.transition };
    }),
    spokenLines: story.lines,
    captionWords: voice.words.map((w) => w.text),
    facts: FACTS,
    cards: props.cards.map((c) => c.big),
    lastPurpose: "loop_back",
    musicVolume: props.musicVolume,
    logoScale: 0.7,
    devanagari: language === "ne" ? 1 : undefined,
  });
  report.push(`[${language}] ${qcSummary(qc)}`, `[${language}] shots: ${props.shots.map((s) => `${s.transition}/${s.move}`).join(" ")}`);
  console.log(`[${language}] ${qcSummary(qc)}`);
  console.log(`[${language}] rendering...`);
  const raw = path.join(job.dir, "raw.mp4");
  await renderVideoV2(props, raw);
  execFileSync("ffmpeg", ["-v", "error", "-y", "-i", raw, "-c:v", "copy", "-af", "loudnorm=I=-14:TP=-1.5:LRA=11", "-c:a", "aac", "-b:a", "192k", path.join(out, `cinematic-${language}.mp4`)]);
  await writeFile(path.join(out, `qc-${language}.json`), JSON.stringify(qc, null, 2));
}

await mkdir(out, { recursive: true });
for (const language of only ? [only] : (["en", "ne"] as const)) await make(language);
await closeRenderer();
await writeFile(path.join(out, "pictures.txt"), report.join("\n") + "\n");
console.log(report.join("\n"));
console.log(`Done: ${out}`);
