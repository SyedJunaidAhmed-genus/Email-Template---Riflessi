/* eslint-env node */
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  flowBoardSize,
  flowColumnSize,
  flowFitScale,
  flowViewports,
} from "./editor-flow.ts";

test("flow board lays steps left to right, not one step only", () => {
  const viewports = flowViewports("mobile");
  const one = flowBoardSize({ stepCount: 1, viewports, gap: 32, pad: 24 });
  const four = flowBoardSize({ stepCount: 4, viewports, gap: 32, pad: 24 });
  assert.equal(viewports.join(), "mobile");
  assert.ok(four.width > one.width);
  assert.equal(four.height, one.height);
});

test("both devices stack in one column so the flow axis stays step order", () => {
  const both = flowColumnSize(flowViewports("both"), 16);
  const mobile = flowColumnSize(flowViewports("mobile"), 16);
  assert.equal(both.width, 1280);
  assert.ok(both.height > mobile.height);
});

test("fit zoom shrinks so every step can sit on the board", () => {
  const scale = flowFitScale({
    canvasWidth: 800,
    canvasHeight: 600,
    stepCount: 5,
    viewports: flowViewports("mobile"),
    gap: 32,
    pad: 24,
  });
  assert.ok(scale < 1);
  assert.ok(scale >= 0.2);
});
