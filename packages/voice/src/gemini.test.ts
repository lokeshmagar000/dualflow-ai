/**
 * Tests for the Gemini voice, with a fake fetch (no key, no internet).
 */
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { geminiVoice, pickVoice, splitAtPauses, fitWords, speakingWeight, trimSilence, VoiceQuotaError } from "./gemini";
import { spokenNumber } from "./mock";
import { makeVoiceover } from "./voiceover";
import { pcmDurationMs, pcmToWav, SAMPLE_RATE, silence } from "./wav";

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

/** A loud tone of `ms` milliseconds (stands in for speech). */
function tone(ms: number): Buffer {
  const samples = Math.round((SAMPLE_RATE * ms) / 1000);
  const buf = Buffer.alloc(samples * 2);
  for (let i = 0; i < samples; i++) buf.writeInt16LE(Math.round(Math.sin(i / 5) * 8000), i * 2);
  return buf;
}

/** Fake Gemini: answers every request with `pcm`, and remembers the requests. */
function fakeGemini(pcm: Buffer, status = 200) {
  const calls: any[] = [];
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    calls.push({ url, headers: init.headers, body: JSON.parse(String(init.body)) });
    if (status !== 200) return new Response('{"error":{"code":429}}', { status });
    const body = { candidates: [{ content: { parts: [{ inlineData: { data: pcm.toString("base64") } }] } }] };
    return new Response(JSON.stringify(body), { status: 200 });
  }) as typeof fetch;
  return calls;
}

test("cuts one recording into scenes at the pauses", () => {
  // Three "scenes" of speech (1 s, 2 s, 1 s) with 600 ms pauses between them.
  const pcm = Buffer.concat([tone(1000), silence(600), tone(2000), silence(600), tone(1000)]);
  const parts = splitAtPauses(pcm, [10, 20, 10]);
  const lengths = parts.map(pcmDurationMs);
  assert.equal(parts.length, 3);
  // Each cut lands in the middle of a pause: 1000+300, 300+2000+300, 300+1000.
  assert.ok(Math.abs(lengths[0]! - 1300) <= 40, `first ${lengths[0]}`);
  assert.ok(Math.abs(lengths[1]! - 2600) <= 40, `second ${lengths[1]}`);
  assert.ok(Math.abs(lengths[2]! - 1300) <= 40, `third ${lengths[2]}`);
});

test("word times are stretched to fit the real audio length", () => {
  const words = fitWords("नमस्ते साथीहरू आज", "ne", 3000);
  assert.equal(words.length, 3);
  assert.ok(words[0]!.startMs >= 0);
  assert.ok(words.at(-1)!.endMs <= 3000 && words.at(-1)!.endMs > 2500);
});

test("all scenes go in ONE request (saves the free daily limit)", async () => {
  process.env.GEMINI_API_KEY = "test-key";
  const pcm = Buffer.concat([tone(1000), silence(600), tone(1000)]);
  const calls = fakeGemini(pcm);
  const vo = await makeVoiceover(geminiVoice(), "ne", [
    { order: 1, text: "नमस्ते साथीहरू" },
    { order: 2, text: "फलो गर्नुहोस्" },
  ]);
  assert.equal(calls.length, 1);
  assert.equal(vo.requests, 1);
  assert.equal(vo.scenes.length, 2);
  assert.equal(calls[0].headers["x-goog-api-key"], "test-key"); // key in a header, not the URL
  assert.ok(!String(calls[0].url).includes("test-key"));
  const body = calls[0].body;
  assert.deepEqual(body.generationConfig.responseModalities, ["AUDIO"]);
  assert.equal(body.generationConfig.speechConfig.voiceConfig.prebuiltVoiceConfig.voiceName, "Aoede"); // first default voice when there is no story id
  assert.match(body.contents[0].parts[0].text, /नमस्ते साथीहरू\n\nफलो गर्नुहोस्/);
  assert.ok(vo.cues.length > 0); // subtitles were made
});

