/* eslint-env node */
import assert from "node:assert/strict";
import { test } from "node:test";
import { validatePopupDocument } from "@email-popup/schema";
import { SKELETON_IDS, skeletonDocument, skeletonMeta } from "./skeletons.ts";

function walk(
  node: { type: string; children?: unknown[]; props?: Record<string, unknown>; actions?: Array<{ kind: string }> },
  types: string[],
  buttons: Array<{ kind: string }[]>,
) {
  types.push(node.type);
  if (node.type === "plain_button") buttons.push(node.actions ?? []);
  for (const child of node.children ?? []) {
    walk(
      child as { type: string; children?: unknown[]; props?: Record<string, unknown>; actions?: Array<{ kind: string }> },
      types,
      buttons,
    );
  }
}

test("six skeletons validate and keep phone after email", () => {
  assert.equal(SKELETON_IDS.length, 6);
  for (const id of SKELETON_IDS) {
    const doc = skeletonDocument(id, "doc", skeletonMeta(id)?.name || id);
    const result = validatePopupDocument(doc);
    assert.equal(result.ok, true, `${id}: ${result.ok ? "" : result.errors.join("; ")}`);
    assert.equal(doc.settings.closeButton.delayMs, 0);
    const types = doc.steps.map((step) => step.type);
    const emailAt = types.indexOf("capture_email");
    const phoneAt = types.indexOf("capture_phone");
    if (phoneAt >= 0) {
      assert.ok(emailAt >= 0 && emailAt < phoneAt, `${id} phone must follow email`);
    }
    const all: string[] = [];
    const buttons: Array<{ kind: string }[]> = [];
    for (const step of doc.steps) walk(step.content, all, buttons);
    assert.ok(all.includes("plain_button"), `${id} needs a visible No thanks`);
    assert.ok(buttons.length > 0 && buttons.every((actions) => actions.some((action) => action.kind === "close")), `${id} No thanks must close`);
    if (phoneAt >= 0) assert.ok(all.includes("consent_block"), `${id} phone needs SMS consent`);
  }
});

test("exit_offer is exit intent; SMS skeletons collect SMS", () => {
  assert.equal(skeletonMeta("exit_offer")?.triggers[0]?.kind, "exit_intent");
  assert.equal(skeletonMeta("email_sms")?.collectSms, true);
  assert.equal(skeletonMeta("plain_email")?.collectSms, false);
});
