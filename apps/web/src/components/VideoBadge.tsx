/** Tells a script for a short from a script for a full video of about 5 minutes. (Older API: no `video` = a short.) */
export function VideoBadge({ video }: { video?: "short" | "full" }) {
  const full = video === "full";
  return <span className={`badge mr-2 align-middle ${full ? "bg-ink text-on-ink" : "bg-subtle2 text-fg2"}`}>{full ? "Full video" : "Short"}</span>;
}
