/* eslint-env node */
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  campaignTriggers,
  cartMeets,
  defaultTrigger,
  deviceMatches,
  parseTrigger,
  parseTriggers,
  selectorIsSafe,
  TRIGGER_KINDS,
} from "./triggers.ts";

test("every 12.1 kind parses and unknown kinds are dropped", () => {
  assert.equal(TRIGGER_KINDS.length, 10);
  for (const kind of TRIGGER_KINDS) {
    const parsed = parseTrigger(defaultTrigger(kind));
    assert.equal(parsed?.kind, kind);
  }
  assert.equal(parseTrigger({ kind: "smart_ai" }), null);
  assert.equal(parseTriggers([{ kind: "time_delay", seconds: 6, devices: "all" }, { kind: "nope" }]).length, 1);
});

test("exit intent is desktop-only and fast scroll up is mobile-only", () => {
  const exit = parseTrigger({ kind: "exit_intent", devices: "all" });
  assert.equal(exit?.kind, "exit_intent");
  if (exit?.kind === "exit_intent") assert.equal(exit.devices, "desktop");
  const up = parseTrigger({ kind: "fast_scroll_up", devices: "all", minVelocity: 900 });
  if (up?.kind === "fast_scroll_up") assert.equal(up.devices, "mobile");
  assert.equal(deviceMatches("desktop", "mobile"), false);
  assert.equal(deviceMatches("all", "mobile"), true);
});

test("legacy delay/exit/scroll become the spec trigger list when the column is empty", () => {
  assert.deepEqual(
    campaignTriggers({ config: { trigger: { type: "delay", delayMs: 4000, scrollPercent: 40 } } }),
    [{ kind: "time_delay", seconds: 4, devices: "all" }],
  );
  const fromColumn = campaignTriggers({
    triggers: [{ kind: "add_to_cart", devices: "all" }],
    config: { trigger: { type: "delay", delayMs: 4000 } },
  });
  assert.equal(fromColumn[0]?.kind, "add_to_cart");
  assert.deepEqual(campaignTriggers({ triggers: [], config: { trigger: { type: "delay", delayMs: 4000 } } }), []);
});

test("element click selectors that match too many nodes are rejected", () => {
  const root = {
    querySelectorAll(selector: string) {
      return { length: selector === "*" ? 200 : 2 };
    },
  };
  assert.equal(selectorIsSafe(root as unknown as ParentNode, "*"), false);
  assert.equal(selectorIsSafe(root as unknown as ParentNode, ".add"), true);
  assert.equal(selectorIsSafe(root as unknown as ParentNode, ""), false);
});

test("cart value comparators", () => {
  assert.equal(cartMeets(50, { kind: "cart_value", comparator: "gte", amount: 50, devices: "all" }), true);
  assert.equal(cartMeets(49, { kind: "cart_value", comparator: "gte", amount: 50, devices: "all" }), false);
  assert.equal(cartMeets(10, { kind: "cart_value", comparator: "lte", amount: 20, devices: "all" }), true);
});
