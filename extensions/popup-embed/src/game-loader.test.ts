/* eslint-env node */
import assert from "node:assert/strict";
import { test } from "node:test";
import { gameChunkSrc } from "../../../packages/games/src/ids.ts";
import { loadGameModule } from "./game-loader.ts";

test("loadGameModule rejects unknown ids without injecting a script", async () => {
  const created: string[] = [];
  const head = {
    appendChild(node: { src?: string }) {
      created.push(String(node.src || ""));
    },
  };
  (globalThis as { document?: unknown; window?: unknown }).document = {
    createElement() {
      return { async: false, src: "", onload: null, onerror: null };
    },
    head,
  };
  (globalThis as { window?: unknown }).window = globalThis;
  const mod = await loadGameModule("nope", "https://cdn.example/app.js");
  assert.equal(mod, null);
  assert.deepEqual(created, []);
});

test("gameChunkSrc keeps the app.js cache query", () => {
  assert.equal(
    gameChunkSrc("https://cdn.shopify.com/ext/app.js?123", "spin_wheel"),
    "https://cdn.shopify.com/ext/ep-game-spin_wheel.js?123",
  );
});
