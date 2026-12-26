/**
 * PUT /my-picture?target=stories|topics&id=...&key=...&n=0
 * One piece (4 MB at most) of your own photo or clip, passed on to the API, which keeps it in R2.
 * Only used when the browser may not send the file straight to R2 (see lib/send-file.ts).
 * middleware.ts checks the login first, so only you can send files.
 */
import { api, ApiProblem, problemText } from "@/lib/api";

export async function PUT(req: Request) {
  const q = new URL(req.url).searchParams;
  const target = q.get("target") ?? "";
  const id = q.get("id") ?? "";
  if (!/^(stories|topics)$/.test(target) || !/^[a-z0-9]{10,40}$/i.test(id)) return Response.json({ error: "Bad request" }, { status: 400 });
  const query = new URLSearchParams({ key: q.get("key") ?? "", n: q.get("n") ?? "" });
  try {
    await api(`/${target}/${id}/my-pictures/piece?${query}`, {
      method: "PUT",
      headers: { "content-type": "application/octet-stream" },
      body: await req.arrayBuffer(),
    });
    return Response.json({ ok: true });
  } catch (e) {
    return Response.json({ error: problemText(e) }, { status: (e instanceof ApiProblem && e.status) || 502 });
  }
}
