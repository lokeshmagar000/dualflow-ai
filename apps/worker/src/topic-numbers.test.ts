import { test } from "node:test";
import assert from "node:assert/strict";
import { smallCounts, topicNumberProblem } from "./topic-numbers";

const page = (ref: string, text: string, title = "Page") => ({ ref, url: ref, title, text });
const elephants = { pages: [page("W1", "The Indian elephant lives in Asia. In Nepal, wild elephants are estimated at 230 individuals.")] };
const idea = (title: string, hook = "") => ({ title, hook });

test("a number no page has is a problem, and the AI is told what the pages say", () => {
  const p = topicNumberProblem(idea("Why Nepal packs over five hundred wild elephants"), elephants);
  assert.match(p, /500, which no real page confirms/);
  assert.match(p, /230 individuals/);
  assert.equal(topicNumberProblem(idea("Nepal has 230 wild elephants"), elephants), "");
  assert.equal(topicNumberProblem(idea("Nepal has over two hundred wild elephants"), elephants), ""); // 230 is over 200
});

test("no number, or a comparison worked out from two sizes: nothing to check", () => {
  assert.equal(topicNumberProblem(idea("Why Nepal's red pandas wear fur socks"), null), "");
  assert.equal(topicNumberProblem(idea("Why Nepal fits inside India twenty-two times"), elephants), "");
  assert.match(topicNumberProblem(idea("Why Nepal has 700 lakes"), null), /no Wikipedia page/);
});

test("an old count is a problem when the news has a newer one; another number of the animal is not", () => {
  const tigers = {
    pages: [
      page("W1", "The population of tigers in Nepal was estimated at 355 in 2022. Tigers have 30 teeth."),
      page("N1", "2026-07-29: Tiger Census-2026: Tiger population reaches 429 in Nepal"),
    ],
  };
  assert.match(topicNumberProblem(idea("Nepal protects 355 wild tigers"), tigers), /old count. The newest is 429/);
  assert.equal(topicNumberProblem(idea("Nepal protects 429 wild tigers"), tigers), "");
  assert.equal(topicNumberProblem(idea("Why tigers in Nepal have 30 teeth"), tigers), "");
});

test("a number about something else on the page does not confirm the topic", () => {
  const pack = { pages: [page("W1", "Elephants live in Nepal. The hotel next door has 500 rooms.")] };
  assert.match(topicNumberProblem(idea("Nepal has 500 elephants"), pack), /500/);
});

test("a small count that the subject's own page contradicts (Manaslu, 2026-12-27)", () => {
  const manaslu = { pages: [page("W1", "The Manaslu region has six climatic zones. The Manaslu trek takes fourteen days.", "Manaslu"), page("W2", "Sherpas keep four lakes.", "Other")] };
  assert.match(topicNumberProblem(idea("Why Nepal's Manaslu circuit packs five climate zones in days"), manaslu), /5 zones, but a real page says 6/);
  assert.equal(topicNumberProblem(idea("Why Nepal's Manaslu circuit packs six climate zones in days"), manaslu), "");
  assert.equal(topicNumberProblem(idea("Manaslu in five days"), manaslu), ""); // a measure, not a count
  assert.equal(topicNumberProblem(idea("Three amazing facts about Manaslu"), manaslu), ""); // no page counts facts
  assert.equal(topicNumberProblem(idea("Manaslu has five lakes"), manaslu), ""); // another page's lakes prove nothing
  assert.deepEqual(smallCounts("8 high lakes and five temples"), [{ thing: "lakes", n: 8 }, { thing: "temples", n: 5 }]);
});
