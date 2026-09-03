import { fnv1a32 } from "./hash.ts";
import type { Trigger } from "./triggers.ts";

export const DELAY_BUCKETS = [2, 4, 6, 8, 11, 15] as const;
export type DelayBucket = (typeof DELAY_BUCKETS)[number];
export const DEFAULT_AUTO_DELAY = 6;
export const AUTO_DELAY_MIN_N = 200;

export function isDelayBucket(value: unknown): value is DelayBucket {
  return DELAY_BUCKETS.includes(Number(value) as DelayBucket);
}

export function assignedDelayBucket(vid: string): DelayBucket {
  const index = fnv1a32(`${vid}:delay`) % DELAY_BUCKETS.length;
  return DELAY_BUCKETS[index] ?? DEFAULT_AUTO_DELAY;
}

export function resolveShownDelay(vid: string, shopAutoDelay: unknown): DelayBucket {
  if (isDelayBucket(shopAutoDelay)) return shopAutoDelay;
  return assignedDelayBucket(vid);
}

export function applyAutoDelay(triggers: Trigger[], seconds: number): Trigger[] {
  return triggers.map((trigger) =>
    trigger.kind === "time_delay" ? { ...trigger, seconds } : trigger,
  );
}

export function pickAutoDelay(
  rows: Array<{ seconds: number; impressions: number; submits: number }>,
): number | null {
  let best: number | null = null;
  let bestRate = -1;
  for (const row of rows) {
    if (!isDelayBucket(row.seconds) || row.impressions < AUTO_DELAY_MIN_N) continue;
    const rate = row.submits / row.impressions;
    if (rate > bestRate) {
      bestRate = rate;
      best = row.seconds;
    }
  }
  return best;
}
