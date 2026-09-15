import type { ThemeTokens } from "@email-popup/schema";
import type { GameEvent, GameInstance } from "../../../packages/games/src/types.ts";
import { loadGameModule } from "./game-loader.ts";

export function readGameConfig(host: Element): unknown {
  const raw = host.querySelector('script[data-ep-game-config]')?.textContent;
  if (!raw) return {};
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return {};
  }
}

export async function mountPopupGames(input: {
  root: HTMLElement;
  theme: ThemeTokens;
  appSrc: string;
  isMobile: boolean;
  prefersReducedMotion: boolean;
  onEvent: (gameId: string, event: GameEvent) => void;
}): Promise<() => void> {
  const instances: GameInstance[] = [];
  const hosts = input.root.querySelectorAll("[data-ep-game]");
  for (const host of hosts) {
    if (!(host instanceof HTMLElement)) continue;
    const gameId = host.getAttribute("data-ep-game")?.trim() || "";
    if (!gameId) continue;
    try {
      const mod = await loadGameModule(gameId, input.appSrc);
      if (!mod) continue;
      const extra = readGameConfig(host);
      const config = {
        ...(mod.defaultConfig as object),
        ...(extra && typeof extra === "object" ? extra : {}),
      };
      const valid = mod.validate(config);
      host.style.minHeight = `${mod.meta.recommendedHeightPx}px`;
      const instance = mod.mount({
        root: host,
        config: valid.ok ? config : mod.defaultConfig,
        theme: input.theme,
        prefersReducedMotion: input.prefersReducedMotion,
        isMobile: input.isMobile,
        emit: (event) => {
          try {
            if (event.type === "complete") {
              host.setAttribute("data-ep-game-result", event.outcomeKey);
            }
            input.onEvent(mod.id, event);
          } catch {
            /* fail silent */
          }
        },
        t: (key) => key,
      });
      instances.push(instance);
    } catch {
      /* never break the storefront */
    }
  }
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
