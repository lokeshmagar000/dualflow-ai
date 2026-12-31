/** LEARNING: a picture that was wrong once stays out; two findings at once are both kept. */
import { after, test } from "node:test";
import assert from "node:assert/strict";
import { prisma } from "@dualflow/db";
import { MISTAKE_KEY } from "@dualflow/shared";
import { rememberMistake, wrongPictureIds } from "./recent-pictures";

const skip = !process.env.DATABASE_URL && "DATABASE_URL not set";
let ws = "";
after(async () => {
  if (ws) await prisma.workspace.delete({ where: { id: ws } });
  if (!skip) await prisma.$disconnect();
});

test("wrong pictures are remembered for good", { skip }, async () => {
  ws = (await prisma.workspace.create({ data: { name: "learning test", slug: `learning-test-${Date.now()}` } })).id;
  const m = { at: new Date().toISOString(), topic: "Yak cheese", state: "fixed", note: "wrong picture" };
  await Promise.all([rememberMistake(ws, "en1", { ...m, language: "en", pictures: ["pexels:77"] }), rememberMistake(ws, "ne1", { ...m, language: "ne", pictures: ["commons:88", "mine:x"] })]);
  await prisma.appSetting.create({ data: { workspaceId: ws, key: `${MISTAKE_KEY}broken`, value: "{" } });
  assert.deepEqual([...(await wrongPictureIds(ws))].sort(), [77, 88]);
});
