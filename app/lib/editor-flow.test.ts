/* eslint-env node */
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  cameraTransform,
  canvasPointerIntent,
  flowBoardSize,
  flowColumnSize,
  flowFitScale,
  flowViewports,
  iframeLocalPoint,
  moveCamera,
  toggleFlowFrame,
  wheelCamera,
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

test("grab-pan moves the board with the pointer in any direction", () => {
  const next = moveCamera({ x: 200, y: 80 }, 40, -10);
  assert.equal(next.x, 240);
  assert.equal(next.y, 70);
  const back = moveCamera({ x: 0, y: 0 }, -30, 15);
  assert.equal(back.x, -30);
  assert.equal(back.y, 15);
  assert.match(cameraTransform(next), /translate\(240px, 70px\)/);
});

test("wheel pans both axes; Shift+wheel pans horizontally", () => {
  const both = wheelCamera({ x: 10, y: 10 }, 5, 20, false);
  assert.equal(both.x, 5);
  assert.equal(both.y, -10);
  const shift = wheelCamera({ x: 10, y: 10 }, 0, 20, true);
  assert.equal(shift.x, -10);
  assert.equal(shift.y, 10);
});

test("empty canvas and empty iframe pan; widgets and popup elements stay clickable", () => {
  assert.equal(
    canvasPointerIntent({ button: 0, spaceDown: false, iframeElementId: null, hostInteractive: false }),
    "pan",
  );
  assert.equal(
    canvasPointerIntent({ button: 0, spaceDown: false, iframeElementId: "btn-1", hostInteractive: false }),
    "interact",
  );
  assert.equal(
    canvasPointerIntent({ button: 0, spaceDown: false, iframeElementId: null, hostInteractive: true }),
    "interact",
  );
  assert.equal(
    canvasPointerIntent({ button: 0, spaceDown: true, iframeElementId: "btn-1", hostInteractive: true }),
    "pan",
  );
  assert.equal(
    canvasPointerIntent({ button: 1, spaceDown: false, iframeElementId: "btn-1", hostInteractive: true }),
    "pan",
  );
});

test("iframe local point undoes CSS scale on the frame", () => {
  const point = iframeLocalPoint(150, 80, { left: 100, top: 50, width: 195, height: 422 }, 390, 844);
  assert.equal(point.x, 100);
  assert.equal(point.y, 60);
});

test("device toggles never leave the board with no frame", () => {
  assert.equal(toggleFlowFrame("both", "desktop"), "mobile");
  assert.equal(toggleFlowFrame("both", "mobile"), "desktop");
  assert.equal(toggleFlowFrame("mobile", "desktop"), "both");
  assert.equal(toggleFlowFrame("mobile", "mobile"), "mobile");
  assert.equal(toggleFlowFrame("desktop", "desktop"), "desktop");
});
