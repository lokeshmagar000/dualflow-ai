/**
 * SUBJECT PICTURES (2026-12-25; ON_SUBJECT=off = not used): no video about something we cannot show.
 *
 * The Himalayan tahr video was made with hikers, a bird and an old man, because no picture of a tahr was found, and that
 * was only seen after the whole story was made. Now the free photo sites are asked BEFORE an idea is accepted, so a
 * subject without pictures costs one more question to the AI, not a night's video. No AI request, no cost.
 */
import { topicKeywords, type TopicIdea } from "@dualflow/ai";
import { countSubjectPictures, stockProvider } from "@dualflow/video";
import { onSubjectOn } from "@dualflow/shared";

/** A short needs a few different pictures of its subject, and the two languages share them. */
export const MIN_SUBJECT_PICTURES = 5;

/** The thing to look for: the AI's own name for it, else the special words of the title. "" = nothing to check. */
export function pictureSubject(idea: Pick<TopicIdea, "title" | "subject">): string {
  return (idea.subject ?? "").trim() || topicKeywords(idea.title).slice(0, 2).join(" ");
}

/** Why the idea's subject cannot be shown, in words the topic AI can act on. "" = fine, or the sites did not answer. */
export async function subjectPictureProblem(idea: Pick<TopicIdea, "title" | "subject">, count: typeof countSubjectPictures = countSubjectPictures): Promise<string> {
  const subject = pictureSubject(idea);
  if (!subject) return "";
  const found = await count(subject, MIN_SUBJECT_PICTURES);
  console.log(`[pictures] topic check "${subject}": ${found.count >= MIN_SUBJECT_PICTURES ? `${found.count} or more` : `only ${found.count}`} free picture(s)${found.sure ? "" : ", not every site answered"}.`);
  // A busy site proves nothing: the idea stays, and the video step looks again.
  if (found.count >= MIN_SUBJECT_PICTURES || !found.sure) return "";
  return `is about "${subject}", and the free photo sites have only ${found.count} picture(s) of it. Pick a subject that is often photographed`;
}

/** The check to give suggestTopic, or undefined when ON_SUBJECT=off or there is no photo site to ask. */
export function subjectPictureCheck(): ((idea: TopicIdea) => Promise<string>) | undefined {
  return onSubjectOn() && stockProvider() ? (idea) => subjectPictureProblem(idea) : undefined;
}
