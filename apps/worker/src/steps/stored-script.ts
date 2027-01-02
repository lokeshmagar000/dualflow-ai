/**
 * SCRIPT STORE: the research and script steps of a story that was made from a pasted script.
 *
 * No AI here: no research, no writing, no number fix, no spelling fix. The words the owner approved are copied letter for
 * letter, and only when the lock still fits. Voice and render then work as for every other short.
 * Both functions may run again (Retry, "Remake the Nepali video"): they write the same text again.
 */
import { prisma, Prisma } from "@dualflow/db";
import { openScript, researchFromScript, scriptOfStory, variantFromScript } from "@dualflow/queue";
import { keepFixedPictures, type Language, type PersonCheck, type PlanLine } from "@dualflow/shared";
import type { V2Text } from "@dualflow/video";
import { StopError } from "../errors";

/** The approved script of this story, or null when the story did not come from the store. */
async function approvedScript(storyId: string) {
  const row = await scriptOfStory(storyId);
  if (!row) return null;
  try {
    return openScript(row);
  } catch (err) {
    throw new StopError((err as Error).message); // trying again can not help
  }
}

/** Saves the facts and the picture plan. False = not a story from the store. `checkPerson` stops a story about a person without photos. */
export async function researchFromStore(story: { id: string; topicId: string }, checkPerson: (person: string) => Promise<PersonCheck | null>): Promise<boolean> {
  const script = await approvedScript(story.id);
  if (!script) return false;
  const personCheck = script.person ? await checkPerson(script.person) : null;
  const fresh = researchFromScript(script);
  // FIX A HELD VIDEO: pictures the owner changed on the Scripts page stay (the words always come from the locked script).
  const before = await prisma.story.findUnique({ where: { id: story.id }, select: { visualPlan: true, research: true } });
  const old = (before?.visualPlan as unknown as PlanLine[] | null) ?? [];
  const visualPlan = keepFixedPictures(fresh.visualPlan, old);
  const heroShot = old[0]?.fixedAt ? (before?.research as { heroShot?: typeof fresh.research.heroShot } | null)?.heroShot : undefined;
  const research = heroShot ? { ...fresh.research, heroShot } : fresh.research;
  await prisma.$transaction([
    prisma.researchNote.deleteMany({ where: { topicId: story.topicId } }),
    prisma.researchNote.createMany({
      data: script.facts.map((f) => ({ topicId: story.topicId, claim: f.claim, sourceUrl: f.sources[0] ?? null, verified: f.sources.length > 0 })),
    }),
    prisma.story.update({
      where: { id: story.id },
      data: {
        visualPlan: visualPlan as unknown as Prisma.InputJsonValue,
        research: { ...research, personCheck } as unknown as Prisma.InputJsonValue,
      },
    }),
  ]);
  console.log(`[script store] "${script.topic}": the approved script is used, no AI research.`);
  return true;
}

/** Saves one language's lines, title, description and on-screen text. False = not a story from the store. */
export async function scriptFromStore(storyId: string, variant: { id: string; language: string }): Promise<boolean> {
  const script = await approvedScript(storyId);
  if (!script) return false;
  const { scenes, style, ...posted } = variantFromScript(script, variant.language as Language);
  await prisma.$transaction([
    prisma.scene.deleteMany({ where: { variantId: variant.id } }),
    prisma.scene.createMany({ data: scenes.map((s) => ({ variantId: variant.id, ...s, parts: Prisma.JsonNull })) }),
    prisma.variant.update({
      where: { id: variant.id },
      data: { status: "GENERATING", lastError: null, ...posted, style: (style satisfies V2Text) as unknown as Prisma.InputJsonValue },
    }),
  ]);
  console.log(`[script store] ${variant.language}: ${scenes.length} approved lines, copied as they are.`);
  return true;
}
