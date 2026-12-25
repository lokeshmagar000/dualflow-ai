// TEMPORARY (deleted before the PR): voice samples for the owner. The 3.8 voices take the style as metadata, not in the text.
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
const KEY = process.env.GEMINI_API_KEY, OUT = "tmp-part2/out"; mkdirSync(OUT, { recursive: true });
const T = JSON.parse(readFileSync("tmp-part2/texts.json", "utf8")), JOBS = JSON.parse(readFileSync("tmp-part2/jobs.json", "utf8")), log = [];
const say = (x) => { console.log(x); log.push(x); writeFileSync(`${OUT}/log.txt`, log.join("\n")); };
const STYLE = {
  mystery: "A storyteller sharing a true mystery with one friend, close to the microphone. Curious and full of wonder, with tension that grows towards the surprising part. Sounds like a real person, not an announcer. Brisk, natural conversation pace with only short pauses.",
  pride: "A proud Nepali storyteller. Warm, bright and heartfelt, with a smile in the voice, building up to a last line that rings with pride. Sounds like a real person, not an announcer. Brisk, natural conversation pace with only short pauses.",
};
const audioIn = (x) => { if (!x || typeof x !== "object") return null; if (typeof x.data === "string" && x.data.length > 5000) return x; for (const v of Object.values(x)) { const a = audioIn(v); if (a) return a; } return null; };
const shape = (x) => JSON.stringify(x, (k, v) => (typeof v === "string" && v.length > 200 ? `<${v.length} chars>` : v));
for (const [file, model, l, story, voice] of JOBS) {
  const t = Date.now();
  try {
    const r = await fetch("https://generativelanguage.googleapis.com/v1beta/interactions", { method: "POST", signal: AbortSignal.timeout(120000), headers: { "content-type": "application/json", "x-goog-api-key": KEY },
      body: JSON.stringify({ model, store: false, input: [{ type: "text", text: T[story][l].join("\n\n"), annotations: [{ type: "speech_metadata", style: STYLE[story] }] }], response_format: { type: "audio" }, generation_config: { speech_config: [{ voice }] } }) });
    const body = await r.text(), s = ((Date.now() - t) / 1000).toFixed(1);
    if (!r.ok) { say(`FAIL ${file} HTTP ${r.status} after ${s}s ${body.slice(0, 900)}`); }
    else { const j = JSON.parse(body), a = audioIn(j); if (a) writeFileSync(`${OUT}/${file}.wav`, Buffer.from(a.data, "base64")); say(`${a ? "ok" : "NO AUDIO"} ${file} ${s}s ${shape(j)}`); }
  } catch (e) { say(`FAIL ${file} ${e.name} ${e.message}`); }
  await new Promise((r) => setTimeout(r, 22000));
}
