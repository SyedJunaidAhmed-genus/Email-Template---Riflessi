/* eslint-env node */
import assert from "node:assert/strict";
import { test } from "node:test";
import { bucket10000, fnv1a32 } from "./hash.ts";
import {
  assignHoldout,
  clampHoldoutPercent,
  decideHoldout,
  shouldRecordSession,
} from "./holdout.ts";

test("fnv1a32 is stable for the same string", () => {
  assert.equal(fnv1a32("vid:campaign"), fnv1a32("vid:campaign"));
  assert.notEqual(fnv1a32("vid:a"), fnv1a32("vid:b"));
  assert.equal(fnv1a32.toString().includes("Math.random"), false);
});

test("holdout uses a 0-9999 bucket and a percent threshold", () => {
  const bucket = bucket10000("visitor-1:campaign-1");
  assert.ok(bucket >= 0 && bucket < 10000);
  const inAt5 = assignHoldout({
    vid: "visitor-1",
    campaignId: "campaign-1",
    holdoutPercent: 5,
  });
  assert.equal(inAt5, bucket < 500);
  assert.equal(
    assignHoldout({ vid: "visitor-1", campaignId: "campaign-1", holdoutPercent: 0 }),
    false,
  );
  assert.equal(
    assignHoldout({ vid: "visitor-1", campaignId: "campaign-1", holdoutPercent: 50 }),
    bucket < 5000,
  );
});

test("existing sticky membership is never recomputed", () => {
  assert.equal(
    assignHoldout({
      vid: "x",
      campaignId: "y",
      holdoutPercent: 0,
      existing: true,
    }),
    true,
  );
  assert.equal(
    assignHoldout({
      vid: "x",
      campaignId: "y",
      holdoutPercent: 50,
      existing: false,
    }),
    false,
  );
});

test("holdout percent is clamped to 0-50 and defaults to 5", () => {
  assert.equal(clampHoldoutPercent(undefined), 5);
  assert.equal(clampHoldoutPercent(80), 50);
  assert.equal(clampHoldoutPercent(-3), 0);
});

test("decideHoldout records once then stays sticky with no second event", () => {
  const first = decideHoldout({
    vid: "visitor-1",
    campaignId: "campaign-1",
    holdoutPercent: 5,
    day: "2026-08-31",
  });
  assert.equal(typeof first.inHoldout, "boolean");
  assert.equal(first.event, first.inHoldout ? "holdout_session" : "exposed_session");
  assert.equal(first.patch.holdout, first.inHoldout);
  const second = decideHoldout({
    vid: "visitor-1",
    campaignId: "campaign-1",
    holdoutPercent: 50,
    existing: first.inHoldout,
    row: first.patch,
    day: "2026-08-31",
  });
  assert.equal(second.inHoldout, first.inHoldout);
  assert.equal(second.event, null);
});

test("session events fire at most once per day per arm", () => {
  assert.equal(
    shouldRecordSession({ row: undefined, inHoldout: true, day: "2026-08-31" }),
    true,
  );
  assert.equal(
    shouldRecordSession({
      row: { holdout: true, lastHoldoutSessionAt: "2026-08-31" },
      inHoldout: true,
      day: "2026-08-31",
    }),
    false,
  );
  assert.equal(
    shouldRecordSession({
      row: { holdout: true, lastHoldoutSessionAt: "2026-08-30" },
      inHoldout: true,
      day: "2026-08-31",
    }),
    true,
  );
  assert.equal(
    shouldRecordSession({
      row: { holdout: false, lastExposedSessionAt: "2026-08-31" },
      inHoldout: false,
      day: "2026-08-31",
    }),
    false,
  );
});
