/* eslint-env node */
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  easeOutCubic,
  sliceCentreDeg,
  sliceIndexForKey,
  targetRotationDeg,
} from "./spin-wheel-math.ts";

test("easeOutCubic starts at 0 and ends at 1", () => {
  assert.equal(easeOutCubic(0), 0);
  assert.equal(easeOutCubic(1), 1);
  assert.equal(easeOutCubic(0.5) > 0.5, true);
});

test("target rotation lands the winning slice on the pointer within jitter", () => {
  const count = 8;
  const index = 0;
  const { rotation, centre, jitter } = targetRotationDeg({
    sliceIndex: index,
    sliceCount: count,
    pointerPosition: "top",
    fullTurns: 5,
    jitterUnit: 0.5,
  });
  const landed = (centre + rotation) % 360;
  const pointer = 0;
  const delta = Math.abs(((landed - pointer + 180) % 360) - 180);
  assert.equal(delta <= Math.abs(jitter) + 0.0001, true);
  assert.equal(sliceCentreDeg(0, 8), 22.5);
  assert.equal(sliceIndexForKey([{ key: "win" }, { key: "s2" }], "s2"), 1);
});
