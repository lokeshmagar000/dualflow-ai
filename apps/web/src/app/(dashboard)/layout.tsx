import { Sidebar } from "@/components/Sidebar";
import { logout } from "../login/actions";
import { pokeBackupTimer } from "@/lib/backup-timer";
import { api } from "@/lib/api";

/**
 * Is Auto upload switched on (Practice, Ask me first or Fully automatic)?
 * Answers within 1.5 seconds; if the API is slow or down we say "yes", so the menu shows everything
 * (never hide a page because of an error). null (never picked) counts as Off, like the API does.
 */
async function autoUploadOn(): Promise<boolean> {
  const ask = api<{ switch: string | null }>("/connect/switch")
    .then((r) => r.switch !== null && r.switch !== "off")
    .catch(() => true);
  const tooSlow = new Promise<boolean>((done) => setTimeout(() => done(true), 1500));
  return Promise.race([ask, tooSlow]);
}

/**
 * Every dashboard page sits inside this frame: the menu (left on big screens, tab bar on phones)
 * and the content, straight on the softly glowing background.
 */
export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  pokeBackupTimer(); // a night video missing? start it now (never slows the page)
  const showUploadPages = await autoUploadOn();
  return (
    <div className="min-h-screen lg:flex">
      <Sidebar logout={logout} showUploadPages={showUploadPages} />
      <main className="min-w-0 flex-1">
        {/* pb-32 on phones: room for the bottom tab bar, so it never covers the last button. */}
        <div className="mx-auto w-full max-w-6xl px-4 pb-32 pt-5 sm:px-6 lg:px-10 lg:pb-12 lg:pt-8">{children}</div>
      </main>
    </div>
  );
}
