"use client";
/**
 * The app frame ("Night Studio" design):
 * - Big screens: the menu on the left.
 * - Phones and tablets: a slim top bar plus a bottom tab bar (Home, Ready, ⚡ Make, Videos, More).
 *   "More" opens the full menu as a drawer.
 * Pages are grouped by what you want to do: make videos, upload them, track how it goes.
 */
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  IconChart, IconClock, IconDismiss, IconDownload, IconHome, IconImages, IconMenu, IconMoney,
  IconPeople, IconSettings, IconSignOut, IconSparkle, IconGrowth, IconUpload, IconVideo, IconBolt,
} from "./icons";
import { ThemeSwitch } from "./ThemeSwitch";

type Item = { href: string; label: string; icon: (p: { className?: string }) => React.ReactElement; uploadPage?: boolean };
const GROUPS: { title?: string; items: Item[] }[] = [
  { items: [{ href: "/", label: "Home", icon: IconHome }] },
  {
    title: "Make videos",
    items: [
      { href: "/ideas", label: "Ideas & auto mode", icon: IconSparkle },
      { href: "/growth", label: "Growth plan", icon: IconGrowth },
      { href: "/content", label: "All videos", icon: IconVideo },
      { href: "/library", label: "Media library", icon: IconImages },
    ],
  },
  {
    title: "Upload",
    items: [
      { href: "/ready", label: "Ready to upload", icon: IconDownload },
      { href: "/calendar", label: "Upload queue", icon: IconClock, uploadPage: true },
      { href: "/bulk-upload", label: "Bulk upload", icon: IconUpload, uploadPage: true },
      { href: "/channels", label: "Channels", icon: IconPeople },
    ],
  },
  {
    title: "Track",
    items: [
      { href: "/analytics", label: "Analytics", icon: IconChart },
      { href: "/costs", label: "Costs & limits", icon: IconMoney },
    ],
  },
];
const SETTINGS: Item = { href: "/settings", label: "Settings", icon: IconSettings };
const ALL: Item[] = [...GROUPS.flatMap((g) => g.items), SETTINGS];

function isActive(href: string, path: string) {
  return href === "/" ? path === "/" : path === href || path.startsWith(`${href}/`);
}

/**
 * showUploadPages: false while Auto upload is Off. Then "Upload queue" and "Bulk upload" are hidden,
 * because you post by hand (the pages still work at their address and come back when you switch Auto upload on).
 */
