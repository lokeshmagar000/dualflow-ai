"use client";
/**
 * The app frame:
 * - Big screens: the menu on the left.
 * - Phones and tablets: a slim top bar plus a bottom tab bar (Home, Scripts, Videos, Ready, More).
 *   "More" opens the full menu as a drawer.
 * Pages are grouped by how often you need them: every day, and control.
 */
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  IconClock, IconDismiss, IconDownload, IconHome, IconMenu, IconMoney,
  IconPeople, IconSettings, IconSignOut, IconScript, IconSparkle, IconUpload, IconVideo,
} from "./icons";
import { ThemeSwitch } from "./ThemeSwitch";

type Item = { href: string; label: string; icon: (p: { className?: string }) => React.ReactElement; uploadPage?: boolean };
const GROUPS: { title?: string; items: Item[] }[] = [
  { items: [{ href: "/", label: "Home", icon: IconHome }] },
  {
    title: "Every day",
    items: [
      // In the order the work goes: script, video, upload.
      { href: "/scripts", label: "Scripts", icon: IconScript },
      { href: "/content", label: "All videos", icon: IconVideo },
      { href: "/ready", label: "Ready to upload", icon: IconDownload },
      // Only in the menu while Auto upload is on.
      { href: "/calendar", label: "Upload queue", icon: IconClock, uploadPage: true },
      { href: "/bulk-upload", label: "Bulk upload", icon: IconUpload, uploadPage: true },
    ],
  },
  {
    title: "Control",
    items: [
      { href: "/ideas", label: "Ideas & auto mode", icon: IconSparkle },
      { href: "/channels", label: "Channels", icon: IconPeople },
      { href: "/costs", label: "Costs & limits", icon: IconMoney },
      { href: "/settings", label: "Settings", icon: IconSettings },
    ],
  },
];

/** From the server (layout.tsx). null = the API gave no answer. */
export type MenuInfo = { uploadOn: boolean | null; waiting: number | null; scripts: number | null };

/** Where this browser remembers the last known Auto upload state ("on" / "off"). */
const SAVED = "df-auto-upload";

/**
 * Is Auto upload on, and how many topics wait?
 * The answer can take some seconds. Until then the menu uses what this browser saw last time, so
 * "Upload queue" and "Bulk upload" do not come and go. (Before, a slow answer counted as "on".)
 */
function useMenuInfo(info: Promise<MenuInfo>) {
  const [showUploadPages, setShow] = useState(false);
  const [counts, setCounts] = useState<Record<string, number | null>>({}); // menu numbers, by page
  useEffect(() => {
    let saved: string | null = null;
    try { saved = localStorage.getItem(SAVED); } catch { /* private window */ }
    if (saved) setShow(saved === "on");
    let gone = false;
    const use = ({ uploadOn, waiting, scripts }: MenuInfo) => {
      if (gone) return;
      setCounts((old) => ({ "/ready": waiting ?? old["/ready"] ?? null, "/scripts": scripts ?? old["/scripts"] ?? null }));
      if (uploadOn !== null) {
        setShow(uploadOn);
        try { localStorage.setItem(SAVED, uploadOn ? "on" : "off"); } catch { /* private window */ }
      } else if (!saved) {
        setShow(true); // never seen an answer: show every page rather than hide one because of an error
      }
    };
    info.then(use, () => use({ uploadOn: null, waiting: null, scripts: null }));
    return () => { gone = true; };
  }, [info]);
  return { showUploadPages, counts };
}

function isActive(href: string, path: string) {
  return href === "/" ? path === "/" : path === href || path.startsWith(`${href}/`);
}

