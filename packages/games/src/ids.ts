/** Stable game ids (SPEC 8.7–8.8). Never rename. */
export const GAME_IDS = [
  "spin_wheel",
  "scratch_card",
  "mystery_box",
  "pick_a_card",
  "plinko",
  "sky_hopper",
  "slingshot_smash",
] as const;

export type GameId = (typeof GAME_IDS)[number];

export function isGameId(value: string): value is GameId {
  return (GAME_IDS as readonly string[]).includes(value);
}

/** Shopify asset filename for a lazy game chunk (SPEC 8.2 ≤18 KB gzip). */
export function gameChunkFileName(gameId: GameId): string {
  return `ep-game-${gameId}.js`;
}

/** Derive the game chunk URL from the stage-2 `app.js` asset URL. */
export function gameChunkSrc(appSrc: string, gameId: GameId): string {
  const q = appSrc.indexOf("?");
  const path = q >= 0 ? appSrc.slice(0, q) : appSrc;
  const query = q >= 0 ? appSrc.slice(q) : "";
  const slash = path.lastIndexOf("/");
  const dir = slash >= 0 ? path.slice(0, slash + 1) : "";
  return `${dir}${gameChunkFileName(gameId)}${query}`;
}
