/** One script to read: Nepali and English side by side, then the posted text, the facts and the pictures. */
import type { ScriptText } from "@/lib/api";
import { LangBadge } from "./LangBadge";

export function ScriptBody({ script, open = false }: { script: ScriptText; open?: boolean }) {
  return (
    <details open={open} className="mt-2">
      <summary className="cursor-pointer select-none text-fg3 hover:text-fg1">Read the script</summary>
      {script.video === "full" && script.chapters && (
        <div className="mt-3 text-[14px]">
          <p className="font-semibold">Full video: {script.scenes.length} lines, {script.chapters.length} chapters</p>
          <ol className="mt-1 list-decimal space-y-0.5 pl-5 text-fg2">{script.chapters.map((c) => <li key={c.scene} className="break-words">{c.ne} (from line {c.scene})</li>)}</ol>
          {Boolean(script.graphics?.length) && <p className="mt-1 text-fg3">Drawn on screen: {script.graphics!.map((g) => `${g.ne.title} (line ${g.scene})`).join(", ")}</p>}
        </div>
      )}
      <div className="mt-3 grid gap-5 md:grid-cols-2">
        {(["ne", "en"] as const).map((lang) => (
          <div key={lang} lang={lang} className="min-w-0">
            <LangBadge lang={lang} />
            <ol className="mt-2 list-decimal space-y-1.5 pl-5 leading-7">{script.scenes.map((x, i) => <li key={i} className="break-words">{x[lang]}</li>)}</ol>
            <p className="mt-3 break-words font-semibold">{script[lang].title}</p>
            <p className="mt-1 whitespace-pre-line break-words text-fg2">{script[lang].description}</p>
            <p className="mt-1 text-[13px] text-fg3">Thumbnail: {script[lang].thumbnail}</p>
          </div>
        ))}
      </div>
      <div className="mt-4 grid gap-5 border-t border-stroke pt-3 text-[14px] md:grid-cols-2">
        <div className="min-w-0">
          <p className="font-semibold">Facts and sources</p>
          <ol className="mt-1.5 list-decimal space-y-2 pl-5">
            {script.facts.map((f, i) => (
              <li key={i} className="break-words">
                {f.claim}
                {f.note && <span className="block text-fg3">{f.note}</span>}
                <span className="block">
                  {f.sources.map((url, n) => (
                    <a key={url} href={url} target="_blank" rel="noopener noreferrer" className="link mr-3">{siteOf(url) || `Source ${n + 1}`}</a>
                  ))}
                </span>
              </li>
            ))}
          </ol>
        </div>
        <div className="min-w-0">
          <p className="font-semibold">Pictures, line by line</p>
          <ol className="mt-1.5 list-decimal space-y-1.5 pl-5 text-fg2">{script.scenes.map((x, i) => <li key={i} className="break-words">{x.picture.show}</li>)}</ol>
          {script.direction && (
            <>
              <p className="mt-4 font-semibold">Video idea</p>
              <ul className="mt-1.5 list-disc space-y-1.5 pl-5 text-fg2">
                {script.direction.idea && <li className="break-words">{script.direction.idea}</li>}
                {script.direction.testing && <li className="break-words">This video tries: {script.direction.testing}</li>}
                {script.direction.pace && <li>Pace: {script.direction.pace}</li>}
                {script.direction.thumbnail && <li className="break-words">Thumbnail picture: {script.direction.thumbnail.show}</li>}
              </ul>
            </>
          )}
        </div>
      </div>
    </details>
  );
}

function siteOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}
