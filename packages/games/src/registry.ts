import type { GameId } from "./ids.ts";
import type { GameModule } from "./types.ts";

/**
 * Lazy loaders (SPEC 8.8). Adding a game is: write a module, add one line here.
 * Do not import game modules from the embed shell — that would pull them into app.js.
 */
export const GAME_REGISTRY = {
  spin_wheel: () => import("./spin-wheel.ts"),
  mystery_box: () => import("./mystery-box.ts"),
  pick_a_card: () => import("./pick-a-card.ts"),
  scratch_card: () => import("./scratch-card.ts"),
  plinko: () => import("./plinko.ts"),
  sky_hopper: () => import("./sky-hopper.ts"),
  slingshot_smash: () => import("./slingshot-smash.ts"),
} as const satisfies Partial<
  Record<GameId, () => Promise<{ default: GameModule; [k: string]: unknown }>>
>;

export type RegisteredGameId = keyof typeof GAME_REGISTRY;

export function loadRegisteredGame(id: string): Promise<GameModule | null> {
  const loader = (GAME_REGISTRY as Record<string, () => Promise<{ default: GameModule }>>)[id];
  if (!loader) return Promise.resolve(null);
  return loader().then((mod) => mod.default ?? null);
}
