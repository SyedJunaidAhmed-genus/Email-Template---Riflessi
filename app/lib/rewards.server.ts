import supabase from "../db.server";
import { parseReward, POOL_TARGET, resolveCaptureCode, SYNC_CREATE_TIMEOUT_MS, type RewardRecord } from "./rewards";
import { createShopifyDiscountCode, mintUniqueShopifyCode } from "./shopify-discounts.server";
import { enqueueJob } from "./jobs.server";

type AdminGraphql = {
  graphql: (query: string, options?: { variables?: Record<string, unknown> }) => Promise<Response>;
};

function fromRow(row: Record<string, unknown>): RewardRecord {
  return parseReward(row);
}

export async function listRewards(shopId: string): Promise<RewardRecord[]> {
  const { data, error } = await supabase
    .from("rewards")
    .select("*")
    .eq("shop_id", shopId)
    .eq("is_active", true)
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => fromRow(row as Record<string, unknown>));
}

export async function getReward(shopId: string, rewardId: string): Promise<RewardRecord | null> {
  const { data } = await supabase
    .from("rewards")
    .select("*")
    .eq("shop_id", shopId)
    .eq("id", rewardId)
    .maybeSingle();
  return data ? fromRow(data as Record<string, unknown>) : null;
}

export async function createReward(input: {
  shopId: string;
  shopDomain: string;
  currency: string;
  name: string;
  kind: RewardRecord["kind"];
  value: number | null;
  codeMode: RewardRecord["codeMode"];
  sharedCode: string | null;
  codePrefix: string;
  expiresAfterHours: number | null;
  admin?: AdminGraphql | null;
}): Promise<RewardRecord> {
  const codeMode = input.kind === "message_only" ? "shared" : input.codeMode;
  let sharedCode = codeMode === "shared" ? (input.sharedCode || "").trim().toUpperCase() || null : null;
  let shopifyPriceRuleId: string | null = null;
  if (codeMode === "shared" && sharedCode && input.kind !== "message_only" && input.admin) {
    const created = await createShopifyDiscountCode({
      admin: input.admin,
      reward: {
        id: "",
        shopId: input.shopId,
        name: input.name,
        kind: input.kind,
        value: input.value,
        currencyCode: input.currency,
        codeMode,
        sharedCode,
        codePrefix: input.codePrefix,
        expiresAfterHours: input.expiresAfterHours,
        shopifyPriceRuleId: null,
        isActive: true,
      },
      code: sharedCode,
      currency: input.currency,
      unique: false,
    });
    shopifyPriceRuleId = created?.id ?? null;
  }

  const { data, error } = await supabase
    .from("rewards")
    .insert({
      shop_id: input.shopId,
      name: input.name,
      kind: input.kind,
      value: input.value,
      currency_code: input.currency,
      code_mode: codeMode,
      shared_code: sharedCode,
      code_prefix: input.codePrefix || "WELCOME",
      expires_after_hours: input.expiresAfterHours,
      shopify_price_rule_id: shopifyPriceRuleId,
      is_active: true,
    })
    .select("*")
    .single();
  if (error || !data) throw new Error(error?.message || "Failed to create reward");
  const reward = fromRow(data as Record<string, unknown>);
  if (reward.codeMode === "unique" && reward.kind !== "message_only") {
    await enqueueJob({
      shopId: input.shopId,
      shopDomain: input.shopDomain,
      type: "reward_pool",
      payload: { rewardId: reward.id },
    }).catch((jobError) => console.error("enqueue reward_pool", jobError));
  }
  return reward;
}

export async function refillRewardPool(input: {
  shopId: string;
  shopDomain: string;
  currency: string;
  rewardId: string;
  admin: AdminGraphql;
}): Promise<number> {
  const reward = await getReward(input.shopId, input.rewardId);
  if (!reward || reward.codeMode !== "unique" || reward.kind === "message_only") return 0;
  const { count } = await supabase
    .from("issued_codes")
    .select("id", { count: "exact", head: true })
    .eq("shop_id", input.shopId)
    .eq("reward_id", reward.id)
    .is("subscriber_id", null);
  const need = Math.max(0, POOL_TARGET - (count ?? 0));
  let added = 0;
  for (let i = 0; i < need; i += 1) {
    const minted = await mintUniqueShopifyCode({
      admin: input.admin,
      reward,
      currency: input.currency,
      timeoutMs: 20_000,
    });
    if (!minted) continue;
    const expiresAt =
      reward.expiresAfterHours != null
        ? new Date(Date.now() + reward.expiresAfterHours * 3600_000).toISOString()
        : null;
    const { error } = await supabase.from("issued_codes").insert({
      shop_id: input.shopId,
      reward_id: reward.id,
      subscriber_id: null,
      campaign_id: null,
      variant_id: null,
      code: minted.code,
      shopify_discount_id: minted.shopifyDiscountId,
      expires_at: expiresAt,
    });
    if (!error) added += 1;
  }
  return added;
}

