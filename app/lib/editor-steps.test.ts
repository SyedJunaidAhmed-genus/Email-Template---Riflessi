/* eslint-env node */
import assert from "node:assert/strict";
import { test } from "node:test";
import { validatePopupDocument } from "@email-popup/schema";
import { starterPopupDocument } from "./editor-document.ts";
import {
  addStep,
  deleteStep,
  duplicateStep,
  makeStepId,
  moveStep,
  moveStepBy,
  renameStep,
  STEP_TYPES,
} from "./editor-steps.ts";

test("adding a step appends a new id and does not rewrite existing ids", () => {
  const doc = starterPopupDocument("v1", "Classic");
  const next = addStep(doc, "capture_phone");
  assert.equal(doc.steps.length, 1);
  assert.equal(doc.steps[0].id, "s_capture");
  assert.equal(next.steps.length, 2);
  assert.equal(next.steps[0].id, "s_capture");
  assert.equal(next.steps[1].id, "s_phone");
  assert.equal(next.steps[1].type, "capture_phone");
  assert.equal(next.steps[1].name, "Phone");
  assert.equal(validatePopupDocument(next).ok, true);
});

test("duplicate keeps the original id and mints a new one", () => {
  const doc = addStep(starterPopupDocument("v1", "Classic"), "game");
  const next = duplicateStep(doc, "s_game");
  assert.equal(next.steps.map((step) => step.id).join(","), "s_capture,s_game,s_game_2");
  assert.notEqual(next.steps[1].content.id, next.steps[2].content.id);
  assert.equal(validatePopupDocument(next).ok, true);
});

test("reorder moves ids with the step and never renumbers them", () => {
  let doc = addStep(starterPopupDocument("v1", "Classic"), "game");
  doc = addStep(doc, "message");
  const ids = doc.steps.map((step) => step.id);
  assert.deepEqual(ids, ["s_capture", "s_game", "s_message"]);
  const next = moveStep(doc, "s_message", 0);
  assert.deepEqual(
    next.steps.map((step) => step.id),
    ["s_message", "s_capture", "s_game"],
  );
  assert.equal(next.steps.find((step) => step.id === "s_capture")?.name, "Email");
});

test("move left and right stay in bounds", () => {
  let doc = addStep(starterPopupDocument("v1", "Classic"), "game");
  const leftEdge = moveStepBy(doc, "s_capture", "left");
  assert.equal(leftEdge, doc);
  const right = moveStepBy(doc, "s_capture", "right");
  assert.deepEqual(
    right.steps.map((step) => step.id),
    ["s_game", "s_capture"],
  );
  const rightEdge = moveStepBy(right, "s_capture", "right");
  assert.equal(rightEdge, right);
});

test("delete refuses the last remaining step", () => {
  const doc = starterPopupDocument("v1", "Classic");
  assert.equal(deleteStep(doc, "s_capture"), doc);
  const two = addStep(doc, "message");
  const next = deleteStep(two, "s_capture");
  assert.equal(next.steps.length, 1);
  assert.equal(next.steps[0].id, "s_message");
});

test("rename writes the merchant-facing name only", () => {
  const next = renameStep(starterPopupDocument("v1", "Classic"), "s_capture", "  3 Email  ");
  assert.equal(next.steps[0].id, "s_capture");
  assert.equal(next.steps[0].name, "3 Email");
});

test("makeStepId never collides with existing analytics keys", () => {
  const doc = starterPopupDocument("v1", "Classic");
  assert.equal(makeStepId(doc, "capture_email"), "s_capture_2");
});

test("every picker type produces a valid document", () => {
  let doc = starterPopupDocument("v1", "Classic");
  for (const item of STEP_TYPES) {
    if (item.type === "capture_email") continue;
    doc = addStep(doc, item.type);
  }
  const parsed = validatePopupDocument(doc);
  assert.equal(parsed.ok, true, parsed.ok ? "" : parsed.errors.join("; "));
  assert.equal(doc.steps.length, STEP_TYPES.length);
});
