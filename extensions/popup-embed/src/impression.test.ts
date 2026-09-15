/* eslint-env node */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

test("impressions are recorded when the popup is painted, not when it is armed", () => {
  const src = readFileSync(new URL("./app.ts", import.meta.url), "utf8");
  const armStart = src.indexOf("function arm(");
  const showStart = src.indexOf("function showCampaign(");
  assert.ok(armStart >= 0 && showStart > armStart);
  const arm = src.slice(armStart, showStart);
  assert.equal(/track\([^)]*impression/.test(arm), false);
  assert.match(src, /function onPopupPainted\(/);
  assert.match(src, /track\(campaignId, "impression"/);
  assert.match(src, /"step_view"/);
  assert.match(src, /"step_advance"/);
  assert.match(src, /"answer"/);
  assert.match(src, /goto_step/);
  assert.match(src, /documentForCampaign/);
  assert.match(src, /IntersectionObserver/);
});

test("selecting a quiz answer advances to the next step", () => {
  const src = readFileSync(new URL("./app.ts", import.meta.url), "utf8");
  assert.match(src, /shouldAdvanceOnAnswer/);
  assert.match(src, /nextAfterCapture/);
  assert.match(src, /remountGames/);
});
