import type { OutcomeConfig } from "./types.ts";

export function resolveOutcome(
  config: OutcomeConfig,
  ctx: { score?: number; seed?: number } = {},
): { outcomeKey: string; result: "win" | "lose" } {
  if (config.mode === "always") {
    return { outcomeKey: config.outcomeKey, result: "win" };
  }
  if (config.mode === "weighted") {
    const pick = pickWeighted(config.outcomes, ctx.seed);
    return { outcomeKey: pick, result: pick === "lose" ? "lose" : "win" };
  }
  const score = Number.isFinite(ctx.score) ? Number(ctx.score) : 0;
  const ordered = [...config.tiers].sort((a, b) => b.minScore - a.minScore);
  const hit = ordered.find((tier) => score >= tier.minScore);
  if (hit) return { outcomeKey: hit.key, result: "win" };
  return { outcomeKey: config.fallbackKey, result: "lose" };
}

function pickWeighted(outcomes: Array<{ key: string; weight: number }>, seed?: number): string {
  if (!outcomes.length) return "lose";
  const total = outcomes.reduce((sum, row) => sum + Math.max(0, row.weight), 0);
  if (total <= 0) return outcomes[0]!.key;
  const unit = seed == null ? Math.random() : mulberry32(seed)();
  let cursor = unit * total;
  for (const row of outcomes) {
    const w = Math.max(0, row.weight);
    if (cursor < w) return row.key;
    cursor -= w;
  }
  return outcomes[outcomes.length - 1]!.key;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
