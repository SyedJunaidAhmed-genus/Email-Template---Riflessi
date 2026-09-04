/* eslint-env node */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  displayedOutcome,
  equalTrafficWeights,
  INCONCLUSIVE_COPY,
  mulberry32,
  nextVariantLetter,
  probabilityToWin,
} from "./ab-test.ts";

test("probability to win is high for the clearly better variant", () => {
  const rng = mulberry32(7);
  const rows = probabilityToWin(
    [
      { id: "a", impressions: 2000, submits: 40 },
      { id: "b", impressions: 2000, submits: 800 },
    ],
    4000,
    rng,
  );
  const b = rows.find((row) => row.id === "b")?.probability ?? 0;
  assert.ok(b > 0.95, `expected B to win, got ${b}`);
});

test("outcome is ongoing below 1,000 impressions per variant", () => {
  assert.equal(
    displayedOutcome({
      stored: "ongoing",
      startedAt: "2026-01-01T00:00:00Z",
      now: new Date("2026-03-01T00:00:00Z"),
      arms: [
        { id: "a", impressions: 999, submits: 50 },
        { id: "b", impressions: 2000, submits: 100 },
      ],
      probabilities: [
        { id: "a", probability: 0.99 },
        { id: "b", probability: 0.01 },
      ],
    }),
    "ongoing",
  );
});

test("outcome is winner when a variant is above 95% and sample is met", () => {
  assert.equal(
    displayedOutcome({
      stored: "ongoing",
      startedAt: "2026-01-01T00:00:00Z",
      now: new Date("2026-01-02T00:00:00Z"),
      arms: [
        { id: "a", impressions: 1000, submits: 10 },
        { id: "b", impressions: 1000, submits: 400 },
      ],
      probabilities: [
        { id: "a", probability: 0.01 },
        { id: "b", probability: 0.99 },
      ],
    }),
    "winner",
  );
});

test("inconclusive after 14 days with enough sample and no 95% winner is not hidden", () => {
  assert.equal(
    displayedOutcome({
      stored: "ongoing",
      startedAt: "2026-01-01T00:00:00Z",
      now: new Date("2026-01-16T00:00:00Z"),
      arms: [
        { id: "a", impressions: 1000, submits: 50 },
        { id: "b", impressions: 1000, submits: 51 },
      ],
      probabilities: [
        { id: "a", probability: 0.48 },
        { id: "b", probability: 0.52 },
      ],
    }),
    "inconclusive",
  );
  assert.match(INCONCLUSIVE_COPY, /Either is fine/);
});

test("stopped and recorded winner stay as stored", () => {
  const arms = [
    { id: "a", impressions: 10, submits: 1 },
    { id: "b", impressions: 10, submits: 2 },
  ];
  assert.equal(
    displayedOutcome({
      stored: "stopped",
      startedAt: "2026-01-01T00:00:00Z",
      arms,
      probabilities: [],
    }),
    "stopped",
  );
  assert.equal(
    displayedOutcome({
      stored: "winner",
      startedAt: "2026-01-01T00:00:00Z",
      arms,
      probabilities: [],
    }),
    "winner",
  );
});

test("equal traffic weights sum to 100", () => {
  assert.deepEqual(equalTrafficWeights(2), [50, 50]);
  assert.equal(equalTrafficWeights(3).reduce((a, b) => a + b, 0), 100);
  assert.equal(nextVariantLetter(["Variant A"]), "B");
});

test("campaign and history routes expose probability to win and all four outcomes", () => {
  const campaign = readFileSync(new URL("../routes/app.campaigns.$id.tsx", import.meta.url), "utf8");
  const history = readFileSync(new URL("../routes/app.ab-tests.tsx", import.meta.url), "utf8");
  assert.match(campaign, /probability to win/);
  assert.match(campaign, /Pick as winner/);
  assert.match(campaign, /Add test variant/);
  assert.match(campaign, /name="variantId"/);
  assert.match(campaign, />\s*Edit\s*</);
  assert.match(campaign, /Holdout %/);
  assert.match(campaign, /Preview/);
  assert.match(campaign, /You are giving up popups for 1 in 10 visitors/);
  const server = readFileSync(new URL("./ab-tests.server.ts", import.meta.url), "utf8");
  assert.match(server, /outcome: "stopped"/);
  assert.match(server, /traffic_weight: keep \? 100 : 0/);
  assert.match(server, /winner_variant_id: null/);
  assert.match(history, /inconclusive/);
  assert.match(history, /stopped/);
});
