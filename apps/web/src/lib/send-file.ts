/**
 * Sends one of your own photos or clips from the browser to the video storage (R2).
 *
 *   1. prepareFile    iPhone photos (.heic) become .jpg, because browsers and the video maker cannot read them.
 *   2. sendDirect     straight to R2: the fastest way. R2 only allows it when the bucket's CORS rule
 *                     names this dashboard's address.
 *   3. sendInPieces   when R2 does not allow it: in 4 MB pieces through the dashboard, which joins them.
 */

const TYPE_BY_ENDING: Record<string, string> = {
  jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp",
  heic: "image/heic", heif: "image/heif", mp4: "video/mp4", mov: "video/quicktime",
};

/** The file with a type we know. Some phones and computers leave the type empty, so the name decides then. */
export async function prepareFile(file: File): Promise<File> {
  const ending = file.name.split(".").pop()?.toLowerCase() ?? "";
  const type = file.type || TYPE_BY_ENDING[ending] || "";
  if (type === "image/heic" || type === "image/heif") {
    try {
      // Loaded only when needed: the converter is big (about 3 MB).
      const { heicTo } = await import("heic-to");
      const jpg = await heicTo({ blob: file, type: "image/jpeg", quality: 0.92 });
      return new File([jpg], file.name.replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg" });
    } catch {
      throw new Error("This .heic photo could not be opened. Save it as .jpg and add it again.");
    }
  }
  return type === file.type ? file : new File([file], file.name, { type });
}

/**
 * Sends the whole file to R2. True = it arrived. False = the browser was not allowed to (CORS) or the
 * connection broke: the browser does not say which, and sendInPieces helps in both cases.
 */
export function sendDirect(url: string, file: File, onProgress: (part: number) => void): Promise<boolean> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    xhr.setRequestHeader("content-type", file.type);
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) onProgress(e.loaded / e.total); };
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve(true) : reject(new Error(`The storage said ${xhr.status}.`)));
    xhr.onerror = () => resolve(false);
    xhr.send(file);
  });
}

/** Sends the file in pieces, 3 at a time, each one tried up to 3 times. Returns how many pieces there are. */
export async function sendInPieces(to: { target: string; id: string; key: string }, file: File, pieceBytes: number, onProgress: (part: number) => void): Promise<number> {
  const count = Math.max(1, Math.ceil(file.size / pieceBytes));
  let next = 0;
  let sent = 0;
  let failed = false; // one piece failed for good: the others stop too
  const sendOne = async (n: number) => {
    const query = new URLSearchParams({ ...to, n: String(n) });
    for (let attempt = 1; ; attempt++) {
      let problem: string;
      let again = true;
      try {
        const res = await fetch(`/my-picture?${query}`, {
          method: "PUT",
          headers: { "content-type": "application/octet-stream" },
          body: file.slice(n * pieceBytes, (n + 1) * pieceBytes),
          redirect: "error", // signed out: the login page is not an answer
        });
        if (res.ok) return;
        problem = ((await res.json().catch(() => null)) as { error?: string } | null)?.error ?? `The dashboard said ${res.status}.`;
        again = res.status >= 500 || res.status === 429;
      } catch {
        problem = "The connection broke, or you were signed out. Reload the page and try again.";
      }
      if (!again || attempt >= 3) throw new Error(problem);
      await new Promise((r) => setTimeout(r, attempt * 1000));
    }
  };
  const worker = async () => {
    while (next < count && !failed) {
      try {
        await sendOne(next++);
      } catch (e) {
        failed = true;
        throw e;
      }
      onProgress(++sent / count);
    }
  };
  await Promise.all(Array.from({ length: Math.min(3, count) }, worker));
  return count;
}
