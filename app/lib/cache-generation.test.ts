/* eslint-env node */
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { cacheMayStore } from "./cache-generation.ts";

describe("production cache invalidation", () => {
  test("a read that started before uninstall does not repopulate the cache", () => {
    const readGeneration = 1;
    const afterUninstall = readGeneration + 1;
    assert.equal(cacheMayStore(readGeneration, afterUninstall), false);
  });

  test("a read that starts after invalidation may cache the fresh row", () => {
    assert.equal(cacheMayStore(4, 4), true);
  });

  test("an older generation never wins over a newer invalidation", () => {
    assert.equal(cacheMayStore(2, 5), false);
    assert.equal(cacheMayStore(5, 2), false);
  });
});
