import type { GameModule } from "./types.ts";
import { mysteryBox } from "./mystery-box.ts";
import { pickACard } from "./pick-a-card.ts";
import { plinko } from "./plinko.ts";
import { scratchCard } from "./scratch-card.ts";
import { skyHopper } from "./sky-hopper.ts";
import { slingshotSmash } from "./slingshot-smash.ts";
import { spinWheel } from "./spin-wheel.ts";

/** Merchant editor loads games eagerly. Storefront still uses GAME_REGISTRY lazy chunks. */
export const EDITOR_GAMES: Record<string, GameModule> = {
  spin_wheel: spinWheel,
  mystery_box: mysteryBox,
  pick_a_card: pickACard,
  scratch_card: scratchCard,
  plinko,
  sky_hopper: skyHopper,
  slingshot_smash: slingshotSmash,
};

export function editorGame(id: string): GameModule | null {
  return EDITOR_GAMES[id] ?? null;
}

export function mergeGameConfig(defaultConfig: unknown, stored: unknown): Record<string, unknown> {
  const base =
    defaultConfig && typeof defaultConfig === "object" ? (defaultConfig as Record<string, unknown>) : {};
  const extra = stored && typeof stored === "object" ? (stored as Record<string, unknown>) : {};
  return { ...base, ...extra };
}

export function setConfigKey(
  config: Record<string, unknown>,
  key: string,
  value: unknown,
): Record<string, unknown> {
  return { ...config, [key]: value };
}

export function setConfigPath(
  config: Record<string, unknown>,
  path: string[],
  value: unknown,
): Record<string, unknown> {
  if (path.length === 0) return config;
  if (path.length === 1) return setConfigKey(config, path[0]!, value);
  const [head, ...rest] = path;
  const child =
    config[head!] && typeof config[head!] === "object"
      ? (config[head!] as Record<string, unknown>)
      : {};
  return { ...config, [head!]: setConfigPath(child, rest, value) };
}