async function existingCode(subscriberId: string, rewardId: string) {
  const { data } = await supabase
    .from("issued_codes")
    .select("code, expires_at")
    .eq("subscriber_id", subscriberId)
    .eq("reward_id", rewardId)
    .order("issued_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!data) return null;
  return { code: String(data.code), expiresAt: (data.expires_at as string) || null };
}

async function recordIssued(input: {
  shopId: string;
  rewardId: string;
  subscriberId: string;
  campaignId: string;
  variantId?: string | null;
  code: string;
  shopifyDiscountId?: string | null;
  expiresAt?: string | null;
}) {
  await supabase.from("issued_codes").insert({
    shop_id: input.shopId,
    reward_id: input.rewardId,
    subscriber_id: input.subscriberId,
    campaign_id: input.campaignId,
    variant_id: input.variantId ?? null,
    code: input.code,
    shopify_discount_id: input.shopifyDiscountId ?? null,
    expires_at: input.expiresAt ?? null,
  });
  const { refreshAttributionReports } = await import("./analytics.server");
  await refreshAttributionReports(input.shopId);
}

export async function issueCodeForCapture(input: {
  shopId: string;
  shopDomain: string;
  currency: string;
  campaignId: string;
  variantId?: string | null;
  subscriberId: string;
  reward: RewardRecord;
  admin: AdminGraphql | null;
}): Promise<{ code: string | null; pendingCode: boolean }> {
  const existing = await existingCode(input.subscriberId, input.reward.id);
  const result = await resolveCaptureCode({
    reward: input.reward,
    existing,
    nowMs: Date.now(),
    claimPool: async () => {
      const { data, error } = await supabase.rpc("claim_pool_code", {
        p_shop_id: input.shopId,
        p_reward_id: input.reward.id,
        p_subscriber_id: input.subscriberId,
        p_campaign_id: input.campaignId,
      });
      if (error || !data) return null;
      const row = Array.isArray(data) ? data[0] : data;
      if (!row?.code) return null;
      if (input.variantId && row.id) {
        await supabase.from("issued_codes").update({ variant_id: input.variantId }).eq("id", row.id);
      }
      const { refreshAttributionReports } = await import("./analytics.server");
      await refreshAttributionReports(input.shopId);
      return { code: String(row.code) };
    },
    createUnique: async () => {
      if (!input.admin) return null;
      const minted = await mintUniqueShopifyCode({
        admin: input.admin,
        reward: input.reward,
        currency: input.currency,
        timeoutMs: SYNC_CREATE_TIMEOUT_MS,
      });
      if (!minted) return null;
      const expiresAt =
        input.reward.expiresAfterHours != null
          ? new Date(Date.now() + input.reward.expiresAfterHours * 3600_000).toISOString()
          : null;
      await recordIssued({
        shopId: input.shopId,
        rewardId: input.reward.id,
        subscriberId: input.subscriberId,
        campaignId: input.campaignId,
        variantId: input.variantId,
        code: minted.code,
        shopifyDiscountId: minted.shopifyDiscountId,
        expiresAt,
      });
      return minted;
    },
  });

  if (result.code && input.reward.codeMode === "shared" && !(existing && existing.code === result.code)) {
    await recordIssued({
      shopId: input.shopId,
      rewardId: input.reward.id,
      subscriberId: input.subscriberId,
      campaignId: input.campaignId,
      variantId: input.variantId,
      code: result.code,
      shopifyDiscountId: input.reward.shopifyPriceRuleId,
    });
  }

  if (input.reward.codeMode === "unique" && input.reward.kind !== "message_only") {
    await enqueueJob({
      shopId: input.shopId,
      shopDomain: input.shopDomain,
      type: "reward_pool",
      payload: { rewardId: input.reward.id },
    }).catch(() => undefined);
  }

  return result;
}
