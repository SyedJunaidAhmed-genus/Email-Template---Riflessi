/* eslint-env node */
import assert from "node:assert/strict";
import { test } from "node:test";
import type { ElementNode, PopupDocument } from "@email-popup/schema";
import { starterPopupDocument } from "./editor-document.ts";
import {
  findInDocument,
  findParentInDocument,
  insertionIndexAlongAxis,
  isTextElement,
  layerRows,
  moveAmongSiblings,
  setElementContent,
  zoomFactor,
} from "./editor-tree.ts";

function rowDoc(): PopupDocument {
  const doc = starterPopupDocument("v1", "Classic");
  const kids: ElementNode[] = [
    { id: "a", type: "text", props: { content: "A" }, style: {} },
    { id: "b", type: "text", props: { content: "B" }, style: {} },
    { id: "c", type: "text", props: { content: "C" }, style: {} },
  ];
  return {
    ...doc,
    steps: [
      {
        ...doc.steps[0],
        content: { id: "row", type: "container", props: {}, style: {}, children: kids },
      },
    ],
  };
}

test("layer rows split shell from step content", () => {
  const doc = starterPopupDocument("v1", "Classic");
  const rows = layerRows(doc, "s_capture");
  assert.equal(rows.some((row) => row.region === "shell" && row.type === "placeholder"), true);
  assert.equal(rows.some((row) => row.region === "step" && row.type === "text"), true);
});

test("in-place text edits the element's content prop", () => {
  const doc = starterPopupDocument("v1", "Classic");
  const node = findInDocument(doc, "email_copy");
  assert.equal(isTextElement(node?.type || ""), true);
  const next = setElementContent(doc, "email_copy", "Hello");
  assert.equal(findInDocument(next, "email_copy")?.props.content, "Hello");
  assert.equal(findInDocument(doc, "email_copy")?.props.content, "Join the list");
});

test("moveAmongSiblings reorders inside the parent flex list", () => {
  const doc = rowDoc();
  assert.equal(findParentInDocument(doc, "c")?.index, 2);
  const moved = moveAmongSiblings(doc, "c", 0);
  assert.deepEqual(
    findInDocument(moved, "row")?.children?.map((child) => child.id),
    ["c", "a", "b"],
  );
  assert.deepEqual(
    findInDocument(doc, "row")?.children?.map((child) => child.id),
    ["a", "b", "c"],
  );
});

test("insertion index is the first box whose midpoint is past the pointer", () => {
  const boxes = [
    { id: "a", start: 0, size: 40 },
    { id: "b", start: 40, size: 40 },
  ];
  assert.equal(insertionIndexAlongAxis(boxes, 10), 0);
  assert.equal(insertionIndexAlongAxis(boxes, 50), 1);
  assert.equal(insertionIndexAlongAxis(boxes, 90), 2);
});

test("zoom fit never exceeds 100 percent", () => {
  assert.equal(zoomFactor("fit", 1.4), 1);
  assert.equal(zoomFactor("fit", 0.4), 0.4);
  assert.equal(zoomFactor("50", 1), 0.5);
  assert.equal(zoomFactor("150", 1), 1.5);
  assert.equal(zoomFactor("100", 0.2), 1);
});
