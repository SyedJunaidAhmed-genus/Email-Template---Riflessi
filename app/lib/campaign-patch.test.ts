/* eslint-env node */
import assert from "node:assert/strict";
import { test } from "node:test";
import { campaignUpdateFields } from "./campaign-patch.ts";

test("an empty trigger list is written so the last trigger can be removed", () => {
  const row = campaignUpdateFields({ triggers: [] });
  assert.deepEqual(row.triggers, []);
  assert.equal("triggers" in campaignUpdateFields({}), false);
});
