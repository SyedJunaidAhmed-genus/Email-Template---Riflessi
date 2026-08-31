import supabase from "../db.server";
import { bumpHoldoutFacts, bumpAttributedFacts, bumpGameFacts, bumpShopOrderFacts, refreshAttributionReports } from "./analytics.server";
import {
  chooseAttribution,
  parseOrderDiscountCodes,
  parseOrderEmail,
  parseOrderMoney,
  parseShopifyCustomerId,
  parseShopifyOrderId,
  shouldReplaceAttribution,
  type AttributionType,
} from "./attribution";
import { shopDate } from "./dates";
import { parseShopifyTagSettings, orderSignupTags } from "./shopify-tags";
import { addShopifyTags } from "./shopify-tags.server";
import { getCampaign } from "./campaigns.server";
import { normalizeEmail } from "./subscribers.server";

export async function recordHoldoutVisitor(input: {
  shopId: string;
  campaignId: string;
  visitorId: string;
  shopifyCustomerId?: string | null;
}): Promise<void> {
  const visitorId = input.visitorId.trim();
  if (!visitorId) return;
  const customer =
    input.shopifyCustomerId && String(input.shopifyCustomerId).trim()
      ? String(input.shopifyCustomerId).startsWith("gid://")
        ? String(input.shopifyCustomerId)
        : `gid://shopify/Customer/${String(input.shopifyCustomerId).replace(/\D/g, "")}`
      : null;
  await supabase.from("holdout_visitors").upsert(
    {
      shop_id: input.shopId,
      campaign_id: input.campaignId,
      visitor_id: visitorId,
      shopify_customer_id: customer || null,
    },
    { onConflict: "shop_id,campaign_id,visitor_id" },
  );
}

async function findIssuedCode(shopId: string, codes: string[]) {
  if (!codes.length) return null;
  const { data } = await supabase
    .from("issued_codes")
    .select("id, campaign_id, subscriber_id, variant_id, code")
    .eq("shop_id", shopId)
    .in("code", codes)
    .limit(1);
  const row = Array.isArray(data) ? data[0] : data;
  if (!row) return null;
  return {
    id: String(row.id),
    campaignId: (row.campaign_id as string) ?? null,
    subscriberId: (row.subscriber_id as string) ?? null,
    variantId: (row.variant_id as string) ?? null,
  };
}

async function findRecentSubscriber(shopId: string, email: string | null) {
  const normalized = normalizeEmail(email);
  if (!normalized) return null;
  const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
  const { data } = await supabase
    .from("subscribers")
    .select("id, campaign_id, variant_id, created_at")
    .eq("shop_id", shopId)
    .eq("email_normalized", normalized)
    .gte("created_at", since)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!data) return null;
  return {
    id: String(data.id),
    campaignId: (data.campaign_id as string) ?? null,
    variantId: (data.variant_id as string) ?? null,
    createdAt: String(data.created_at),
  };
}

async function findHoldout(shopId: string, customerGid: string | null) {
  if (!customerGid) return null;
  const { data } = await supabase
    .from("holdout_visitors")
    .select("campaign_id")
    .eq("shop_id", shopId)
    .eq("shopify_customer_id", customerGid)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!data?.campaign_id) return null;
  return { campaignId: String(data.campaign_id) };
}

export async function attributeShopifyOrder(input: {
  shopId: string;
  shopDomain: string;
  timezone: string;
  payload: Record<string, unknown>;
}): Promise<void> {
  const shopifyOrderId = parseShopifyOrderId(input.payload);
  if (!shopifyOrderId) return;
  const money = parseOrderMoney(input.payload);
  const reportDate = shopDate(new Date(money.orderedAt), input.timezone) ?? money.orderedAt.slice(0, 10);
  await bumpShopOrderFacts({
    shopId: input.shopId,
    reportDate,
    orders: 1,
    revenue: money.total,
  });

  const codes = parseOrderDiscountCodes(input.payload);
  const email = parseOrderEmail(input.payload);
  const customerGid = parseShopifyCustomerId(input.payload);

  const [issuedCode, subscriber, holdout] = await Promise.all([
    findIssuedCode(input.shopId, codes),
    findRecentSubscriber(input.shopId, email),
    findHoldout(input.shopId, customerGid),
  ]);
  const chosen = chooseAttribution({ issuedCode, subscriber, holdout });
  if (!chosen) return;

  const { data: existing } = await supabase
    .from("attributed_orders")
    .select("id, attribution_type")
    .eq("shop_id", input.shopId)
    .eq("shopify_order_id", shopifyOrderId)
    .maybeSingle();
  const existingType = existing?.attribution_type as AttributionType | undefined;
  if (existing && !shouldReplaceAttribution(existingType ?? null, chosen.type)) {
    return;
  }

  const row = {
    shop_id: input.shopId,
    shopify_order_id: shopifyOrderId,
    subscriber_id: chosen.subscriberId,
    campaign_id: chosen.campaignId,
    variant_id: chosen.variantId,
    issued_code_id: chosen.issuedCodeId,
    attribution_type: chosen.type,
    order_total: money.total,
    currency_code: money.currency,
    ordered_at: money.orderedAt,
  };

  if (existing?.id) {
    await supabase.from("attributed_orders").update(row).eq("id", existing.id);
  } else {
    await supabase.from("attributed_orders").insert(row);
  }

  if (chosen.type === "code" && chosen.issuedCodeId) {
    await supabase
      .from("issued_codes")
      .update({
        redeemed_at: money.orderedAt,
        redeemed_order_id: shopifyOrderId,
        redeemed_order_total: money.total,
      })
      .eq("id", chosen.issuedCodeId)
      .is("redeemed_at", null);
  }

  if (chosen.campaignId && !existing) {
    await bumpHoldoutFacts({
      shopId: input.shopId,
      campaignId: chosen.campaignId,
      reportDate,
      holdoutOrders: chosen.type === "holdout_control" ? 1 : 0,
      holdoutRevenue: chosen.type === "holdout_control" ? money.total : 0,
      exposedOrders: chosen.type === "holdout_control" ? 0 : 1,
      exposedRevenue: chosen.type === "holdout_control" ? 0 : money.total,
    });
    if (chosen.type !== "holdout_control") {
      await bumpAttributedFacts({
        shopId: input.shopId,
        campaignId: chosen.campaignId,
        reportDate,
        revenue: money.total,
      });
      if (chosen.variantId) {
        await bumpGameFacts({
          shopId: input.shopId,
          campaignId: chosen.campaignId,
          variantId: chosen.variantId,
          reportDate,
          revenue: money.total,
        });
      }
    }
  }

  if (chosen.type !== "holdout_control") {
    await refreshAttributionReports(input.shopId);
  }

  const { data: shopRow } = await supabase
    .from("shops")
    .select("settings")
    .eq("id", input.shopId)
    .maybeSingle();
  const settings = parseShopifyTagSettings(shopRow?.settings);
  if (settings.tagDrivenOrders && chosen.type === "code") {
    const campaign = chosen.campaignId ? await getCampaign(input.shopId, chosen.campaignId) : null;
    const extraGame = null;
    try {
      const { unauthenticated } = await import("../shopify.server");
      const { admin } = await unauthenticated.admin(input.shopDomain);
      await addShopifyTags(
        admin,
        shopifyOrderId,
        orderSignupTags({ campaignName: campaign?.name, gameId: extraGame }),
      );
    } catch (error) {
      console.error("order tag", error);
    }
  }
}