test("a used-up free limit (429) becomes VoiceQuotaError", async () => {
  process.env.GEMINI_API_KEY = "test-key";
  fakeGemini(Buffer.alloc(0), 429);
  await assert.rejects(geminiVoice().speak("नमस्ते", "ne"), VoiceQuotaError);
});

test("each story gets one of the chosen voices, and always the same one", () => {
  const picks = new Set<string>();
  for (let i = 0; i < 20; i++) {
    const v = pickVoice("Aoede,Charon", `story-${i}`);
    assert.equal(v, pickVoice("Aoede,Charon", `story-${i}`)); // same story, same voice
    picks.add(v);
  }
  assert.deepEqual([...picks].sort(), ["Aoede", "Charon"]); // both voices are used
  assert.equal(pickVoice("Charon"), "Charon");
});

test("picks the long scene pauses, not the short comma pauses near them", () => {
  // Scene 1 has a comma pause (120 ms) right where a cut by text length would land;
  // the real scene pauses are long (700 ms).
  const pcm = Buffer.concat([
    tone(800), silence(120), tone(1500), silence(700), // scene 1 (with a comma pause)
    tone(1200), silence(700), // scene 2
    tone(1000), // scene 3
  ]);
  const parts = splitAtPauses(pcm, [10, 10, 10]); // equal weights: expected cuts are in the wrong places
  const lengths = parts.map(pcmDurationMs);
  assert.ok(Math.abs(lengths[0]! - (800 + 120 + 1500 + 350)) <= 40, `first ${lengths[0]}`);
  assert.ok(Math.abs(lengths[1]! - (350 + 1200 + 350)) <= 40, `second ${lengths[1]}`);
});

test("trimSilence keeps a little quiet at both ends but drops long silences", () => {
  const pcm = Buffer.concat([silence(900), tone(1000), silence(800)]);
  const trimmed = pcmDurationMs(trimSilence(pcm, 120));
  assert.ok(trimmed >= 1200 && trimmed <= 1300, `trimmed ${trimmed}`);
});

test("speaking weight grows with the number of words", () => {
  assert.ok(speakingWeight("one two three four five six", "en") > speakingWeight("one two", "en"));
});

test("'#N' takes the voices in turn, so every video changes voice", () => {
  assert.equal(pickVoice("Aoede,Charon", "#0"), "Aoede");
  assert.equal(pickVoice("Aoede,Charon", "#1"), "Charon");
  assert.equal(pickVoice("Aoede,Charon", "#2"), "Aoede");
});

/** STORY MOOD: a fake for both ways to ask. `answers` = what each model gives back. */
function fakeMoodVoices(answers: Record<string, Buffer | number>) {
  const calls: { model: string; url: string; body: any }[] = [];
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body));
    const model = body.model ?? decodeURIComponent(url).match(/models\/([^:]+)/)![1]!;
    calls.push({ model, url, body });
    const answer = answers[model] ?? 429;
    if (typeof answer === "number") return new Response("{}", { status: answer });
    const data = answer.toString("base64");
    return Response.json(body.model ? { steps: [{ content: [{ type: "audio", mime_type: "audio/wav", data }] }] } : { candidates: [{ content: { parts: [{ inlineData: { data } }] } }] });
  }) as typeof fetch;
  return calls;
}
const LITE = "gemini-3.8-flash-lite-tts";
const LINE = "नेपालको यो हिमालको चुचुरोमा आजसम्म कसैले पाइला टेकेको छैन।";

test("a story mood uses the 3.8 voice, and its instructions are never in the spoken text", async () => {
  process.env.GEMINI_API_KEY = "test-key";
  const pcm = tone(speakingWeight(LINE, "ne"));
  const calls = fakeMoodVoices({ [LITE]: pcmToWav(pcm) });
  const out = await geminiVoice(undefined, "mystery").speak(LINE, "ne");
  assert.equal(calls.length, 1);
  assert.equal(calls[0]!.body.input[0].text, LINE);
  assert.match(calls[0]!.body.input[0].annotations[0].style, /mystery/);
  assert.ok(out.pcm.equals(pcm), "the WAV header must be taken off, or it clicks");
});

