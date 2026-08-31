/* eslint-env node */
import assert from "node:assert/strict";
import { test } from "node:test";
import { eligibilityAllowsLaunch } from "./eligibility.ts";

test("missing payload does not launch", () => {
  assert.equal(eligibilityAllowsLaunch(null), false);
  assert.equal(eligibilityAllowsLaunch(undefined), false);
  assert.equal(eligibilityAllowsLaunch({}), false);
});

test("enabled false does not launch even with campaigns", () => {
  assert.equal(
    eligibilityAllowsLaunch({ enabled: false, campaigns: [{ id: "c1" }] }),
    false,
  );
});

test("enabled omitted is fail-closed", () => {
  assert.equal(eligibilityAllowsLaunch({ campaigns: [{ id: "c1" }] }), false);
});

test("enabled true with no campaigns does not launch", () => {
  assert.equal(eligibilityAllowsLaunch({ enabled: true, campaigns: [] }), false);
});

test("enabled true with campaigns launches", () => {
  assert.equal(eligibilityAllowsLaunch({ enabled: true, campaigns: [{ id: "c1" }] }), true);
});