export function Sidebar({ logout, info }: { logout: () => Promise<void>; info: Promise<MenuInfo> }) {
  const path = usePathname();
  const { showUploadPages, counts } = useMenuInfo(info);
  // A hidden page stays in the menu while you are on it, so you always see where you are.
  const groups = GROUPS.map((g) => ({ ...g, items: g.items.filter((i) => showUploadPages || !i.uploadPage || isActive(i.href, path)) }));
  const [open, setOpen] = useState(false); // phone menu open?
  // Instant feedback: the menu item you click shows a small spinner until its page has arrived.
  const [opening, setOpening] = useState<string | null>(null);
  useEffect(() => {
    setOpening(null); // the new page is here: hide the spinner
    setOpen(false); // and close the phone menu
  }, [path]);
  // The Esc key closes the phone menu.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const nav = (
    <div className="flex h-full flex-col">
      <Link href="/" className="flex items-center gap-3 px-5 pb-4 pt-5">
        <Logo size={38} />
        <span className="leading-tight">
          <span className="block text-base font-semibold text-fg1">Namaste Facts</span>
          <span className="block text-xs text-fg3">नेपाली + English</span>
        </span>
      </Link>
      <nav aria-label="Main menu" className="flex-1 overflow-y-auto px-3 pb-2">
        {groups.map((g, i) => (
          <div key={i} className={g.title ? "mt-5" : ""}>
            {g.title && <p className="px-3 pb-1.5 text-[13px] text-fg3">{g.title}</p>}
            <ul className="space-y-0.5">
              {g.items.map((item) => (
                <NavLink key={item.href} item={item} count={counts[item.href] ?? null} active={isActive(item.href, path)}
                  loading={opening === item.href} onPick={() => !isActive(item.href, path) && setOpening(item.href)} />
              ))}
            </ul>
          </div>
        ))}
      </nav>
      <div className="space-y-2 px-3 pb-4 pt-3">
        <ThemeSwitch />
        <form action={logout}>
          <button className="flex h-10 w-full items-center gap-3 rounded-[10px] px-3 text-left font-medium text-fg2 hover:bg-hover">
            <IconSignOut className="text-fg3" /> Sign out
          </button>
        </form>
      </div>
    </div>
  );

  // Bottom tab bar on phones: the pages you use most. "More" opens the full menu.
  const tabs: { href: string; label: string; icon: Item["icon"] }[] = [
    { href: "/", label: "Home", icon: IconHome },
    { href: "/scripts", label: "Scripts", icon: IconScript },
    { href: "/content", label: "Videos", icon: IconVideo },
    { href: "/ready", label: "Ready", icon: IconDownload },
  ];

  return (
    <>
      {/* Big screens: the menu is always there. */}
      <aside className="sticky top-0 hidden h-screen w-[250px] shrink-0 border-r border-stroke bg-sidebar lg:block">{nav}</aside>

      {/* Phones and tablets: a slim top bar with the logo. */}
      <header className="sticky top-0 z-30 flex h-14 items-center gap-2.5 border-b border-stroke bg-sidebar px-4 lg:hidden">
        <Link href="/" aria-label="Home" className="flex items-center"><Logo size={28} /></Link>
        <span className="truncate text-[15px] font-semibold">Namaste Facts</span>
        {opening && <Spinner className="ml-auto" />}
      </header>

      <nav aria-label="Quick menu" className="fixed inset-x-0 bottom-0 z-30 border-t border-stroke bg-sidebar px-2 pb-[max(8px,env(safe-area-inset-bottom))] pt-1.5 lg:hidden">
        <ul className="mx-auto flex max-w-md items-center">
          {tabs.map((t) => <TabLink key={t.href} {...t} active={isActive(t.href, path)} onPick={() => !isActive(t.href, path) && setOpening(t.href)} />)}
          <li className="flex flex-1 justify-center">
            <button onClick={() => setOpen(true)} aria-label="Open the full menu" aria-expanded={open}
              className={`flex h-[52px] w-full flex-col items-center justify-center gap-1 rounded-xl text-xs font-semibold ${open ? "text-fg1" : "text-fg3"}`}>
              <IconMenu className="h-[22px] w-[22px]" /> More
            </button>
          </li>
        </ul>
      </nav>

      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          {/* The dark area behind the menu: tap it to close. */}
          <button aria-label="Close menu" className="absolute inset-0 h-full w-full bg-black/50" onClick={() => setOpen(false)} />
          <aside className="df-drawer absolute inset-y-0 left-0 w-[min(18rem,85vw)] border-r border-stroke bg-sidebar shadow-flyout">
            <button onClick={() => setOpen(false)} aria-label="Close menu"
              className="absolute right-2 top-4 z-10 flex h-10 w-10 items-center justify-center rounded-[10px] text-fg2 hover:bg-hover">
              <IconDismiss />
            </button>
            {nav}
          </aside>
        </div>
      )}
    </>
  );
}

function TabLink({ href, label, icon: Icon, active, onPick }: { href: string; label: string; icon: Item["icon"]; active: boolean; onPick: () => void }) {
  return (
    <li className="flex flex-1 justify-center">
      <Link href={href} onClick={onPick} aria-current={active ? "page" : undefined}
        className={`flex h-[52px] w-full flex-col items-center justify-center gap-1 rounded-xl text-xs font-semibold ${active ? "text-fg1" : "text-fg3"}`}>
        <Icon className="h-[22px] w-[22px]" />
        {label}
      </Link>
    </li>
  );
}

function NavLink({ item, count = null, active, loading, onPick }: { item: Item; count?: number | null; active: boolean; loading: boolean; onPick: () => void }) {
  const Icon = item.icon;
  return (
    <li>
      <Link href={item.href} onClick={onPick} aria-current={active ? "page" : undefined}
        className={`relative flex h-10 items-center gap-3 rounded-[10px] px-3 ${active ? "border border-stroke bg-[var(--nav-active)] font-semibold text-fg1" : "border border-transparent font-medium text-fg2 hover:bg-hover"}`}>
        <Icon className={active ? "text-fg1" : "text-fg3"} />
        <span className="flex-1 truncate">{item.label}</span>
        {loading ? <Spinner /> : count ? (
          <span aria-label={`${count} waiting`} className="min-w-[22px] rounded-full bg-ink px-1.5 text-center text-xs font-semibold leading-[22px] tabular-nums text-on-ink">{count}</span>
        ) : null}
      </Link>
    </li>
  );
}

function Spinner({ className = "" }: { className?: string }) {
  return (
    <span aria-label="Loading" role="status"
      className={`inline-block h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-stroke-strong border-t-ink ${className}`} />
  );
}

/** The Namaste Facts palm-bulb logo; a lighter version is used in dark mode. */
export function Logo({ size = 32 }: { size?: number }) {
  return (
    <>
      <img src="/logo-light.svg" alt="" width={size} height={size} className="dark:hidden" />
      <img src="/logo-dark.svg" alt="" width={size} height={size} className="hidden dark:block" />
    </>
  );
}
