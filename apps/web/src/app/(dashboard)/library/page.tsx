import { redirect } from "next/navigation";

// The Media library is gone: All videos shows the same videos with their pictures. Old bookmarks land there.
export default function Page() {
  redirect("/content");
}
