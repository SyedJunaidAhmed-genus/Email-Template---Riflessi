/* eslint-env node */
import assert from "node:assert/strict";
import { test } from "node:test";
import { GAME_IDS } from "@email-popup/games";
import { starterPopupDocument } from "./editor-document.ts";
import {
  contentPropKeys,
  countCssRules,
  documentAssetIds,
  editorGameSelectOptions,
  patchProps,
  patchSharedStyle,
  patchStyle,
  replaceGameId,
  sectionCounts,
  sharedStyleOthers,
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

test("buttons expose the expressions toggle", () => {
  assert.ok(contentPropKeys("submit_button").includes("expressionsEnabled"));
  assert.ok(contentPropKeys("button").includes("expressionsEnabled"));
  assert.ok(contentPropKeys("plain_button").includes("expressionsEnabled"));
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

test("patchSharedStyle edits the theme token used by many elements", () => {
  const doc = starterPopupDocument("v1", "Classic");
  const next = patchSharedStyle(doc, "textStyles", "body", { size: 22 });
  assert.equal(next.theme.textStyles.body.size, 22);
  assert.equal(doc.theme.textStyles.body.size, 15);
});

test("sharedStyleOthers counts elements that resolve to the same named style", () => {
  let doc = starterPopupDocument("v1", "Classic");
  doc = updateDocumentElement(doc, "shell", (node) => ({ ...node, type: "text", props: { content: "x" }, styleRef: "body" }));
  assert.equal(sharedStyleOthers(doc, "textStyles", "body", "email_copy"), 1);
});

test("game config patches keep outcome list rows on the selected game", () => {
  const doc = starterPopupDocument("v1", "Classic");
  const withGame = updateDocumentElement(doc, "email_copy", (node) => ({
    ...node,
    type: "game",
    props: { gameId: "spin_wheel", config: { slices: [{ key: "win", label: "10% OFF", weight: 100 }] } },
  }));
  const next = patchProps(withGame, "email_copy", "config", {
    slices: [
      { key: "win", label: "10% OFF", weight: 100 },
      { key: "s2", label: "Free shipping", weight: 0 },
    ],
    buttonLabel: "SPIN TO WIN",
    spinDurationMs: 5000,
  });
  const config = findInDocument(next, "email_copy")?.props.config as {
    slices: Array<{ key: string }>;
    buttonLabel: string;
  };
  assert.equal(config.slices.length, 2);
  assert.equal(config.buttonLabel, "SPIN TO WIN");
});

test("game picker lists every launch game by merchant name", () => {
  const options = editorGameSelectOptions();
  assert.deepEqual(options.map((row) => row.value), [...GAME_IDS]);
  assert.equal(options[0]?.label, "Spin the Wheel");
  assert.ok(options.some((row) => row.value === "plinko" && row.label === "Plinko Drop"));
  assert.ok(editorGameSelectOptions("custom_game").some((row) => row.value === "custom_game"));
});

test("replacing the game loads that game's default config", () => {
  const doc = starterPopupDocument("v1", "Classic");
  const withGame = updateDocumentElement(doc, "email_copy", (node) => ({
    ...node,
    type: "game",
    props: { gameId: "spin_wheel", config: { slices: [{ key: "win", label: "10% OFF", weight: 100 }] } },
  }));
  const next = replaceGameId(withGame, "email_copy", "scratch_card");
  const node = findInDocument(next, "email_copy");
  assert.equal(node?.props.gameId, "scratch_card");
  const config = node?.props.config as { outcomes?: unknown[] };
  assert.ok(Array.isArray(config.outcomes));
  assert.equal(findInDocument(replaceGameId(withGame, "email_copy", "spin_wheel"), "email_copy")?.props.gameId, "spin_wheel");
});
