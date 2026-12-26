import { redirect } from "next/navigation";

// The Analytics page is gone: its 14-day chart moved to Costs & limits. Old bookmarks land there.
export default function Page() {
  redirect("/costs");
}
