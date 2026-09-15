import { editorGame, mergeGameConfig } from "@email-popup/games";
import type { PopupDocument } from "@email-popup/schema";

function readPreviewGameConfig(host: Element): unknown {
  const raw = host.querySelector("script[data-ep-game-config]")?.textContent;
  if (!raw) return {};
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return {};
  }
}

function isHtmlHost(node: Element): node is HTMLElement {
  return node.nodeType === 1 && "style" in node;
}

/** Paint every `[data-ep-game]` host in an admin preview iframe. */
export function mountPreviewGames(
  root: HTMLElement,
  popup: PopupDocument,
  options: { isMobile: boolean; prefersReducedMotion: boolean },
): () => void {
  const instances: Array<{ destroy: () => void }> = [];
  root.querySelectorAll("[data-ep-game]").forEach((node) => {
    if (!isHtmlHost(node)) return;
    const gameId = node.getAttribute("data-ep-game")?.trim() || "";
    const game = editorGame(gameId);
    if (!game) return;
    const config = mergeGameConfig(game.defaultConfig, readPreviewGameConfig(node));
    const valid = game.validate(config);
    node.style.minHeight = `${game.meta.recommendedHeightPx}px`;
    try {
      instances.push(
        game.mount({
          root: node,
          config: valid.ok ? config : game.defaultConfig,
          theme: popup.theme,
          prefersReducedMotion: options.prefersReducedMotion,
          isMobile: options.isMobile,
          emit: () => {},
          t: (key) => key,
        }),
      );
    } catch {
      /* preview must not crash the wizard or editor */
    }
  });
  return () => {
    for (const instance of instances) {
      try {
        instance.destroy();
      } catch {
        /* ignore */
      }
    }
  };
}
