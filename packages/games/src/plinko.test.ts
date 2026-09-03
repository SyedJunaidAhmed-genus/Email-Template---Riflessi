/* eslint-env node */
import assert from "node:assert/strict";
import { test } from "node:test";
import { parseHTML } from "linkedom";
import { DEFAULT_THEME_TOKENS } from "@email-popup/schema";
import { bucketFromColumn, columnForBucket, scriptedSteps } from "./plinko-math.ts";
import { loadRegisteredGame } from "./registry.ts";
import { plinko } from "./plinko.ts";

function page() {
  const { window, document } = parseHTML("<html><body><div id='host'></div></body></html>");
  Object.assign(globalThis, {
    document,
    window,
    HTMLElement: window.HTMLElement,
    requestAnimationFrame: (cb: FrameRequestCallback) => window.setTimeout(() => cb(0), 0),
    cancelAnimationFrame: (id: number) => window.clearTimeout(id),
    performance: { now: () => 0 },
  });
  return document.getElementById("host") as HTMLElement;
}

test("scripted path is L/R steps that land in the winning bucket", () => {
  assert.equal(columnForBucket(9, 5, 0), 0);
  assert.equal(columnForBucket(9, 5, 4), 9);
  assert.equal(bucketFromColumn(9, 5, 0), 0);
  assert.equal(bucketFromColumn(9, 5, 9), 4);
  const steps = scriptedSteps(9, 5, 4, 3);
  assert.equal(steps.length, 9);
  assert.equal(steps.filter((step) => step === "R").length, 9);
  const weave = scriptedSteps(9, 5, 2, 11);
  assert.equal(weave.filter((step) => step === "R").length, columnForBucket(9, 5, 2));
});

test("plinko is a registry line with five buckets and a drop button", async () => {
  const mod = await loadRegisteredGame("plinko");
  assert.equal(mod?.id, "plinko");
  assert.equal(plinko.defaultConfig.rows, 9);
  assert.equal(plinko.defaultConfig.dropDurationMs, 4000);
  assert.equal(plinko.defaultConfig.buckets.length, 5);
  assert.equal(plinko.defaultConfig.buckets[0]?.weight, 100);
});

test("dropping completes through a real button and aria-live", () => {
  const host = page();
  const events: Array<{ type: string; outcomeKey?: string }> = [];
  const instance = plinko.mount({
    root: host,
    config: { ...plinko.defaultConfig, seed: 1 },
    theme: DEFAULT_THEME_TOKENS,
    prefersReducedMotion: true,
    isMobile: true,
    emit: (event) => events.push(event),
    t: (key) => key,
  });
  const button = host.querySelector("button");
  assert.equal(button?.type, "button");
  assert.equal(button?.textContent, "Tap to drop");
  button?.click();
  assert.equal(events.some((event) => event.type === "start"), true);
  assert.equal(events.find((event) => event.type === "complete")?.outcomeKey, "win");
  assert.match(host.querySelector("[aria-live='polite']")?.textContent || "", /10% OFF/);
  instance.destroy();
  assert.equal(host.childNodes.length, 0);
});
