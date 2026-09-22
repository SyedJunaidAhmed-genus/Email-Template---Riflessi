/* eslint-env node */
import assert from "node:assert/strict";
import { test } from "node:test";
import { validatePopupDocument, type ElementNode, type PopupDocument } from "@email-popup/schema";
import { starterPopupDocument } from "./editor-document.ts";
import {
  duplicateElement,
  defaultElement,
  findInDocument,
  findParentInDocument,
  insertElement,
  INSERT_GROUPS,
  insertionIndexAlongAxis,
  isTextElement,
  layerRows,
  moveAmongSiblings,
  moveTo,
  removeElement,
  setElementContent,
  toggleHidden,
  wrapInContainer,
  zoomFactor,
  zoomLabel,
  zoomStep,
} from "./editor-tree.ts";

function rowDoc(): PopupDocument {
  const doc = starterPopupDocument("v1", "Classic");
  const kids: ElementNode[] = [
    { id: "a", type: "text", props: { content: "A", expressionsEnabled: false }, style: {} },
    { id: "b", type: "text", props: { content: "B", expressionsEnabled: false }, style: {} },
    { id: "c", type: "text", props: { content: "C", expressionsEnabled: false }, style: {} },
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

test("in-place button edits write label, not content", () => {
  const doc = starterPopupDocument("v1", "Classic");
  const withButton: PopupDocument = {
    ...doc,
    steps: [
      {
        ...doc.steps[0],
        content: {
          id: "cta",
          type: "button",
          props: { label: "Sign up" },
          style: {},
        },
      },
    ],
  };
  assert.equal(isTextElement("button"), true);
  const next = setElementContent(withButton, "cta", "Join now");
  assert.equal(findInDocument(next, "cta")?.props.label, "Join now");
  assert.equal(findInDocument(next, "cta")?.props.content, undefined);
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

test("zoom steps walk the scale and clamp at both ends", () => {
  assert.equal(zoomStep("fit", -1), "fit");
  assert.equal(zoomStep("fit", 1), "50");
  assert.equal(zoomStep("50", 1), "100");
  assert.equal(zoomStep("150", 1), "150");
  assert.equal(zoomStep("100", -1), "50");
  assert.equal(zoomLabel("fit"), "Fit");
  assert.equal(zoomLabel("150"), "150%");
});

test("duplicate clones a node with new ids as the next sibling", () => {
  const doc = rowDoc();
  let n = 0;
  const next = duplicateElement(doc, "a", () => `x${++n}`);
  assert.deepEqual(
    findInDocument(next, "row")?.children?.map((child) => child.id),
    ["a", "x1", "b", "c"],
  );
  assert.equal(findInDocument(next, "x1")?.props.content, "A");
});

test("wrap in container replaces the node with a box parent", () => {
  const doc = rowDoc();
  const next = wrapInContainer(doc, "b", () => "box1");
  const row = findInDocument(next, "row");
  assert.deepEqual(row?.children?.map((child) => child.id), ["a", "box1", "c"]);
  assert.deepEqual(findInDocument(next, "box1")?.children?.map((child) => child.id), ["b"]);
});

test("delete refuses shell and placeholder, and removes a sibling", () => {
  const doc = rowDoc();
  assert.equal(removeElement(doc, "shell").shell.id, "shell");
  assert.equal(findInDocument(removeElement(doc, "ph"), "ph")?.type, "placeholder");
  assert.deepEqual(
    findInDocument(removeElement(doc, "b"), "row")?.children?.map((child) => child.id),
    ["a", "c"],
  );
});

test("moveTo reparents and refuses a drop into the dragged subtree", () => {
  const doc = wrapInContainer(rowDoc(), "a", () => "box1");
  const nested = moveTo(doc, "b", "box1", 1);
  assert.equal(findParentInDocument(nested, "b")?.parent.id, "box1");
  const blocked = moveTo(nested, "box1", "b", 0);
  assert.equal(findParentInDocument(blocked, "box1")?.parent.id, "row");
});

test("hide on mobile toggles visibility.mobile", () => {
  const doc = rowDoc();
  const hidden = toggleHidden(doc, "a", "mobile");
  assert.equal(findInDocument(hidden, "a")?.visibility?.mobile, false);
  assert.equal(findInDocument(toggleHidden(hidden, "a", "mobile"), "a")?.visibility?.mobile, true);
});

test("defaultElement inserts a valid node of each catalog type", () => {
  let doc = rowDoc();
  let n = 0;
  for (const group of INSERT_GROUPS) {
    for (const item of group.items) {
      const expectedId = `${item.type}_${n + 1}`;
      const next = insertElement(doc, "row", item.type, () => `${item.type}_${++n}`);
      const parsed = validatePopupDocument(next);
      assert.equal(parsed.ok, true, parsed.ok ? "" : parsed.errors.join("; "));
      assert.equal(findInDocument(next, expectedId)?.type, item.type);
      doc = next;
    }
  }
  assert.equal(defaultElement("container", "box").name, "box");
});
