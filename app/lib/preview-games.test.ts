/* eslint-env node */
import assert from "node:assert/strict";
import { test } from "node:test";
import { parseHTML } from "linkedom";
import { GAME_IDS } from "@email-popup/games";
import { skeletonDocument } from "./skeletons.ts";
import { applySetupFirstStep } from "./setup-document.ts";
import { mountPreviewGames } from "./preview-games.ts";
import { renderPopup } from "@email-popup/renderer";

function page() {
  const { window, document } = parseHTML("<html><body></body></html>");
  Object.assign(globalThis, {
    document,
    window,
    HTMLElement: window.HTMLElement,
    performance: { now: () => Date.now() },
    requestAnimationFrame: (fn: (t: number) => void) =>
      window.setTimeout(() => fn(Date.now()), 16) as unknown as number,
    cancelAnimationFrame: (id: number) => window.clearTimeout(id),
  });
  return { document, window };
}

test("preview mounts every selected first-step game into the host", () => {
  for (const gameId of GAME_IDS) {
    const { document } = page();
    const popup = applySetupFirstStep(skeletonDocument("plain_email", "d1", "Email"), {
      kind: "game",
      gameId,
    });
    const rendered = renderPopup(popup, { document, viewport: "mobile", onClose: () => {} });
    assert.ok(rendered, gameId);
    const unmount = mountPreviewGames(rendered.root, popup, {
      isMobile: true,
      prefersReducedMotion: true,
    });
    const host = rendered.root.querySelector("[data-ep-game]");
    assert.equal(host?.getAttribute("data-ep-game"), gameId);
    const painted = [...(host?.children || [])].some((child) => child.tagName !== "SCRIPT");
    assert.equal(painted, true, `${gameId} should paint inside the preview host`);
    assert.match(String((host as HTMLElement | null)?.style.minHeight || ""), /px/);
    unmount();
    rendered.destroy();
  }
});

test("preview ignores unknown game ids without throwing", () => {
  const { document } = page();
  const host = document.createElement("div");
  host.setAttribute("data-ep-game", "not_a_game");
  document.body.appendChild(host);
  const popup = skeletonDocument("plain_email", "d1", "Email");
  assert.doesNotThrow(() => {
    const unmount = mountPreviewGames(host.parentElement as HTMLElement, popup, {
      isMobile: false,
      prefersReducedMotion: true,
    });
    unmount();
  });
});
