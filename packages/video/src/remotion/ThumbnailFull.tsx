/**
 * FULL PHOTO thumbnail (owner, 2026-12-22: "the picture is only in the middle, the top and bottom are blur").
 *
 * What the most-viewed YouTube videos do (Shorts with 12M-256M views, fact videos with 0.7M-7.6M):
 *   - ONE sharp photo fills the whole frame: no blurred copy, no bands, no light rays, no coloured frame
 *   - one big, clear subject, in natural colours
 *   - 0-4 words, and a number is the biggest thing after the subject
 * So here: photo edge to edge, a soft black shade only behind the words, one short headline.
 *
 * The photo is cropped around the subject (media.subjectX, 0-100 from the left; subjectZone from the top),
 * so a wide photo in a tall frame does not lose the head. The words go to the side without the subject:
 * bottom normally, top when the subject is at the bottom.
 */
import { useEffect, useMemo, useState } from "react";
import { AbsoluteFill, Img, OffthreadVideo, continueRender, delayRender, useVideoConfig } from "remotion";
import type { Media, ThumbnailProps } from "../types";
import { aimX, aroundNumber } from "../thumbstyle";
import { Brand } from "./common";
import { BigText, CLEAN_NE, HEADLINE, THUMB, measurer, useFontsReady } from "./Thumbnail";

/** Wrap words into lines and find the biggest size where every line fits. */
function fitLines(words: string[], maxWidth: number, maxSize: number, maxLines: number, widthAt100: (t: string) => number) {
  for (let size = maxSize; size > 40; size *= 0.96) {
    const lines: string[] = [];
    for (const w of words) {
      const joined = lines.length ? `${lines.at(-1)} ${w}` : w;
      if (lines.length && (widthAt100(joined) * size) / 100 <= maxWidth) lines[lines.length - 1] = joined;
      else lines.push(w);
    }
    if (lines.length <= maxLines && lines.every((l) => (widthAt100(l) * size) / 100 <= maxWidth)) return { size: Math.floor(size), lines };
  }
  return { size: 40, lines: [words.join(" ")] };
}

/** Width / height of a photo (null until it is loaded, or for a video frame). The picture is taken after that. */
function usePhotoAspect(media: Media): number | null {
  const [handle] = useState(() => delayRender("Reading the photo size"));
  const [aspect, setAspect] = useState<number | null>(null);
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (media.kind !== "image") return setDone(true);
    const img = new Image();
    img.onload = () => {
      setAspect(img.naturalWidth / img.naturalHeight);
      setDone(true);
    };
    img.onerror = () => setDone(true); // <Img> below reports the real problem
    img.src = media.src;
  }, [media.kind, media.src]);
  useEffect(() => {
    if (done) continueRender(handle);
  }, [done, handle]);
  return aspect;
}

