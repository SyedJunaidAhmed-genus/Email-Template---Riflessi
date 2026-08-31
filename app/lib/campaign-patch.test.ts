/* eslint-env node */
import assert from "node:assert/strict";
import { test } from "node:test";
import { campaignUpdateFields } from "./campaign-patch.ts";

test("an empty trigger list is written so the last trigger can be removed", () => {
  const row = campaignUpdateFields({ triggers: [] });
  assert.deepEqual(row.triggers, []);
  assert.equal("triggers" in campaignUpdateFields({}), false);
});

test("targeting is written even when there are no rules", () => {
  const row = campaignUpdateFields({ targeting: { op: "and", all: [] } });
  assert.deepEqual(row.targeting, { op: "and", all: [] });
});
