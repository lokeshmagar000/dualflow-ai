import { redirect } from "next/navigation";

// The Growth plan page is gone (owner, 2026-12-26). Its only settings, the numbered series, are on Ideas & auto mode,
// and each video on Ready to upload shows its own post-at time. Old bookmarks land here.
export default function Page() {
  redirect("/ideas");
}