export function ThumbnailFull(props: ThumbnailProps & { media: Media }) {
  const ready = useFontsReady();
  const { width, height } = useVideoConfig();
  const wide = width > height;
  const ne = props.language === "ne";
  const u = width / (wide ? 1280 : 1080);
  const { media } = props;
  const aspect = usePhotoAspect(media);
  const x = aspect ? aimX(media.subjectX, aspect, width / height) : 50;

  // The number (if any) is the hero; the other words are one quiet line. No number: the last word is yellow.
  // PHOTO DEPTH: the number stands behind the subject, so only the other words stay at the bottom.
  const behind = wide ? null : (props.behind ?? null);
  const split = aroundNumber(props.headline);
  const number = behind ? null : split.number;
  // Words before the number stay above it, so the headline still reads as one sentence.
  const before = behind ? [] : split.before;
  const words = behind ? props.headline.trim().split(/\s+/).join(" ").replace(behind.number, " ").trim().split(/\s+/) : split.after;
  const font = ne ? CLEAN_NE.font : HEADLINE.en;
  const weight = ne ? CLEAN_NE.weight : 400;
  const lineHeight = ne ? 1.3 : 1.08;
  const boxWidth = (wide ? 560 : 940) * u;
  const text = useMemo(
    () => {
      const fit = (list: string[], maxSize: number, maxLines: number) =>
        list.length ? fitLines(list, boxWidth, maxSize, maxLines, measurer(font, weight, !ne)) : { size: Math.floor(maxSize), lines: [] };
      const max = (wide ? 92 : number ? 124 : 144) * u;
      const perPart = before.length && words.length ? 1 : 2; // words above AND under the number: one line each
      const above = fit(before, max, perPart);
      const under = fit(words, max, perPart);
      return { size: Math.min(above.size, under.size), above: above.lines, lines: under.lines };
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ready, props.headline, width, height],
  );
  const numberSize = useMemo(() => {
    if (!number) return 0;
    const max = (wide ? 170 : 240) * u;
    return Math.min(max, (boxWidth / measurer(font, weight, !ne)(number)) * 100);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, number, width, height]);

  const numberAt = useMemo(() => (behind ? measurer(font, weight, !ne)(behind.number) : 0), [ready, behind, font, weight, ne]);
  const behindSize = behind && numberAt ? Math.min(behind.size, (900 / numberAt) * 100) : 0;
  const onTop = media.subjectZone === "bottom" && !wide;
  // Wide: words left, or right when the subject is on the left.
  const onRight = wide && (media.subjectX ?? 50) < 38;
  const y = media.subjectZone === "top" ? 18 : media.subjectZone === "bottom" ? 82 : 50;
  const photo: React.CSSProperties = {
    width: "100%",
    height: "100%",
    objectFit: "cover",
    objectPosition: `${x}% ${y}%`,
    filter: "saturate(1.12) contrast(1.06)",
  };
  // Profile grids cut 240 of 1920 px at the top and bottom of a tall cover: words and logo stay inside.
  const edge = wide ? 44 * u : 250 * u;
  const shade = "rgba(0,0,0,0.78) 0%, rgba(0,0,0,0.55) 22%, rgba(0,0,0,0) 48%";
  const lastLine = text.lines.length - 1;

  return (
    <AbsoluteFill style={{ backgroundColor: "#000", overflow: "hidden" }}>
      {media.kind === "video" ? (
        <OffthreadVideo src={media.src} muted style={photo} startFrom={Math.round((media.atSec ?? 0) * 30)} />
      ) : (
        <Img src={media.src} style={photo} />
      )}
      {behind ? null : <AbsoluteFill style={{ opacity: props.textBlur ? 0.55 : 1, background: `linear-gradient(${onTop ? "to bottom" : "to top"}, ${shade})` }} />}
      {behind && behindSize ? (
        <>
          <div style={{ position: "absolute", left: 0, right: 0, top: (behind.top + behind.height / 2) * u, height: 0, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: font, fontWeight: weight, fontSize: behindSize * u, lineHeight: 1, whiteSpace: "nowrap", opacity: ready ? 1 : 0 }}>
            <BigText text={behind.number} size={behindSize * u} color={THUMB.yellow} outline={0.03} />
          </div>
          <Img src={behind.src} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", filter: photo.filter }} />
          {/* The same shade again, only on the subject's side: the cutout covers the first one. */}
          <AbsoluteFill style={{ opacity: props.textBlur ? 0.55 : 1, background: `linear-gradient(to top, ${shade})` }} />
        </>
      ) : null}
      <Brand name={props.brand} tag={props.brandTag} scale={u * (wide ? 0.62 : 0.8)} opacity={0.95} top={wide ? undefined : 256 * u} />
      <div
        style={{
          position: "absolute",
          ...(onRight ? { right: 48 * u } : { left: (wide ? 48 : 70) * u }),
          ...(wide ? { width: "max-content", maxWidth: boxWidth } : { width: boxWidth }),
          ...(onTop ? { top: edge + 90 * u } : { bottom: edge }),
          display: "flex",
          flexDirection: "column",
          alignItems: onRight ? "flex-end" : wide ? "flex-start" : "center",
          fontFamily: font,
          fontWeight: weight,
          whiteSpace: "nowrap",
          textTransform: ne ? undefined : "uppercase",
          opacity: ready ? 1 : 0,
        }}
      >
        {props.textBlur && (
          // Light blur only around the words, fading out softly on every side.
          <div
            style={{
              position: "absolute",
              inset: `${-110 * u}px ${-70 * u}px`,
              backdropFilter: `blur(${14 * u}px)`,
              WebkitMaskImage: "radial-gradient(closest-side, #000 55%, transparent 100%)",
              maskImage: "radial-gradient(closest-side, #000 55%, transparent 100%)",
            }}
          />
        )}
        {text.above.map((line, i) => (
          <div key={`above-${i}`} style={{ position: "relative", fontSize: text.size, lineHeight }}>
            <BigText text={line} size={text.size} color={THUMB.white} outline={0.045} />
          </div>
        ))}
        {number && (
          <div style={{ position: "relative", fontSize: numberSize, lineHeight: ne ? 1.0 : 1.0, marginBottom: ne ? -numberSize * 0.06 : 0 }}>
            <BigText text={number} size={numberSize} color={THUMB.yellow} outline={0.035} />
          </div>
        )}
        {text.lines.map((line, i) => {
          const parts = line.split(" ");
          const key = !number && i === lastLine ? parts.pop() : undefined;
          return (
            <div key={i} style={{ position: "relative", fontSize: text.size, lineHeight }}>
              {parts.length > 0 && <BigText text={parts.join(" ") + (key ? " " : "")} size={text.size} color={THUMB.white} outline={0.045} />}
              {key && <BigText text={key} size={text.size} color={THUMB.yellow} outline={0.045} />}
            </div>
          );
        })}
      </div>
    </AbsoluteFill>
  );
}
