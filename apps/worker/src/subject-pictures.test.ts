import { test } from "node:test";
import assert from "node:assert/strict";
import { pictureSubject, subjectPictureProblem } from "./subject-pictures";

const answer = (count: number, sure = true) => async () => ({ count, sure });
const tahr = { title: "Why Nepal's Himalayan tahr can leap across vertical cliffs", subject: "Himalayan tahr" };

test("an idea is dropped only when the sites answered and have too few pictures of its subject", async () => {
  assert.match(await subjectPictureProblem(tahr, answer(1)), /only 1 picture\(s\)/);
  assert.equal(await subjectPictureProblem(tahr, answer(5)), "");
  assert.equal(await subjectPictureProblem(tahr, answer(0, false)), ""); // busy sites prove nothing
});

test("without the AI's own name the title's special words are used, and a title without any is not checked", async () => {
  assert.match(pictureSubject({ title: tahr.title }), /tahr/);
  assert.equal(await subjectPictureProblem({ title: "Nepal has the highest mountain" }, answer(0)), "");
});
