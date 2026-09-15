/* eslint-env node */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { starterPopupDocument } from "./editor-document.ts";
import { editorPersistPlan, editorWorkingDocument, describeDocumentChange } from "./editor-persist.ts";

test("save and restore never write the live document or bust cache", () => {
  for (const intent of ["autosave", "restore"] as const) {
    assert.deepEqual(editorPersistPlan(intent), {
      writeRevision: true,
      writeLive: false,
      bustCache: false,
    });
  }
});

test("publish writes live and busts the campaigns cache", () => {
  assert.deepEqual(editorPersistPlan("publish"), {
    writeRevision: true,
    writeLive: true,
    bustCache: true,
  });
});

test("the editor opens the latest revision, not the live document", () => {
  const live = starterPopupDocument("v1", "Live");
  const draft = starterPopupDocument("v1", "Draft");
  draft.steps[0] = { ...draft.steps[0], name: "Phone" };
  assert.equal(editorWorkingDocument(live, draft).steps[0].name, "Phone");
  assert.equal(editorWorkingDocument(live, null).steps[0].name, "Email");
  assert.equal(live.steps[0].name, "Email");
});

test("version history captions say what changed", () => {
  const before = starterPopupDocument("v1", "Classic");
  const colors = structuredClone(before);
  colors.theme.colors.accent = "#C45C26";
  assert.equal(describeDocumentChange(before, colors), "Updated colors");
  const copy = structuredClone(before);
  copy.steps[0] = { ...copy.steps[0], name: "Welcome" };
  assert.equal(describeDocumentChange(before, copy), "Renamed a step");
  const named = { ...before, name: "Summer sale" };
  assert.equal(describeDocumentChange(before, named), "Renamed popup");
});

test("the editor writes a revision only when Save is pressed", () => {
  const workspace = readFileSync(new URL("../components/editor-workspace.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(workspace, /skipAutosave/);
  assert.doesNotMatch(workspace, /setTimeout\(\(\) => \{\s*fetcher\.submit/);
  assert.match(workspace, /Unsaved changes/);
  assert.match(workspace, /submitSave/);
});

