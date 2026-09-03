/* eslint-env node */
import assert from "node:assert/strict";
import { test } from "node:test";
import { parseHTML } from "linkedom";
import { DEFAULT_THEME_TOKENS } from "@email-popup/schema";
import { spinWheel } from "./spin-wheel.ts";

function page() {
  const { window, document } = parseHTML("<html><body><div id='host'></div></body></html>");
  Object.assign(globalThis, {
    document,
    window,
    HTMLElement: window.HTMLElement,
    performance: { now: () => Date.now() },
    requestAnimationFrame: (fn: (t: number) => void) => window.setTimeout(() => fn(Date.now()), 16) as unknown as number,
    cancelAnimationFrame: (id: number) => window.clearTimeout(id),
  });
  return { document, window, host: document.getElementById("host") as HTMLElement };
}

test("spin button is a real button and reduced motion completes with aria-live", async () => {
  const { host } = page();
  const events: Array<{ type: string; outcomeKey?: string }> = [];
  const instance = spinWheel.mount({
    root: host,
    config: { ...spinWheel.defaultConfig, seed: 1, spinDurationMs: 2000, settleDelayMs: 0 },
    theme: DEFAULT_THEME_TOKENS,
    prefersReducedMotion: true,
    isMobile: true,
    emit: (event) => events.push(event),
    t: (key) => key,
  });
  const button = host.querySelector("button") as HTMLButtonElement;
  assert.equal(button.type, "button");
  assert.match(button.style.minHeight || button.getAttribute("style") || "", /44px/);
  assert.equal(host.querySelector("[aria-live='polite']") != null, true);
  assert.equal(host.querySelector("svg") != null, true);
  button.click();
  assert.equal(events.some((event) => event.type === "start"), true);
  await new Promise((resolve) => setTimeout(resolve, 250));
  const done = events.find((event) => event.type === "complete");
  assert.ok(done);
  assert.equal(done.outcomeKey, "win");
  assert.match(host.querySelector("[aria-live='polite']")?.textContent || "", /10% OFF/);
  instance.destroy();
  assert.equal(host.childNodes.length, 0);
});
