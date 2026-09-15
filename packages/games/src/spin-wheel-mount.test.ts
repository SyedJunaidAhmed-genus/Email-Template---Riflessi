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
  const labels = [...host.querySelectorAll("svg text")];
  assert.equal(labels.length, 8);
  assert.ok(labels.every((node) => (node.getAttribute("transform") || "").includes("rotate(")));
  assert.ok(
    labels.every((node) => {
      const match = /rotate\(([-\d.]+)/.exec(node.getAttribute("transform") || "");
      return match ? Math.abs(Number(match[1])) <= 90 : false;
    }),
  );
  assert.equal(host.querySelector("[data-ep-wheel-hub]") != null, true);
  assert.equal(host.querySelector("svg")?.getAttribute("font-size"), "3.4");
  assert.ok(
    labels.every((node) => {
      const style = (node as { style?: { fontSize?: string }; getAttribute: (name: string) => string | null })
        .style?.fontSize || node.getAttribute("style") || "";
      return /[\d.]+px/.test(style);
    }),
  );
  const slices = [...host.querySelectorAll("svg path")];
  assert.equal(slices.length, 8);
  assert.ok(slices.every((node) => node.getAttribute("stroke")));
  assert.ok(slices.some((node) => node.getAttribute("fill-opacity") === "0.12"));
  assert.equal(labels.some((node) => node.textContent === "Free shipping"), true);
  assert.equal(labels.some((node) => node.textContent === "10% OFF"), true);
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
