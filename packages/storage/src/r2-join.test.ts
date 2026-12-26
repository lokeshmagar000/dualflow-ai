/** Joining a file that came in pieces, against a tiny fake R2 that keeps R2's own rules. */
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { fileExists, joinFiles, readFile, saveFile } from "./index";

const MB = 1024 * 1024;
const files = new Map<string, Buffer>();
const uploads = new Map<string, Map<number, Buffer>>();
let failPart = 0; // this part number is refused

const server = createServer((req, res) => {
  const url = new URL(req.url ?? "/", "http://x");
  const key = decodeURIComponent(url.pathname.replace(/^\/my-bucket\/?/, ""));
  const id = url.searchParams.get("uploadId");
  const chunks: Buffer[] = [];
  req.on("data", (c: Buffer) => chunks.push(c));
  req.on("end", () => {
    const body = Buffer.concat(chunks);
    if (req.method === "POST" && url.searchParams.has("uploads")) {
      uploads.set("up/1+a=", new Map());
      return res.end("<InitiateMultipartUploadResult><UploadId>up/1+a=</UploadId></InitiateMultipartUploadResult>");
    }
    if (id) {
      const parts = uploads.get(id);
      if (!parts) return res.writeHead(404).end();
      if (req.method === "DELETE") return uploads.delete(id), res.writeHead(204).end();
      if (req.method === "PUT") {
        const n = Number(url.searchParams.get("partNumber"));
        if (n === failPart) return res.writeHead(400).end("no");
        parts.set(n, body);
        return res.setHeader("etag", `"e${n}"`).end();
      }
      const wanted = [...body.toString().matchAll(/<PartNumber>(\d+)<\/PartNumber><ETag>"e(\d+)"<\/ETag>/g)].map((m) => Number(m[1]));
      const list = wanted.map((n) => parts.get(n)!);
      // R2's rule: every part but the last has the same size, and at least 5 MB.
      const bad = list.slice(0, -1).some((p) => p.length < 5 * MB || p.length !== list[0]!.length);
      if (bad) return res.end("<Error><Message>All non-trailing parts must have the same length.</Message></Error>");
      files.set(key, Buffer.concat(list));
      return res.end("<CompleteMultipartUploadResult/>");
    }
    if (req.method === "PUT") return files.set(key, body), res.end();
    if (req.method === "DELETE") return files.delete(key), res.end();
    if (!files.has(key)) return res.writeHead(404).end();
    res.end(req.method === "GET" ? files.get(key) : undefined);
  });
});

before(async () => {
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  Object.assign(process.env, {
    STORAGE: "r2", R2_BUCKET: "my-bucket", R2_ACCESS_KEY_ID: "id", R2_SECRET_ACCESS_KEY: "secret",
    R2_ENDPOINT: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
  });
});
after(() => server.close());

/** 4 MB pieces, each filled with its own number, and a short last one. */
async function pieces(count: number) {
  const keys = Array.from({ length: count }, (_, n) => `mypictures/a/x.mp4.piece-00${n}`);
  const data = keys.map((_, n) => Buffer.alloc(n === count - 1 ? 123 : 4 * MB, n + 1));
  await Promise.all(keys.map((k, n) => saveFile(k, data[n]!)));
  return { keys, whole: Buffer.concat(data) };
}

test("R2 join: pieces become one file in the right order, and are deleted", async () => {
  for (const count of [1, 2, 3, 6]) {
    const { keys, whole } = await pieces(count);
    await joinFiles(keys, "mypictures/a/x.mp4");
    assert.ok((await readFile("mypictures/a/x.mp4")).equals(whole), `${count} pieces`);
    for (const k of keys) assert.equal(await fileExists(k), false);
  }
});

test("R2 join: a refused part gives an error, no half file, and keeps the pieces for a second try", async () => {
  files.clear();
  uploads.clear();
  const { keys } = await pieces(4);
  failPart = 2;
  await assert.rejects(joinFiles(keys, "mypictures/a/y.mp4"), /part 2/);
  failPart = 0;
  assert.equal(await fileExists("mypictures/a/y.mp4"), false);
  assert.equal(uploads.size, 0);
  assert.equal(await fileExists(keys[0]!), true);
});
