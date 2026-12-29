/** "नेपाली" in crimson, "English" in blue: the same colors on every page. (Own file, so client components can use it too.) */
export function LangBadge({ lang, long = false }: { lang: "ne" | "en"; long?: boolean }) {
  return lang === "ne" ? (
    <span className="badge bg-ne-tint text-ne" lang="ne">{long ? "नेपाली · Nepali" : "नेपाली"}</span>
  ) : (
    <span className="badge bg-en-tint text-en">English</span>
  );
}
