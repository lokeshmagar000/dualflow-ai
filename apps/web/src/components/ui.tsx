/** Small reusable UI pieces, in the "Night Studio" / "Day Studio" style (see globals.css for the colors). */
import Link from "next/link";
import { ApiProblem, oneServerMode } from "@/lib/api";
import { insideApiStatus } from "@/lib/inside-api";
import { RetryButton } from "./RetryButton";
import { IconChevronDown, IconWarning } from "./icons";

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-3 sm:mb-7">
      <div className="min-w-0 max-w-3xl">
        {/* The page title in the big serif font, like the Figma design. */}
        <h1 className="display text-[34px] leading-[38px] sm:text-[44px] sm:leading-[48px]">{title}</h1>
        {subtitle && <p className="mt-1.5 text-fg3">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

export function Card({ children, className = "", title, action, flush = false }: { children: React.ReactNode; className?: string; title?: React.ReactNode; action?: React.ReactNode; flush?: boolean }) {
  // flush = no padding, for lists whose rows reach the card's edges.
  return (
    <section className={`card ${flush ? "overflow-hidden" : "p-4 sm:p-5"} ${className}`}>
      {(title || action) && (
        <div className={`mb-3 flex flex-wrap items-center justify-between gap-2 ${flush ? "px-4 pt-4 sm:px-5 sm:pt-5" : ""}`}>
          {title && <h2 className="text-[17px] font-semibold leading-6">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

/** A heading between groups of cards. */
export function SectionTitle({ children, action }: { children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="mb-3 mt-8 flex flex-wrap items-center justify-between gap-2">
      <h2 className="text-[19px] font-semibold leading-7">{children}</h2>
      {action}
    </div>
  );
}

const STATUS: Record<string, { text: string; cls: string }> = {
  DRAFT: { text: "waiting to start", cls: "bg-subtle2 text-fg2" },
  GENERATING: { text: "making", cls: "bg-warn-tint text-warn" },
  READY: { text: "ready", cls: "bg-ok-tint text-ok" },
  APPROVED: { text: "approved", cls: "bg-info-tint text-info" },
  SCHEDULED: { text: "in the queue", cls: "bg-info-tint text-info" },
  PUBLISHED: { text: "uploaded", cls: "bg-ok-tint text-ok" },
  FAILED: { text: "failed", cls: "bg-bad-tint text-bad" },
};

export function StatusBadge({ status }: { status: string }) {
  const s = STATUS[status] ?? { text: status.toLowerCase(), cls: "bg-subtle2 text-fg2" };
  return <span className={`badge ${s.cls}`}>{s.text}</span>;
}

/** Nepali first, then English, everywhere. */
export function nepaliFirst<T extends { language: "ne" | "en" }>(list: T[] | undefined): T[] {
  return [...(list ?? [])].sort((a, b) => (a.language === b.language ? 0 : a.language === "ne" ? -1 : 1));
}

/** "नेपाली" in crimson, "English" in blue: the same colors on every page. */
export function LangBadge({ lang, long = false }: { lang: "ne" | "en"; long?: boolean }) {
  return lang === "ne" ? (
    <span className="badge bg-ne-tint text-ne" lang="ne">{long ? "नेपाली · Nepali" : "नेपाली"}</span>
  ) : (
    <span className="badge bg-en-tint text-en">English</span>
  );
}

/** A coloured note bar (Fluent "MessageBar"). */
export function Notice({ tone = "info", title, children, action }: { tone?: "info" | "ok" | "warn" | "bad"; title?: React.ReactNode; children?: React.ReactNode; action?: React.ReactNode }) {
  const cls = {
    info: "bg-brand-tint border-brand/30",
    ok: "bg-ok-tint border-ok-stroke",
    warn: "bg-warn-tint border-warn-stroke",
    bad: "bg-bad-tint border-bad-stroke",
  }[tone];
  const fg = { info: "text-brand-fg", ok: "text-ok", warn: "text-warn", bad: "text-bad" }[tone];
  return (
    <div role={tone === "bad" ? "alert" : "status"} className={`mb-4 flex flex-wrap items-start gap-3 rounded-2xl border p-3.5 ${cls}`}>
      <div className="min-w-0 flex-1">
        {title && <p className={`font-semibold ${fg}`}>{title}</p>}
        {children && <div className="mt-0.5 text-fg2">{children}</div>}
      </div>
      {action}
    </div>
  );
}

/** An empty list: says what will appear here and what to do. */
export function EmptyState({ title, children, action }: { title: string; children?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="card flex flex-col items-start gap-2 p-6">
      <p className="font-semibold">{title}</p>
      {children && <div className="max-w-prose text-fg3">{children}</div>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

/** One line of tabs with a count, used on Ready to upload and All videos. The open tab has an ink underline. */
export function Tabs({ label, items }: { label: string; items: { href: string; label: string; count?: number; active: boolean }[] }) {
  return (
    <nav aria-label={label} className="mb-6 flex gap-5 overflow-x-auto overflow-y-hidden border-b border-stroke-strong sm:gap-6">
      {items.map((t) => (
        <Link key={t.href} href={t.href} aria-current={t.active ? "page" : undefined}
          className={`flex h-11 shrink-0 items-center gap-1.5 border-b-2 text-[15px] font-semibold ${t.active ? "border-ink text-fg1" : "border-transparent text-fg3 hover:text-fg1"}`}>
          {t.label}{t.count != null && <span className="tabular-nums">{t.count}</span>}
        </Link>
      ))}
    </nav>
  );
}

/** A day or group heading in the serif font ("Today, Saturday 26 December"). */
export function GroupTitle({ children }: { children: React.ReactNode }) {
  return <h2 className="display mb-3 text-[25px] leading-[30px]">{children}</h2>;
}

/** A card that is one line until you open it: for things you need only sometimes. */
export function FoldCard({ title, text, state, children }: { title: React.ReactNode; text?: React.ReactNode; state?: React.ReactNode; children: React.ReactNode }) {
  return (
    <details className="fold card overflow-hidden">
      <summary className="flex items-center gap-4 p-4 hover:bg-hover sm:px-5">
        <span className="min-w-0 flex-1">
          <span className="block text-[17px] font-semibold leading-6">{title}</span>
          {text && <span className="mt-0.5 block text-fg3">{text}</span>}
        </span>
        {state && <span className="shrink-0 font-semibold text-fg3">{state}</span>}
        <IconChevronDown className="fold-arrow shrink-0 text-fg3 transition-transform" />
      </summary>
      <div className="border-t border-stroke">{children}</div>
    </details>
  );
}

/** One free limit: name, used of limit, and a bar that turns amber at 70% and red at 90%. */
export function QuotaBar({ name, used, limit }: { name: string; used: number; limit: number | null }) {
  const pct = limit ? Math.min(100, Math.round((used / limit) * 100)) : 0;
  const color = pct >= 90 ? "bg-bad" : pct >= 70 ? "bg-warn" : "bg-ink";
  return (
    <div>
      <div className="flex justify-between gap-3">
        <span className="min-w-0">{name}</span>
        <span className="shrink-0 tabular-nums text-fg3">{used.toLocaleString()}{limit ? ` of ${limit.toLocaleString()}` : ""}</span>
      </div>
      {limit ? (
        <div className="mt-1.5 h-[5px] overflow-hidden rounded-full bg-subtle2" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={name}>
          <div className={`h-full rounded-full ${color}`} style={{ width: `${pct}%` }} />
        </div>
      ) : null}
    </div>
  );
}

export const STATE_TEXT: Record<string, string> = {
  off: "not started",
  "updating-database": "updating the database",
  starting: "starting",
  running: "running",
  restarting: "restarting after a problem",
};

const GUIDE = "https://github.com/lokeshmagar000/dualflow-ai/blob/main/docs/fix-dashboard-connection.md";

/**
 * Shown when a page could not get its data from the API.
 * It explains the problem in plain words and how to fix it, plus a Try again button.
 * The technical text is hidden under "Details" and kept short (no more walls of red code).
 */
export function ApiError({ error }: { error: unknown }) {
  const kind = error instanceof ApiProblem ? error.kind : "server";
  const oneServer = oneServerMode();
  const text: Record<string, { title: string; body: React.ReactNode }> = {
    blocked: {
      title: "Render is blocking the dashboard from reaching the API server",
      body: oneServer ? (
        <>The API answered &quot;too many requests&quot;. Wait a minute and press Try again.</>
      ) : (
        <>
          Your dashboard talks to a second server (dualflow-api) over the internet, and Render&apos;s protection
          sometimes stops that with a &quot;Just a moment...&quot; page (error 429). Waiting a minute can help for a while.
          The lasting fix takes about 5 minutes: turn on <b>one server mode</b>, so the API runs inside the dashboard
          server and nothing can block it.{" "}
          <a className="link" href={GUIDE} target="_blank" rel="noopener noreferrer">Show me the steps</a>
        </>
      ),
    },
    waking: { title: "The API server is waking up", body: <>Free Render servers sleep when nobody uses them. Wait about a minute, then press Try again.</> },
    offline: oneServer
      ? {
          title: "The built-in API is not running yet",
          body: <>One server mode is on, so the API runs inside this dashboard server. Right now it is: <b>{STATE_TEXT[insideApiStatus().state]}</b>. Wait a minute and press Try again. If it stays like this, open <b>Settings</b> and send a screenshot of the Connection box.</>,
        }
      : { title: "The API server is not answering", body: <>It may be starting or redeploying. Wait a minute and press Try again. If it stays like this, check that your servers say Live on Render.</> },
    unauthorized: {
      title: "The dashboard and the API use different keys",
      body: <>On Render, <code>INTERNAL_API_KEY</code> must be the same on dualflow-web and dualflow-api. One server mode avoids this. <a className="link" href={GUIDE} target="_blank" rel="noopener noreferrer">Show me the steps</a></>,
    },
    old: {
      title: "The API server runs an older version",
      body: <>On Render open <b>dualflow-api</b>, press <b>Manual Deploy</b> and then <b>Deploy latest commit</b>. Or switch to one server mode. <a className="link" href={GUIDE} target="_blank" rel="noopener noreferrer">Show me the steps</a></>,
    },
    server: { title: "The API server had a problem with this page", body: <>Press Try again. If it keeps happening, open Render, then dualflow-web (or dualflow-api), then Logs, and look for red lines.</> },
  };
  const t = text[kind] ?? text.server!;
  const inside = insideApiStatus();
  const details = (error instanceof Error ? error.message : String(error)) + (oneServer && inside.lastError ? ` | Built-in API said: ${inside.lastError.slice(-300)}` : "");
  return (
    <div role="alert" className="card border-l-4 border-l-bad p-4 sm:p-5">
      <div className="flex items-start gap-3">
        <IconWarning className="mt-0.5 shrink-0 text-bad" />
        <div className="min-w-0 flex-1">
          <p className="font-semibold">{t.title}</p>
          <p className="mt-1 max-w-prose text-fg2">{t.body}</p>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <RetryButton />
          </div>
          <details className="mt-3 text-xs text-fg3">
            <summary className="cursor-pointer select-none">Details for fixing</summary>
            <p className="mt-1 break-all">{details.slice(0, 400)}</p>
          </details>
        </div>
      </div>
    </div>
  );
}
