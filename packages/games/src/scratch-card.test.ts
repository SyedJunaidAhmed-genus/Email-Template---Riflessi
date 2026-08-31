/* eslint-env node */
import assert from "node:assert/strict";
import { test } from "node:test";
import { parseHTML } from "linkedom";
import { DEFAULT_THEME_TOKENS } from "@email-popup/schema";
import { loadRegisteredGame } from "./registry.ts";
import { clearedPercent } from "./scratch-card-math.ts";
import { scratchCard } from "./scratch-card.ts";

function stubCanvas(document: Document) {
  const create = document.createElement.bind(document);
  document.createElement = ((tag: string, options?: ElementCreationOptions) => {
    const node = create(tag, options);
    if (tag === "canvas") {
      const foil = {
        fillRect() {},
        fill() {},
        stroke() {},
        beginPath() {},
        moveTo() {},
        lineTo() {},
        arc() {},
        save() {},
        restore() {},
        drawImage() {},
        getImageData() {
          return { data: new Uint8ClampedArray(64) };
        },
        globalCompositeOperation: "source-over",
        lineCap: "butt",
        lineJoin: "miter",
        lineWidth: 1,
        fillStyle: "",
        strokeStyle: "",
      };
      (node as HTMLCanvasElement).getContext = () => foil as unknown as CanvasRenderingContext2D;
    }
    return node;
  }) as typeof document.createElement;
}

function page() {
  const { window, document } = parseHTML("<html><body><div id='host'></div></body></html>");
  stubCanvas(document as unknown as Document);
  Object.assign(globalThis, { document, window, HTMLElement: window.HTMLElement });
  return document.getElementById("host") as HTMLElement;
}

test("clearedPercent uses a downsampled alpha walk", () => {
  const opaque = new Uint8ClampedArray([0, 0, 0, 255, 0, 0, 0, 255, 0, 0, 0, 255, 0, 0, 0, 255]);
  assert.equal(clearedPercent(opaque, 1), 0);
  const gone = new Uint8ClampedArray([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  assert.equal(clearedPercent(gone, 1), 100);
});

test("scratch_card is a registry line with a Reveal button", async () => {
  const mod = await loadRegisteredGame("scratch_card");
  assert.equal(mod?.id, "scratch_card");
  assert.equal(scratchCard.meta.category, "reveal");
  assert.equal(scratchCard.defaultConfig.scratchRadius, 22);
  assert.equal(scratchCard.defaultConfig.autoRevealAtPercent, 55);
  assert.equal(scratchCard.defaultConfig.outcomes[0]?.weight, 100);
});

test("Reveal completes without needing a canvas sample", () => {
  const host = page();
  const events: Array<{ type: string; outcomeKey?: string }> = [];
  const instance = scratchCard.mount({
    root: host,
    config: { ...scratchCard.defaultConfig, seed: 1 },
    theme: DEFAULT_THEME_TOKENS,
    prefersReducedMotion: true,
    isMobile: true,
    emit: (event) => events.push(event),
    t: (key) => key,
  });
  const button = host.querySelector("button");
  assert.equal(button?.type, "button");
  assert.equal(button?.textContent, "Reveal");
  button?.click();
  assert.equal(events.some((event) => event.type === "start"), true);
  assert.equal(events.find((event) => event.type === "complete")?.outcomeKey, "win");
  assert.match(host.querySelector("[aria-live='polite']")?.textContent || "", /10% OFF/);
  instance.destroy();
  assert.equal(host.childNodes.length, 0);
});
