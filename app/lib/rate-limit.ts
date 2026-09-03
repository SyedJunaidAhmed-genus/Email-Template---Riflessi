/** In-memory proxy rate limits (SPEC 7.2, 7.3, 19.2). */

export const MINUTE_MS = 60_000;
export const HOUR_MS = 60 * MINUTE_MS;

/** Capture: 5 per visitor per hour. */
export const CAPTURE_VISITOR = { max: 5, windowMs: HOUR_MS } as const;
/** Capture: 300 per shop per minute. */
export const CAPTURE_SHOP = { max: 300, windowMs: MINUTE_MS } as const;
/** Track: 60 per visitor per minute. */
export const TRACK_VISITOR = { max: 60, windowMs: MINUTE_MS } as const;
/** Campaigns GET: same visitor minute cap as track (task 0.12, all proxy routes). */
export const CAMPAIGNS_VISITOR = { max: 60, windowMs: MINUTE_MS } as const;
/** Error reports: 3 per visitor per day. */
export const DAY_MS = 24 * HOUR_MS;
export const ERROR_VISITOR = { max: 3, windowMs: DAY_MS } as const;

export class MemoryRateLimiter {
  private hits = new Map<string, number[]>();
  private now: () => number;

  constructor(now: () => number = () => Date.now()) {
    this.now = now;
  }

  peek(key: string, max: number, windowMs: number): boolean {
    const t = this.now();
    const cutoff = t - windowMs;
    const kept = (this.hits.get(key) ?? []).filter((stamp) => stamp > cutoff);
    this.hits.set(key, kept);
    return kept.length < max;
  }

  allow(key: string, max: number, windowMs: number): boolean {
    if (!this.peek(key, max, windowMs)) return false;
    const t = this.now();
    const kept = this.hits.get(key) ?? [];
    kept.push(t);
    this.hits.set(key, kept);
    return true;
  }

  allowAll(rules: Array<{ key: string; max: number; windowMs: number }>): boolean {
    for (const rule of rules) {
      if (!this.peek(rule.key, rule.max, rule.windowMs)) return false;
    }
    for (const rule of rules) {
      this.allow(rule.key, rule.max, rule.windowMs);
    }
    return true;
  }

  size(): number {
    return this.hits.size;
  }
}

export const proxyRateLimiter = new MemoryRateLimiter();

export function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  const cf = request.headers.get("cf-connecting-ip")?.trim();
  if (cf) return cf;
  return "unknown";
}

export function visitorKey(shopId: string, route: string, vid: string | undefined, ip: string): string {
  const who = vid && vid.trim() ? vid.trim() : ip;
  return `${shopId}:${route}:v:${who}`;
}

export function shopKey(shopId: string, route: string): string {
  return `${shopId}:${route}:shop`;
}
