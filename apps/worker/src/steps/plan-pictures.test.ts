import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { readScripts, researchFromScript } from "@dualflow/queue";
import { subjectWords } from "@dualflow/shared";
import { findPlanned, planQueries, planShowsOther } from "./plan-pictures";

const BLOCK = readFileSync(new URL("../../../../packages/queue/test-data/elephants.json", import.meta.url), "utf8");
const { visualPlan, research } = researchFromScript(readScripts(BLOCK).scripts[0]!.script!);
const elephants = subjectWords(research.subject);
const village = visualPlan[4]!;

test("in the real elephant script only the rice field line shows something else", () => {
  assert.deepEqual(visualPlan.map((p) => planShowsOther(true, p.mustShow, elephants)), [false, false, false, false, true, false]);
  assert.equal(planShowsOther(true, research.heroShot.mustShow, elephants), false);
});

test("a story of DualFlow's own AI, and a story without a subject, keep the old rule", () => {
  assert.equal(planShowsOther(false, village.mustShow, elephants), false);
  assert.equal(planShowsOther(true, village.mustShow, []), false);
  assert.equal(planShowsOther(true, " ", elephants), false);
});

test("the rice field is searched with its own words only", () => {
  assert.deepEqual(planQueries([village.visualQuery, village.altQuery, village.backupQuery], elephants), ["nepal terai rice field village", "nepal rice field"]);
  assert.deepEqual(planQueries(["asian elephant"], elephants), ["asian elephant"]); // nothing else to search with
});

test("the planned picture wins, another view of the subject is only the fallback", async () => {
  const asked: string[] = [];
  const run = (free: string | null, fallback = true) =>
    findPlanned<string>({
      queries: [village.visualQuery],
      subjectList: elephants,
      search: async () => (asked.push("plan"), free),
      ...(fallback ? { fallback: async () => (asked.push("view"), "elephant") } : {}),
    });
  assert.deepEqual(await run("rice field"), { picture: "rice field", planned: true });
  assert.deepEqual(asked, ["plan"]);
  assert.deepEqual(await run(null), { picture: "elephant", planned: false });
  assert.deepEqual(await run(null, false), { picture: null, planned: false });
});
