import { Sidebar, type MenuInfo } from "@/components/Sidebar";
import { logout } from "../login/actions";
import { pokeBackupTimer } from "@/lib/backup-timer";
import { api } from "@/lib/api";

/**
 * What the menu needs to know: is Auto upload on, and how many topics wait for upload.
 * null = no answer (the API is down, slow or older). The menu then keeps what it knew last time.
 * Never throws, and gives up after 20 seconds, so a sleeping API cannot hold the page open.
 */
async function menuInfo(): Promise<MenuInfo> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const giveUp = new Promise<null>((done) => { timer = setTimeout(() => done(null), 20_000); });
  const ask = <T,>(path: string) => Promise.race([api<T>(path).catch(() => null), giveUp]);
  const [upload, ready] = await Promise.all([ask<{ switch: string | null }>("/connect/switch"), ask<{ waiting: number; scripts?: number }>("/ready/count")]);
  clearTimeout(timer);
  return {
    // A switch that was never used (null) counts as Off, like the API does.
    uploadOn: upload ? upload.switch !== null && upload.switch !== "off" : null,
    waiting: typeof ready?.waiting === "number" ? ready.waiting : null,
    scripts: ready?.scripts ?? null,
  };
}

/**
 * Every dashboard page sits inside this frame: the menu (left on big screens, tab bar on phones)
 * and the content.
 */
export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  pokeBackupTimer(); // a night video missing? start it now (never slows the page)
  return (
    <div className="min-h-screen lg:flex">
      {/* Not awaited on purpose: the page shows at once and the menu fills in its number when the answer comes. */}
      <Sidebar logout={logout} info={menuInfo()} />
      <main className="min-w-0 flex-1">
        {/* pb-28 on phones: room for the bottom tab bar, so it never covers the last button. */}
        <div className="mx-auto w-full max-w-[1200px] px-3.5 pb-28 pt-5 sm:px-6 lg:px-10 lg:pb-12 lg:pt-8">{children}</div>
      </main>
    </div>
  );
}