export function Sidebar({ logout, showUploadPages = true }: { logout: () => Promise<void>; showUploadPages?: boolean }) {
  const path = usePathname();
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

  const current = ALL.find((i) => isActive(i.href, path));

  const nav = (
    <div className="flex h-full flex-col">
      <Link href="/" className="flex items-center gap-3 px-5 pb-5 pt-5">
        <Logo size={36} />
        <span className="leading-tight">
          <span className="block text-[15px] font-semibold text-fg1">Namaste Facts</span>
          <span className="block text-xs text-fg3">DualFlow studio · नेपाली + English</span>
        </span>
      </Link>
      <nav aria-label="Main menu" className="flex-1 overflow-y-auto px-3 pb-2">
        {groups.map((g, i) => (
          <div key={i} className={g.title ? "mt-5" : ""}>
            {g.title && <p className="px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-fg4">{g.title}</p>}
            <ul className="space-y-0.5">
              {g.items.map((item) => (
                <NavLink key={item.href} item={item} active={isActive(item.href, path)}
                  loading={opening === item.href} onPick={() => !isActive(item.href, path) && setOpening(item.href)} />
              ))}
            </ul>
          </div>
        ))}
      </nav>
      <div className="space-y-0.5 border-t border-stroke px-3 py-3">
        <ul>
          <NavLink item={SETTINGS} active={isActive("/settings", path)} loading={opening === "/settings"}
            onPick={() => !isActive("/settings", path) && setOpening("/settings")} />
        </ul>
        <form action={logout}>
          <button className="flex h-10 w-full items-center gap-3 rounded-[10px] px-3 text-left font-medium text-fg2 hover:bg-hover">
            <IconSignOut className="text-fg3" /> Sign out
          </button>
        </form>
        <div className="px-1 pt-2"><ThemeSwitch /></div>
      </div>
    </div>
  );

  // Bottom tab bar on phones: the 4 pages you use most, the ⚡ button in the middle opens Ideas & auto mode
  // (where Generate now is), and More opens the full menu.
  const tabs: { href: string; label: string; icon: Item["icon"] }[] = [
    { href: "/", label: "Home", icon: IconHome },
    { href: "/ready", label: "Ready", icon: IconDownload },
  ];
  const tabs2: { href: string; label: string; icon: Item["icon"] }[] = [{ href: "/content", label: "Videos", icon: IconVideo }];

  return (
    <>
      {/* Big screens: the menu is always there. */}
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 border-r border-stroke bg-sidebar lg:block">{nav}</aside>

      {/* Phones and tablets: a slim top bar with the logo and the page name. */}
      <header className="sticky top-0 z-30 flex h-14 items-center gap-2.5 border-b border-stroke bg-mica/85 px-4 backdrop-blur-md lg:hidden">
        <Link href="/" aria-label="Home" className="flex items-center"><Logo size={28} /></Link>
        <span className="truncate text-[15px] font-semibold">{current?.label ?? "Namaste Facts"}</span>
        {opening && <Spinner className="ml-auto" />}
      </header>

      <nav aria-label="Quick menu" className="fixed inset-x-0 bottom-0 z-30 px-3 pb-[max(12px,env(safe-area-inset-bottom))] lg:hidden">
        <ul className="mx-auto flex max-w-md items-center rounded-[26px] border border-stroke bg-surface/90 px-2 py-1.5 shadow-flyout backdrop-blur-md">
          {tabs.map((t) => <TabLink key={t.href} {...t} active={isActive(t.href, path)} onPick={() => !isActive(t.href, path) && setOpening(t.href)} />)}
          <li className="flex flex-1 justify-center">
            <Link href="/ideas" aria-label="Ideas & auto mode (Generate now)" onClick={() => !isActive("/ideas", path) && setOpening("/ideas")}
              className="brand-bar flex h-12 w-12 items-center justify-center rounded-[18px] text-white shadow-[var(--brand-glow)]">
              <IconBolt className="h-[22px] w-[22px]" />
            </Link>
          </li>
          {tabs2.map((t) => <TabLink key={t.href} {...t} active={isActive(t.href, path)} onPick={() => !isActive(t.href, path) && setOpening(t.href)} />)}
          <li className="flex flex-1 justify-center">
            <button onClick={() => setOpen(true)} aria-label="Open the full menu" aria-expanded={open}
              className={`flex h-12 w-full flex-col items-center justify-center gap-0.5 rounded-2xl text-[10.5px] font-medium ${open ? "text-fg1" : "text-fg3"}`}>
              <IconMenu className="h-[21px] w-[21px]" /> More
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
        className={`flex h-12 w-full flex-col items-center justify-center gap-0.5 rounded-2xl text-[10.5px] ${active ? "font-semibold text-fg1" : "font-medium text-fg3"}`}>
        <Icon className="h-[21px] w-[21px]" />
        {label}
      </Link>
    </li>
  );
}

function NavLink({ item, active, loading, onPick }: { item: Item; active: boolean; loading: boolean; onPick: () => void }) {
  const Icon = item.icon;
  return (
    <li>
      <Link href={item.href} onClick={onPick} aria-current={active ? "page" : undefined}
        className={`relative flex h-10 items-center gap-3 rounded-[10px] px-3 ${active ? "border border-stroke bg-[var(--nav-active)] font-semibold text-fg1 shadow-card" : "border border-transparent font-medium text-fg2 hover:bg-hover"}`}>
        {/* A small brand-gradient bar shows which page you are on. */}
        {active && <span className="brand-bar absolute -left-3 top-1/2 h-[18px] w-[3px] -translate-y-1/2 rounded-full" />}
        <Icon className={active ? "text-fg1" : "text-fg3"} />
        <span className="flex-1 truncate">{item.label}</span>
        {loading && <Spinner />}
      </Link>
    </li>
  );
}

function Spinner({ className = "" }: { className?: string }) {
  return (
    <span aria-label="Loading" role="status"
      className={`inline-block h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-stroke-strong border-t-brand-fg ${className}`} />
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
