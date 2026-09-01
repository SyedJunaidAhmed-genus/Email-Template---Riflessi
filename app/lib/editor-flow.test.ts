/* eslint-env node */
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  flowBoardSize,
  flowColumnSize,
  flowFitScale,
  flowViewports,
  panScrollByGrab,
  panScrollByWheel,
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

test("grab-pan moves the board with the pointer, not via a scrollbar click", () => {
  const next = panScrollByGrab({ left: 200, top: 80 }, 40, -10);
  assert.equal(next.left, 160);
  assert.equal(next.top, 90);
});

test("wheel pans both axes; Shift+wheel pans horizontally", () => {
  const both = panScrollByWheel({ left: 10, top: 10 }, 5, 20, false);
  assert.equal(both.left, 15);
  assert.equal(both.top, 30);
  const shift = panScrollByWheel({ left: 10, top: 10 }, 0, 20, true);
  assert.equal(shift.left, 30);
  assert.equal(shift.top, 10);
});
