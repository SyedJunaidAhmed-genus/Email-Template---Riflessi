/* eslint-env node */
import assert from "node:assert/strict";
import { test } from "node:test";
import { DELAY_BUCKETS, assignedDelayBucket, applyAutoDelay, resolveShownDelay } from "./auto-delay.ts";

test("storefront delay assignment is one of the spec buckets", () => {
  assert.equal(DELAY_BUCKETS.includes(assignedDelayBucket("abc")), true);
  assert.equal(resolveShownDelay("abc", 8), 8);
  assert.equal(resolveShownDelay("abc", null), assignedDelayBucket("abc"));
  const triggers = applyAutoDelay([{ kind: "time_delay", seconds: 4, devices: "all" }], 11);
  assert.equal(triggers[0]?.kind === "time_delay" && triggers[0].seconds, 11);
});
