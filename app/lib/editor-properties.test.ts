/* eslint-env node */
import assert from "node:assert/strict";
import { test } from "node:test";
import { starterPopupDocument } from "./editor-document.ts";
import {
  countCssRules,
  documentAssetIds,
  patchProps,
  patchStyle,
  sectionCounts,
  styleRefOthers,
} from "./editor-properties.ts";
import { findInDocument, updateDocumentElement } from "./editor-tree.ts";

test("section counts ignore empty style and count set layout fields", () => {
  const doc = starterPopupDocument("v1", "Classic");
  const node = findInDocument(doc, "email_copy");
  assert.ok(node);
  assert.equal(sectionCounts(node).content, 1);
  const next = patchStyle(
    doc,
    "email_copy",
    { layout: { direction: "row", alignMain: "center", alignCross: "start", wrap: false, overflow: "visible" } },
    "all",
  );
  assert.equal(sectionCounts(findInDocument(next, "email_copy")!).layout, 5);
});

test("mobile scope writes style.responsive.mobile", () => {
  const doc = starterPopupDocument("v1", "Classic");
  const next = patchStyle(doc, "email_copy", { opacity: 0.5 }, "mobile");
  assert.equal(findInDocument(next, "email_copy")?.style.responsive?.mobile?.opacity, 0.5);
  assert.equal(findInDocument(next, "email_copy")?.style.opacity, undefined);
});

test("custom CSS rule count splits declarations", () => {
  assert.equal(countCssRules(""), 0);
  assert.equal(countCssRules("color: red; letter-spacing: 1px"), 2);
});

test("styleRef others is a live count excluding the selected node", () => {
  let doc = starterPopupDocument("v1", "Classic");
  doc = updateDocumentElement(doc, "email_copy", (node) => ({ ...node, styleRef: "body1" }));
  doc = updateDocumentElement(doc, "shell", (node) => ({ ...node, styleRef: "body1" }));
  assert.equal(styleRefOthers(doc, "body1", "email_copy"), 1);
  assert.equal(styleRefOthers(doc, "body1", "shell"), 1);
});

test("content props patch the selected element only", () => {
  const doc = starterPopupDocument("v1", "Classic");
  const next = patchProps(doc, "email_copy", "expressionsEnabled", true);
  assert.equal(findInDocument(next, "email_copy")?.props.expressionsEnabled, true);
  assert.equal(findInDocument(doc, "email_copy")?.props.expressionsEnabled, false);
});

test("documentAssetIds lists image sources already in the popup", () => {
  const doc = starterPopupDocument("v1", "Classic");
  const withImage = patchStyle(
    doc,
    "email_copy",
    { background: { kind: "image", assetId: "https://cdn.example/hero.png", fit: "cover", posX: 50, posY: 50 } },
    "all",
  );
  assert.deepEqual(documentAssetIds(withImage), ["https://cdn.example/hero.png"]);
});
