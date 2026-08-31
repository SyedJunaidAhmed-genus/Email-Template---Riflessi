/* eslint-env node */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { skeletonDocument } from "./skeletons.ts";
import {
  answerPairs,
  answersCsv,
  buildAnswerPerformance,
  buildAnswerShares,
  mergeAnswerQuestions,
  questionsFromDocument,
} from "./answers.ts";

test("questionsFromDocument keeps quiz keys and choice labels in document order", () => {
  const doc = skeletonDocument("quiz_email", "v1", "Quiz");
  const questions = questionsFromDocument(doc);
  assert.equal(questions[0]?.questionKey, "skin_type");
  assert.ok(questions[0]?.options.some((row) => row.value === "dry"));
});

test("answer distribution and performance use answer_facts counts", () => {
  const questions = [
    {
      stepId: "s_q",
      questionKey: "goal",
      questionText: "What brought you here?",
      options: [
        { value: "gift", label: "A gift" },
        { value: "self", label: "Something for me" },
      ],
    },
  ];
  const facts = [
    { questionKey: "goal", answerKey: "gift", count: 20, submits: 10, attributedRevenue: 400 },
    { questionKey: "goal", answerKey: "self", count: 80, submits: 20, attributedRevenue: 200 },
  ];
  const shares = buildAnswerShares(questions, facts);
  assert.equal(shares[0]?.share, 0.2);
  assert.equal(shares[1]?.share, 0.8);
  const perf = buildAnswerPerformance(questions, facts);
  const gift = perf.find((row) => row.answerKey === "gift");
  const self = perf.find((row) => row.answerKey === "self");
  assert.equal(gift?.submitRate, 0.5);
  assert.equal(self?.submitRate, 0.25);
  assert.equal(gift?.revenuePerImpression, 20);
  assert.ok((gift?.submitRate ?? 0) > (self?.submitRate ?? 0));
  assert.match(answersCsv(shares), /Question,Answer,Count,Share/);
});

test("answerPairs split multi-select values and skip game_result", () => {
  assert.deepEqual(answerPairs({ goal: "gift", concerns: "acne,dryness", game_result: "win" }), [
    { questionKey: "goal", value: "gift" },
    { questionKey: "concerns", value: "acne" },
    { questionKey: "concerns", value: "dryness" },
  ]);
});

test("answer reports read answer_facts and do not scan subscribers", () => {
  for (const name of ["answers", "answer-performance"]) {
    const route = readFileSync(new URL(`../routes/app.reports.${name}.tsx`, import.meta.url), "utf8");
    assert.match(route, /answer_facts|loadAnswerFacts/);
    assert.match(route, /hasDimensionFilters/);
    assert.doesNotMatch(route, /visible\[0\]/);
    assert.doesNotMatch(route, /from\("subscribers"\)/);
    assert.doesNotMatch(route, /from\("attributed_orders"\)/);
  }
});

test("mergeAnswerQuestions unions options across variants for All variants", () => {
  const merged = mergeAnswerQuestions([
    [
      {
        stepId: "s1",
        questionKey: "goal",
        questionText: "Goal",
        options: [{ value: "gift", label: "A gift" }],
      },
    ],
    [
      {
        stepId: "s1",
        questionKey: "goal",
        questionText: "Goal",
        options: [{ value: "self", label: "Something for me" }],
      },
    ],
  ]);
  assert.equal(merged.length, 1);
  assert.deepEqual(
    merged[0]?.options.map((row) => row.value),
    ["gift", "self"],
  );
});
