/** Delivery gate (SPEC 6.10.2). Pure: no I/O. */

export type DeliveryReason = "ops_global" | "ops_shop" | "merchant_paused";

export type DeliveryDecision = {
  enabled: boolean;
  reason: DeliveryReason | null;
};

export type DeliveryInput = {
  globalDisabled: boolean;
  shopDisabled: boolean;
  merchantPaused: boolean;
};

export const CAMPAIGNS_CACHE_TTL_MS = 60_000;

export function resolveDelivery(input: DeliveryInput): DeliveryDecision {
  if (input.globalDisabled) return { enabled: false, reason: "ops_global" };
  if (input.shopDisabled) return { enabled: false, reason: "ops_shop" };
  if (input.merchantPaused) return { enabled: false, reason: "merchant_paused" };
  return { enabled: true, reason: null };
}

export function shopOpsDisablePatch(input: {
  disabled: boolean;
  reason: string | null;
  at: string;
}): {
  popups_disabled: boolean;
  popups_disabled_reason: string | null;
  popups_disabled_at: string | null;
} {
  return {
    popups_disabled: input.disabled,
    popups_disabled_reason: input.disabled ? input.reason : null,
    popups_disabled_at: input.disabled ? input.at : null,
  };
}

export function shopMerchantPausePatch(input: {
  paused: boolean;
  by: string | null;
  at: string;
}): {
  popups_paused_by_merchant: boolean;
  popups_paused_at: string | null;
  popups_paused_by: string | null;
} {
  return {
    popups_paused_by_merchant: input.paused,
    popups_paused_at: input.paused ? input.at : null,
    popups_paused_by: input.paused ? input.by : null,
  };
}

type CacheEntry<T> = { expiresAt: number; value: T };

export class TtlCache<T> {
  private store = new Map<string, CacheEntry<T>>();
  private ttlMs: number;
  private now: () => number;

  constructor(ttlMs: number, now: () => number = () => Date.now()) {
    this.ttlMs = ttlMs;
    this.now = now;
  }

  get(key: string): T | undefined {
    const entry = this.store.get(key);
    if (!entry) return undefined;
    if (entry.expiresAt <= this.now()) {
      this.store.delete(key);
      return undefined;
    }
    return entry.value;
  }

  set(key: string, value: T): void {
    this.store.set(key, { value, expiresAt: this.now() + this.ttlMs });
  }

  bust(key?: string): void {
    if (key) this.store.delete(key);
    else this.store.clear();
  }

  size(): number {
    return this.store.size;
  }
}

export const campaignsPayloadCache = new TtlCache<unknown>(CAMPAIGNS_CACHE_TTL_MS);

export function bustCampaignsCache(shopId?: string): void {
  campaignsPayloadCache.bust(shopId);
}

export function resolveAppVersion(input: {
  shopPin: string | null | undefined;
  globalPin: string | null | undefined;
  current: string;
}): string {
  const shop = input.shopPin?.trim();
  if (shop) return shop;
  const global = input.globalPin?.trim();
  if (global) return global;
  return input.current;
}

export function currentAppVersion(): string {
  const fromEnv = process.env.EMBED_BUILD_ID?.trim();
  return fromEnv || "dev";
}
