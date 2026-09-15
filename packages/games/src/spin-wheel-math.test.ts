/* eslint-env node */
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  easeOutCubic,
  sliceCentreDeg,
  sliceIndexForKey,
  sliceLabelPose,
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

test("slice labels sit in the wedge and stay upright", () => {
  const top = sliceLabelPose(0, 8);
  assert.equal(Math.abs(top.rotate) <= 90, true);
  assert.ok(Math.abs(top.rotate - 22.5) < 0.01);
  const left = sliceLabelPose(5, 8);
  assert.equal(Math.abs(left.rotate) <= 90, true);
  assert.equal(left.x < 50, true);
  const around = Array.from({ length: 8 }, (_, index) => sliceLabelPose(index, 8));
  assert.ok(around.every((pose) => Math.abs(pose.rotate) <= 90));
});
