/* eslint-env node */
import assert from "node:assert/strict";
import { test } from "node:test";
import { parseCampaignListPage } from "./campaigns.ts";

test("campaign list pages start at 1", () => {
  assert.equal(parseCampaignListPage(null), 1);
  assert.equal(parseCampaignListPage(""), 1);
  assert.equal(parseCampaignListPage("0"), 1);
  assert.equal(parseCampaignListPage("-3"), 1);
  assert.equal(parseCampaignListPage("nope"), 1);
  assert.equal(parseCampaignListPage("2"), 2);
  assert.equal(parseCampaignListPage("2.9"), 2);
});
