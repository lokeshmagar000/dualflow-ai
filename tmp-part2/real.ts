// TEMPORARY: the real voice code, once, with the real key and the real Edge voice.
import { mkdirSync, writeFileSync } from "node:fs";
import { clearVoice, edgeVoice, fitPace, getVoiceProvider, makeVoiceover, useRealWordTimes } from "../packages/voice/src/index";
const T: any = {
  "tension-ne": ["हिमालको यो बाटोमा एक गल्ती, र सबै सकिन्छ।", "खुम्बु हिमपात हरेक दिन सर्छ।", "ठूला हिउँका चोइटा बिना चेतावनी खस्न सक्छन्।", "त्यसैले शेर्पाहरू रातमै यो बाटो पार गर्छन्।", "तपाईं यो बाटो हिँड्न सक्नुहुन्छ?"],
  "calm-en": ["This lake in Nepal turns bluer as you climb towards it.", "Rara is the largest lake in the country.", "Pine forests stand all around it, and most days you hear only the wind.", "In winter, snow falls right down to the water.", "Would you spend a morning here?"],
};
mkdirSync("tmp-part2/out", { recursive: true });
(async () => {
  for (const [name, lines] of Object.entries<string[]>(T)) {
    const [mood, l] = name.split("-") as any;
    const scenes = lines.map((text, i) => ({ order: i + 1, text }));
    const t = Date.now();
    let vo = await makeVoiceover(getVoiceProvider("#0", mood), l, scenes);
    vo = await clearVoice(vo);
    vo = await useRealWordTimes(vo, l, scenes, edgeVoice());
    vo = await fitPace(vo, { min: 25, max: 30 });
    writeFileSync(`tmp-part2/out/real-${name}.wav`, vo.wav);
    writeFileSync(`tmp-part2/out/real-${name}.json`, JSON.stringify({ scenes: vo.scenes, words: vo.words, srt: vo.srt }));
    console.log(name, vo.durationMs, "ms audio", Date.now() - t, "ms work");
  }
})();
