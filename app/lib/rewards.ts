export const REWARD_KINDS = ["percentage", "fixed_amount", "free_shipping", "message_only"] as const;
export type RewardKind = (typeof REWARD_KINDS)[number];
export type RewardCodeMode = "unique" | "shared";

export type RewardRecord = {
  id: string;
  shopId: string;
  name: string;
  kind: RewardKind;
  value: number | null;
  currencyCode: string | null;
  codeMode: RewardCodeMode;
  sharedCode: string | null;
  codePrefix: string;
  expiresAfterHours: number | null;
  shopifyPriceRuleId: string | null;
  isActive: boolean;
};

export const UNIQUE_TRADEOFF =
  "Unique codes cannot be shared on coupon sites; a shared code is simpler but often leaks.";

export function parseReward(row: Record<string, unknown>): RewardRecord {
  const kind = REWARD_KINDS.includes(row.kind as RewardKind) ? (row.kind as RewardKind) : "percentage";
  const mode = row.code_mode === "shared" ? "shared" : "unique";
  const value = row.value == null ? null : Number(row.value);
  const hours = row.expires_after_hours == null ? null : Number(row.expires_after_hours);
  return {
    id: String(row.id),
    shopId: String(row.shop_id),
    name: String(row.name || "Reward"),
    kind,
    value: Number.isFinite(value) ? value : null,
    currencyCode: (row.currency_code as string) || null,
    codeMode: kind === "message_only" ? "shared" : mode,
    sharedCode: (row.shared_code as string) || null,
    codePrefix: String(row.code_prefix || "WELCOME"),
    expiresAfterHours: Number.isFinite(hours) ? hours : null,
    shopifyPriceRuleId: (row.shopify_price_rule_id as string) || null,
    isActive: row.is_active !== false,
  };
}

export type CaptureIssue = {
  code: string | null;
  pendingCode: boolean;
};

export function unexpired(code: { code: string; expiresAt: string | null }, nowMs: number): boolean {
  if (!code.expiresAt) return true;
  const ts = Date.parse(code.expiresAt);
  return Number.isFinite(ts) && ts > nowMs;
}

/** Pick a code for capture: existing, pool, sync create, or pending. Never throws for empty pool. */
export async function resolveCaptureCode(input: {
  reward: Pick<RewardRecord, "kind" | "codeMode" | "sharedCode">;
  existing: { code: string; expiresAt: string | null } | null;
  nowMs: number;
  claimPool: () => Promise<{ code: string } | null>;
  createUnique: () => Promise<{ code: string } | null>;
}): Promise<CaptureIssue> {
  if (input.reward.kind === "message_only") return { code: null, pendingCode: false };
  if (input.existing && unexpired(input.existing, input.nowMs)) {
    return { code: input.existing.code, pendingCode: false };
  }
  if (input.reward.codeMode === "shared") {
    const code = input.reward.sharedCode?.trim() || null;
    return { code, pendingCode: false };
  }
  const pooled = await input.claimPool();
  if (pooled?.code) return { code: pooled.code, pendingCode: false };
  try {
    const created = await input.createUnique();
    if (created?.code) return { code: created.code, pendingCode: false };
  } catch {
    /* fall through to pending */
  }
  return { code: null, pendingCode: true };
}

export const POOL_TARGET = 50;
export const SYNC_CREATE_TIMEOUT_MS = 3000;
export const PENDING_CODE_COPY = "Your code is on its way by email";