test("a 3.8 voice that is far too long (it read its instructions too) is not used", async () => {
  const good = tone(speakingWeight(LINE, "ne"));
  const calls = fakeMoodVoices({ [LITE]: pcmToWav(tone(speakingWeight(LINE, "ne") * 2.3)), "gemini-3.8-flash-tts": pcmToWav(good) });
  assert.ok((await geminiVoice(undefined, "pride").speak(LINE, "ne")).pcm.equals(good));
  assert.deepEqual(calls.map((c) => c.model), [LITE, "gemini-3.8-flash-tts"]);
});

test("3.8 voices used up or changed: the voice from before speaks, in its old way", async () => {
  const pcm = tone(2000);
  const calls = fakeMoodVoices({ [LITE]: 400, "gemini-3.8-flash-tts": 429, "gemini-3.1-flash-tts-preview": pcm });
  assert.ok((await geminiVoice(undefined, "sad").speak(LINE, "ne")).pcm.equals(pcm));
  assert.match(calls[2]!.body.contents[0].parts[0].text, /^Read this aloud/);
  fakeMoodVoices({});
  await assert.rejects(geminiVoice(undefined, "sad").speak(LINE, "ne"), VoiceQuotaError);
});

test("no mood (STORY_MOOD=off) and news never ask a 3.8 voice", async () => {
  for (const mood of ["default", "news"] as const) {
    const calls = fakeMoodVoices({ "gemini-3.1-flash-tts-preview": tone(1000) });
    await geminiVoice(undefined, mood).speak(LINE, "ne");
    assert.deepEqual(calls.map((c) => c.model), ["gemini-3.1-flash-tts-preview"]);
  }
});

test("a big number takes as long as its words, so the cuts after it are right (test video, 2026-12-25)", () => {
  // The English Everest voice: where it was silent, in seconds. Scene 2 ends with the number, at 12.1.
  const quiet = [[1.45, 1.75], [4.9, 5.15], [7.9, 8.35], [8.95, 9.15], [12.1, 12.7], [16.9, 17.15], [22.75, 23.35], [26.15, 26.45], [27.35, 27.6], [28.5, 29.05]];
  const pieces: Buffer[] = [];
  let at = 0;
  for (const [from, to] of quiet) {
    pieces.push(tone((from! - at) * 1000), silence((to! - from!) * 1000));
    at = to!;
  }
  pieces.push(tone((29.7 - at) * 1000));
  const scenes = [
    "Everest's height changed: 8,848.86 metres.",
    "Nepal and China jointly announced it in December 2020. New figure: 8,848.86 metres.",
    "China's older figure, 8,844.43 metres, measured only bare rock. Snow was left out.",
    "The new figure adds the snow that sits on top of the rock.",
    "Nepal's own surveyors stood on the summit in 2019. A first for Nepal.",
    "Snow or rock height: which is right?",
  ];
  let end = 0;
  const cuts = splitAtPauses(Buffer.concat(pieces), scenes.map((s) => speakingWeight(s, "en"))).map((p) => Math.round((end += pcmDurationMs(p)) / 100) / 10);
  assert.ok(Math.abs(cuts[0]! - 5) < 0.2, `scene 1 ends at ${cuts[0]}`);
  assert.ok(Math.abs(cuts[1]! - 12.4) < 0.4, `scene 2 ends at ${cuts[1]} (it was 9.05)`);
  console.log("cuts", cuts.join(" "));
});

test("numbers as they are said", () => {
  assert.equal(spokenNumber("8,848.86")!.join(" "), "eight thousand eight hundred forty eight point eight six");
  assert.equal(spokenNumber("2020.")!.join(" "), "twenty twenty");
  assert.equal(spokenNumber("२०२०")!.join(" "), "twenty twenty");
  assert.equal(spokenNumber("95%")!.join(" "), "ninety five percent");
  assert.equal(spokenNumber("2000")!.join(" "), "two thousand");
  assert.equal(spokenNumber("snow"), null);
});
