/**
 * Public privacy policy. Google, Meta and TikTok ask for this link when you
 * create a developer app. Open to everyone (no login), see middleware.ts.
 */
export const metadata = { title: "Privacy policy · DualFlow" };

export default function PrivacyPage() {
  const owner = process.env.NEXT_PUBLIC_OWNER_NAME || "the channel owner";
  const contact = process.env.NEXT_PUBLIC_CONTACT_EMAIL;
  return (
    <main className="mx-auto max-w-2xl p-8 text-fg1">
      <h1 className="mb-4 text-2xl font-bold">Privacy policy</h1>
      <p className="mb-3">DualFlow is a private tool used only by {owner} to upload their own videos to their own YouTube, Facebook, Instagram and TikTok accounts.</p>
      <ul className="mb-3 list-disc space-y-1 pl-5">
        <li>It does not collect data about other people and has no public users.</li>
        <li>It uses the platform permissions only to upload videos and read the owner&apos;s own channel name and post status.</li>
        <li>Access tokens are stored encrypted as secrets and are never shared or sold.</li>
        <li>Data deletion: remove the app from your account settings on the platform, or contact the owner; all stored tokens are then deleted.</li>
      </ul>
      <h2 className="mb-2 mt-5 text-lg font-semibold">YouTube API Services</h2>
      <ul className="mb-3 list-disc space-y-1 pl-5">
        <li>
          DualFlow uses the YouTube API Services. It uses them only to upload the owner&apos;s own videos (with title,
          description, tags and thumbnail) and to read the connected channel&apos;s name.
        </li>
        <li>
          Google&apos;s handling of data is described in the{" "}
          <a className="underline" href="https://policies.google.com/privacy" target="_blank" rel="noreferrer">Google Privacy Policy</a>.
          Use of YouTube is covered by the{" "}
          <a className="underline" href="https://www.youtube.com/t/terms" target="_blank" rel="noreferrer">YouTube Terms of Service</a>.
        </li>
        <li>
          DualFlow stores only the encrypted access tokens it needs to upload. It does not share them, and it does not
          store data from any other YouTube channel or viewer.
        </li>
        <li>
          You can take away DualFlow&apos;s access at any time on the{" "}
          <a className="underline" href="https://security.google.com/settings/security/permissions" target="_blank" rel="noreferrer">Google security settings page</a>.
          Stored tokens are then useless, and they are deleted when the channel is disconnected on DualFlow.
        </li>
      </ul>
      <p className="mb-3">
        See also the <a className="underline" href="/terms">terms of service</a>.
        {contact ? <> Contact: <a className="underline" href={`mailto:${contact}`}>{contact}</a>.</> : null}
      </p>
      <p className="text-sm text-fg3">Last updated: 13 December 2026</p>
    </main>
  );
}
