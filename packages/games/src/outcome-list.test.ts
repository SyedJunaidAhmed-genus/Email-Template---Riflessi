/* eslint-env node */
import assert from "node:assert/strict";
import { test } from "node:test";
import { addOutcome, moveOutcome, parseOutcomeRows, patchOutcome, removeOutcome, labelForOutcomeKey, rewardIdForOutcomeKey, winningOutcome, rowsFromGameConfig } from "./outcome-list.ts";
import { resolveOutcome } from "./resolve-outcome.ts";

test("parseOutcomeRows keeps extra fields like colorToken", () => {
  const rows = parseOutcomeRows([
    { key: "win", label: "10% OFF", weight: 100, colorToken: "accent" },
    { key: "s2", label: "Try again", weight: 0 },
  ]);
  assert.equal(rows[0]?.weight, 100);
  assert.equal(rows[0]?.minScore, undefined);
  assert.equal((rows[0] as { colorToken?: string }).colorToken, "accent");
});

test("parseOutcomeRows keeps minScore for skill tiers", () => {
  const rows = parseOutcomeRows([{ key: "gold", label: "Gold", weight: 0, minScore: 3 }]);
  assert.equal(rows[0]?.minScore, 3);
  const patched = patchOutcome(rows, 0, { minScore: 5 });
  assert.equal(patched[0]?.minScore, 5);
});

test("add and remove respect min and max", () => {
  let rows = parseOutcomeRows([
    { key: "a", label: "A", weight: 100 },
    { key: "b", label: "B", weight: 0 },
  ]);
  rows = addOutcome(rows, 3);
  assert.equal(rows.length, 3);
  rows = addOutcome(rows, 3);
  assert.equal(rows.length, 3);
  rows = removeOutcome(rows, 2, 2);
  assert.equal(rows.length, 2);
  rows = removeOutcome(rows, 0, 2);
  assert.equal(rows.length, 2);
});

test("moveOutcome reorders without dropping rows", () => {
  const rows = parseOutcomeRows([
    { key: "a", label: "A", weight: 100 },
    { key: "b", label: "B", weight: 0 },
    { key: "c", label: "C", weight: 0 },
  ]);
  assert.deepEqual(moveOutcome(rows, 0, 1).map((r) => r.key), ["b", "a", "c"]);
  assert.deepEqual(moveOutcome(rows, 0, -1).map((r) => r.key), ["a", "b", "c"]);
});

test("resolveOutcome still reads the edited list as weighted config", () => {
  const rows = patchOutcome(
    parseOutcomeRows([
      { key: "win", label: "10% OFF", weight: 100 },
      { key: "lose", label: "Miss", weight: 0 },
    ]),
    0,
    { weight: 100 },
  );
  const result = resolveOutcome(
    { mode: "weighted", outcomes: rows.map((row) => ({ key: row.key, weight: row.weight })) },
    { seed: 1 },
  );
  assert.equal(result.outcomeKey, "win");
  assert.equal(result.result, "win");
});

test("winningOutcome and reward lookup read the heaviest slice", () => {
  const config = {
    slices: [
      { key: "s1", label: "BOGO", weight: 0 },
      { key: "s2", label: "20% OFF", weight: 100, rewardId: "20%" },
    ],
  };
  assert.equal(rowsFromGameConfig(config).length, 2);
  assert.equal(winningOutcome(config)?.label, "20% OFF");
  assert.equal(labelForOutcomeKey(config, "s2"), "20% OFF");
  assert.equal(rewardIdForOutcomeKey(config, "s2"), "20%");
});
