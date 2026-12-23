/** The picture check also reads the photo site's own words. fetch is faked: no key, no internet. */
import { afterEach, test } from "node:test";
import assert from "node:assert/strict";
import { checkPictures, setPictureChecker, type Candidate } from "./stock";

const realFetch = globalThis.fetch;
const savedEnv = { ...process.env };
afterEach(() => {
  globalThis.fetch = realFetch;
  process.env = { ...savedEnv };
});

const picture = (id: number, tags: string): Candidate => ({ id, kind: "image", tags, duration: 0, rightShape: true, downloadUrl: "", sourceUrl: "", preview: `https://pictures.example/${id}.jpg` });

/** Runs one check and returns the text the AI was sent. */
async function askedWith(candidates: Candidate[]): Promise<string> {
  process.env.GEMINI_API_KEY = "test-key";
  setPictureChecker(null);
  let sent = "";
  globalThis.fetch = (async (url: string, init?: RequestInit) => {
    if (String(url).includes("pictures.example")) return new Response("x", { headers: { "content-type": "image/jpeg" } });
    const body = JSON.parse(String(init?.body)) as { contents: { parts: { text?: string }[] }[] };
    sent = body.contents[0]!.parts.map((p) => p.text ?? "").join("\n");
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: '{"pass":[1]}' }] } }] }));
  }) as typeof fetch;
  await checkPictures(candidates, "Swayambhunath Stupa itself", "Swayambhunath Stupa");
  return sent;
}

test("the check sees the photo site's words, at most 200 letters, and none when there are none", async () => {
  delete process.env.ON_SUBJECT;
  const sent = await askedWith([picture(1, `Boudhanath stupa ${"x".repeat(400)}`), picture(2, "")]);
  assert.match(sent, /Picture 1 \(the photo site's words: "Boudhanath stupa x+"\):/);
  assert.ok(!sent.includes("x".repeat(200)));
  assert.match(sent, /Picture 2:/);
  assert.match(sent, /ANOTHER temple, mountain, town or animal/);
});

test("ON_SUBJECT=off: the check is as before", async () => {
  process.env.ON_SUBJECT = "off";
  const sent = await askedWith([picture(1, "Boudhanath stupa")]);
  assert.doesNotMatch(sent, /photo site|tiger in snow/);
});
