/* eslint-env node */
import assert from "node:assert/strict";
import { test } from "node:test";
import { starterPopupDocument } from "./editor-document.ts";
import { primaryGameIdFromDocument } from "./primary-game.ts";
import { skeletonDocument } from "./skeletons.ts";

test("primaryGameIdFromDocument reads the first game step without parsing JSON at report time", () => {
  const doc = skeletonDocument("game_email", "v1", "Game");
  assert.equal(primaryGameIdFromDocument(doc), "spin_wheel");
  const empty = starterPopupDocument("v2", "Empty");
  assert.equal(primaryGameIdFromDocument(empty), null);
});
