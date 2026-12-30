import type { GithubKey } from "@/lib/api";
import { shortDay } from "@/lib/nepal-time";
import { Notice } from "./ui";

const GUIDE = "https://github.com/lokeshmagar000/dualflow-ai/blob/main/docs/generate-now.md";
const WARN_DAYS = 7;

/**
 * Says it BEFORE a button fails: the key that starts GitHub does not work, or ends within a week.
 * Shows nothing while the key is fine, or when GitHub gave no answer (that says nothing about the key).
 */
export function GithubKeyNotice({ github }: { github?: GithubKey }) {
  if (!github) return null; // older API
  const steps = <a href={GUIDE} target="_blank" rel="noopener noreferrer" className="btn">Show me the steps</a>;
  if (github.state === "refused" || github.state === "missing") {
    return (
      <Notice tone="bad" title={github.state === "missing" ? "The GitHub key is missing" : "The GitHub key has expired or is wrong"} action={steps}>
        Buttons can not start a video, and night videos may come late. Make a new key, paste it on Vercel, then redeploy.
      </Notice>
    );
  }
  if (!github.expiresAt || Date.parse(github.expiresAt) - Date.now() > WARN_DAYS * 864e5) return null;
  return <Notice tone="warn" title={`The GitHub key ends on ${shortDay(github.expiresAt)}`} action={steps}>Make a new one before that day, so Make now and the backup timer keep working.</Notice>;
}
