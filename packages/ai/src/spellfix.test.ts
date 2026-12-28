import { test } from "node:test";
import assert from "node:assert/strict";
import { applySpelling, fixSpelling, spellScript } from "./spellfix";
import { freshDescription } from "./script";

const withAnswer = async <T>(answer: unknown, run: (urls: string[]) => Promise<T>): Promise<T> => {
  const env = { ...process.env };
  const real = globalThis.fetch;
  const urls: string[] = [];
  process.env.GEMINI_API_KEY = "test";
  process.env.AI_PROVIDER = "gemini";
  globalThis.fetch = (async (url: string) => {
    urls.push(String(url));
    return answer === 503 ? new Response("busy", { status: 503 }) : Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify(answer) }] } }] });
  }) as typeof fetch;
  try {
    return await run(urls);
  } finally {
    globalThis.fetch = real;
    process.env = env;
  }
};

test("only small Nepali changes go in; numbers, rewrites and unknown words do not; the light model is asked", async () => {
  const fixes = [
    { wrong: "बाच्छ", right: "बाँच्छ" },
    { wrong: "सन् ५७ वर्ष", right: "५७ वर्ष" },
    { wrong: "५७ वर्ष", right: "५८ वर्ष" },
    { wrong: "नेपालको पात्रो", right: "हाम्रो पुरानो विक्रम संवत्" },
    { wrong: "नभएको", right: "नभएका" },
    { wrong: "पात्रो", right: "calendar" },
  ];
  await withAnswer({ fixes }, async (urls) => {
    const r = await fixSpelling(["५७ वर्ष भविष्यमा बाच्छ नेपालको पात्रो।", "अंग्रेजीभन्दा सन् ५७ वर्ष अगाडि"]);
    assert.deepEqual(r.fixes, fixes.slice(0, 2));
    assert.equal(urls.length, 1);
    assert.match(urls[0]!, /flash-lite/);
  });
});

test("a busy AI changes nothing and stops nothing", async () => {
  await withAnswer(503, async () => assert.deepEqual(await fixSpelling(["बाच्छ"]), { fixes: [], costs: [] }));
});

test("the same change in the line, its pieces and the title; whole words only; headlines and names stay", () => {
  const fixes = [{ wrong: "बाच्छ", right: "बाँच्छ" }];
  const script = { title: "पात्रो बाच्छ", scenes: [{ order: 1, text: "समय बाच्छ।", parts: [{ text: "बाच्छ।", visualQuery: "old calendar" }] }], newsCards: [{ title: "बाच्छ" }], people: [{ name: "बाच्छ" }] };
  const out = spellScript(script, fixes);
  assert.equal(out.title, "पात्रो बाँच्छ");
  assert.deepEqual(out.scenes, [{ order: 1, text: "समय बाँच्छ।", parts: [{ text: "बाँच्छ।", visualQuery: "old calendar" }] }]);
  assert.equal(out.newsCards[0]!.title, "बाच्छ");
  assert.equal(out.people[0]!.name, "बाच्छ");
  assert.equal(applySpelling("बाच्छन्", fixes), "बाच्छन्");
});

test("a description that repeats the title gets the next line of the story; a good one stays", () => {
  const scenes = ["Nepal's calendar is 57 years ahead.", "King Vikramaditya started Bikram Sambat in 57 BCE.", "Which one do you use?"].map((text, i) => ({ order: i + 1, text, parts: [] }));
  const title = "Nepal's calendar is 57 years ahead";
  const repeated = "Nepal's official calendar is 57 years ahead of the Gregorian calendar.\nWhich one do you use?";
  assert.equal(freshDescription({ title, scenes, description: repeated }), "King Vikramaditya started Bikram Sambat in 57 BCE.\nWhich one do you use?");
  const good = "Bikram Sambat follows the sun and the moon.\nWhich one do you use?";
  assert.equal(freshDescription({ title, scenes, description: good }), good);
});
