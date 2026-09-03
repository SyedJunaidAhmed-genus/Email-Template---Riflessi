import type { ConfigField, ThemeTokens } from "@email-popup/schema";

export type { ConfigField, ThemeTokens };

export interface GameModule<C = unknown> {
  id: string;
  version: number;
  meta: {
    name: string;
    description: string;
    category: "reveal" | "skill" | "choice";
    thumbnail: string;
    recommendedHeightPx: number;
    supportsTiers: boolean;
  };
  configSchema: ConfigField[];
  defaultConfig: C;
  validate(config: C): { ok: true } | { ok: false; errors: string[] };
  mount(ctx: GameContext<C>): GameInstance;
}

export interface GameContext<C> {
  root: HTMLElement;
  config: C;
  theme: ThemeTokens;
  prefersReducedMotion: boolean;
  isMobile: boolean;
  emit(event: GameEvent): void;
  t(key: string): string;
}

export interface GameInstance {
  destroy(): void;
  pause?(): void;
  resume?(): void;
}

export type GameEvent =
  | { type: "start" }
  | { type: "progress"; value: number }
  | { type: "complete"; result: "win" | "lose"; score?: number; outcomeKey: string };

export type OutcomeConfig =
  | { mode: "always"; outcomeKey: string }
  | { mode: "weighted"; outcomes: Array<{ key: string; weight: number }> }
  | { mode: "tiers"; tiers: Array<{ minScore: number; key: string }>; fallbackKey: string };
