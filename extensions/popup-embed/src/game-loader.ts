import { gameChunkSrc, isGameId, type GameId } from "../../../packages/games/src/ids.ts";
import type { GameModule } from "../../../packages/games/src/types.ts";

export type WindowGames = {
  __EP_GAME_MODULES__?: Partial<Record<string, GameModule>>;
};

export function registerGame(mod: GameModule): void {
  const w = window as Window & WindowGames;
  w.__EP_GAME_MODULES__ = w.__EP_GAME_MODULES__ || {};
  w.__EP_GAME_MODULES__[mod.id] = mod;
}

export function loadGameModule(gameId: string, appSrc: string): Promise<GameModule | null> {
  if (!isGameId(gameId) || !appSrc) return Promise.resolve(null);
  const w = window as Window & WindowGames;
  const cached = w.__EP_GAME_MODULES__?.[gameId];
  if (cached) return Promise.resolve(cached);
  return new Promise((resolve) => {
    try {
      const script = document.createElement("script");
      script.async = true;
      script.src = gameChunkSrc(appSrc, gameId as GameId);
      script.onload = () => {
        resolve(w.__EP_GAME_MODULES__?.[gameId] ?? null);
      };
      script.onerror = () => resolve(null);
      document.head.appendChild(script);
    } catch {
      resolve(null);
    }
  });
}
