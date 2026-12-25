// TEMPORARY (deleted before the PR): voice samples for the owner, old model next to the new one.
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
const KEY = process.env.GEMINI_API_KEY, API = "https://generativelanguage.googleapis.com/v1beta/models";
const OUT = "tmp-part2/out"; mkdirSync(OUT, { recursive: true });
const T = JSON.parse(readFileSync("tmp-part2/texts.json", "utf8"));
const NAME = { ne: "Nepali", en: "English" }, log = [];
const say = (x) => { console.log(x); log.push(x); writeFileSync(`${OUT}/log.txt`, log.join("\n")); };
const list = await fetch(`${API}?pageSize=1000`, { headers: { "x-goog-api-key": KEY } }).then((r) => r.json());
for (const m of list.models ?? []) if (/tts/i.test(m.name)) say(`model ${m.name} in=${m.inputTokenLimit} out=${m.outputTokenLimit} ${m.supportedGenerationMethods}`);
const old = (l) => `Read this aloud in natural ${NAME[l]}, like an energetic, curious YouTube Shorts storyteller sharing a surprising secret: lively and a little fast, with clear stress on the key words. Pause clearly (about half a second) at every blank line. Read only the text`;
const MOOD = {
  mystery: "a storyteller sharing a true mystery at night: close to the microphone, hushed and full of wonder. Start quietly, let the tension grow, slow down just before the surprising part, and leave a short silence after it. The last question is soft and personal",
  pride: "a proud Nepali storyteller: warm, bright and heartfelt, with a smile in the voice. Build up from sentence to sentence, give weight to the key words, and let the last line ring with quiet pride",
};
const fresh = (l, m) => `Read this aloud in natural, everyday ${NAME[l]}, like ${MOOD[m]}. Speak like a real person telling a friend, never like an announcer. Keep a natural conversation speed. Pause clearly (about half a second) at every blank line. Read only the text`;
async function ask(model, text, voice) {
  const t = Date.now();
  try {
    const r = await fetch(`${API}/${model}:generateContent`, { method: "POST", headers: { "content-type": "application/json", "x-goog-api-key": KEY }, signal: AbortSignal.timeout(120000),
      body: JSON.stringify({ contents: [{ parts: [{ text }] }], generationConfig: { responseModalities: ["AUDIO"], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } } } } }) });
    const body = await r.text(); const s = ((Date.now() - t) / 1000).toFixed(1);
    if (!r.ok) return { err: `HTTP ${r.status} after ${s}s ${body.slice(0, 1500)}`, status: r.status };
    const j = JSON.parse(body); const p = j.candidates?.[0]?.content?.parts?.find((x) => x.inlineData?.data);
    return p ? { pcm: Buffer.from(p.inlineData.data, "base64"), mime: p.inlineData.mimeType, s, use: JSON.stringify(j.usageMetadata) } : { err: `no audio ${body.slice(0, 500)}` };
  } catch (e) { return { err: `${e.name} ${e.message}` }; }
}
const wait = (s) => new Promise((r) => setTimeout(r, s * 1000));
const NEW = "gemini-3.8-flash-tts", OLD = "gemini-3.1-flash-tts-preview";
let sent = 0;
for (const [file, model, l, story, voice, style] of [
  ["old-mystery-ne", OLD, "ne", "mystery", "Aoede", old("ne")], ["new-mystery-ne", NEW, "ne", "mystery", "Aoede", fresh("ne", "mystery")],
  ["old-mystery-en", OLD, "en", "mystery", "Aoede", old("en")], ["new-mystery-en", NEW, "en", "mystery", "Aoede", fresh("en", "mystery")],
  ["new-pride-ne", NEW, "ne", "pride", "Charon", fresh("ne", "pride")], ["new-pride-en", NEW, "en", "pride", "Charon", fresh("en", "pride")]]) {
  const r = await ask(model, `${style}:\n${T[story][l].join("\n\n")}`, voice); if (model === NEW) sent++;
  if (r.pcm) { writeFileSync(`${OUT}/${file}.pcm`, r.pcm); say(`ok ${file} ${(r.pcm.length / 48000).toFixed(1)}s audio, ${r.s}s wait, ${r.mime} ${r.use}`); } else say(`FAIL ${file} ${r.err}`);
  await wait(22);
}
// Unused requests of TODAY (the limit resets at 08:00 UTC): count how many a day this model allows. Stops at the first "no".
while (sent < 16) { const r = await ask(NEW, "Say: Hello.", "Kore"); sent++; say(`limit test request ${sent}: ${r.pcm ? "ok" : r.err}`); if (!r.pcm) break; await wait(22); }
