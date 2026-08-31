export const DELAY_BUCKETS = [2, 4, 6, 8, 11, 15] as const;
export type DelayBucket = (typeof DELAY_BUCKETS)[number];
export const DEFAULT_AUTO_DELAY = 6;
export const AUTO_DELAY_MIN_N = 200;

export function isDelayBucket(value: unknown): value is DelayBucket {
  return DELAY_BUCKETS.includes(Number(value) as DelayBucket);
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

/** Same FNV-1a assignment as the storefront (`vid:delay`). */
export function assignedDelayBucket(vid: string): DelayBucket {
  let hash = 2166136261;
  const input = `${vid}:delay`;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const index = (hash >>> 0) % DELAY_BUCKETS.length;
  return DELAY_BUCKETS[index] ?? DEFAULT_AUTO_DELAY;
}

export function resolveShownDelay(vid: string, shopAutoDelay: unknown): DelayBucket {
  if (isDelayBucket(shopAutoDelay)) return shopAutoDelay;
  return assignedDelayBucket(vid);
}
