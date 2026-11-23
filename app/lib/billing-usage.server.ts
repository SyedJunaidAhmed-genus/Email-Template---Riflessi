import supabase from "../db.server";
import { UNIQUE_VISITORS_EVENT, USAGE_CAP_USD, priceForMonthlyVisitors } from "../constants/billing";
import { sendAppEvent } from "./app-events.server";
import { getShopByDomain, getShopById } from "./shop.server";
import type { ShopRecord, ShopSettings } from "./types";

type AdminGraphql = {
  graphql: (
    query: string,
    options?: { variables?: Record<string, unknown> },
  ) => Promise<Response>;
};

type UsageState = {
  period_end: string | null;
  amount_billed: number;
  reported_visitors: number;
};

const SUBSCRIPTION_USAGE_QUERY = `#graphql
  query VisitorUsageSubscription {
    shop {
      id
    }
    currentAppInstallation {
      activeSubscriptions {
        id
        name
        status
        currentPeriodEnd
        lineItems {
          id
          plan {
            pricingDetails {
              __typename
              ... on AppUsagePricing {
                terms
                cappedAmount {
                  amount
                  currencyCode
                }
              }
            }
          }
        }
      }
    }
  }
`;

const USAGE_RECORD_CREATE = `#graphql
  mutation CreateVisitorUsageRecord(
    $description: String!
    $price: MoneyInput!
    $subscriptionLineItemId: ID!
    $idempotencyKey: String
  ) {
    appUsageRecordCreate(
      description: $description
      price: $price
      subscriptionLineItemId: $subscriptionLineItemId
      idempotencyKey: $idempotencyKey
    ) {
      appUsageRecord {
        id
      }
      userErrors {
        field
        message
      }
    }
  }
`;

export async function countUniqueVisitorsInRange(
  shopId: string,
  startIso: string,
  endIso: string,
): Promise<number> {
  const start = startIso.slice(0, 10);
  const end = endIso.slice(0, 10);
  const { data, error } = await supabase
    .from("daily_shop_facts")
    .select("unique_visitors")
    .eq("shop_id", shopId)
    .gte("report_date", start)
    .lt("report_date", end);

  if (error) {
    console.error("countUniqueVisitorsInRange", error);
    return 0;
  }

  // Same rollup the dashboard uses: daily unique_visitors summed over the period.
  return (data ?? []).reduce(
    (sum, row) => sum + Number(row.unique_visitors || 0),
    0,
  );
}

export const BILLING_USAGE_INTERVAL_MS = 24 * 60 * 60 * 1000;

export async function ensureBillingUsageJob(input: {
  shopId: string;
  shopDomain: string;
  runAfter?: Date;
}): Promise<void> {
  const { data, error } = await supabase
    .from("sync_jobs")
    .select("id")
    .eq("shop_id", input.shopId)
    .eq("type", "billing_usage")
    .eq("status", "queued")
    .limit(1);
  if (error) throw new Error(error.message);
  if (data?.length) return;
  const { enqueueJob } = await import("./jobs.server");
  await enqueueJob({
    shopId: input.shopId,
    shopDomain: input.shopDomain,
    type: "billing_usage",
    runAfter: (
      input.runAfter ?? new Date(Date.now() + BILLING_USAGE_INTERVAL_MS)
    ).toISOString(),
  });
}

function usageState(settings: ShopSettings): UsageState {
  const raw = settings.billing_usage;
  return {
    period_end: raw?.period_end ?? null,
    amount_billed: raw?.amount_billed ?? 0,
    reported_visitors: raw?.reported_visitors ?? 0,
  };
}

/** Charge the visitor-volume band on the Shopify usage line for this billing period. */
export async function reportVisitorUsage(
  admin: AdminGraphql,
  shopInput: ShopRecord | string,
): Promise<void> {
  const shop =
    typeof shopInput === "string" ? await getShopByDomain(shopInput) : shopInput;
  if (!shop) return;

  try {
    const response = await admin.graphql(SUBSCRIPTION_USAGE_QUERY);
    const json = await response.json();
    const subscriptions =
      json.data?.currentAppInstallation?.activeSubscriptions ?? [];
    const active = subscriptions.find(
      (item: { status?: string }) => item.status === "ACTIVE",
    );
    if (!active) return;

    const usageLine = (active.lineItems ?? []).find(
      (item: { plan?: { pricingDetails?: { __typename?: string } } }) =>
        item.plan?.pricingDetails?.__typename === "AppUsagePricing",
    );

    const periodEnd = active.currentPeriodEnd
      ? new Date(active.currentPeriodEnd)
      : new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
    const periodStart = new Date(periodEnd.getTime() - 30 * 24 * 60 * 60 * 1000);
    const visitorCount = await countUniqueVisitorsInRange(
      shop.id,
      periodStart.toISOString(),
      periodEnd.toISOString(),
    );

    const latest = (await getShopById(shop.id)) ?? shop;
    let state = usageState(latest.settings);
    const periodEndIso = periodEnd.toISOString();
    if (state.period_end !== periodEndIso) {
      state = {
        period_end: periodEndIso,
        amount_billed: 0,
        reported_visitors: 0,
      };
    }

    if (usageLine?.id) {
      await reportLegacyDollarUsage(admin, latest, {
        subscriptionId: String(active.id),
        usageLineId: String(usageLine.id),
        periodEndIso,
        visitorCount,
        state,
      });
      return;
    }

    const shopGid =
      typeof json.data?.shop?.id === "string" ? json.data.shop.id : latest.shopify_shop_id;
    if (!shopGid) {
      console.error("reportVisitorUsage: missing shop GID for App Events");
      return;
    }

    await reportAppPricingEvents(latest, shopGid, periodEndIso, visitorCount, state);
  } catch (error) {
    console.error("reportVisitorUsage", error);
  }
}

function compactShopId(gid: string): string {
  return gid.replace(/\D+/g, "").slice(-12) || "shop";
}

function periodKey(iso: string): string {
  return iso.slice(0, 10);
}

async function reportAppPricingEvents(
  shop: ShopRecord,
  shopGid: string,
  periodEndIso: string,
  visitorCount: number,
  state: UsageState,
): Promise<void> {
  const visitors = Math.max(0, Math.floor(visitorCount));
  const delta = visitors - state.reported_visitors;
  if (delta === 0) {
    if (state.period_end !== shop.settings.billing_usage?.period_end) {
      await saveUsageState(shop, { ...state, reported_visitors: visitors });
    }
    return;
  }

  const sent = await sendAppEvent({
    shopId: shopGid,
    eventHandle: UNIQUE_VISITORS_EVENT,
    value: delta,
    idempotencyKey: `uv:${compactShopId(shopGid)}:${periodKey(periodEndIso)}:${visitors}`,
  });
  if (!sent) return;

  await saveUsageState(shop, {
    ...state,
    period_end: periodEndIso,
    reported_visitors: visitors,
  });
}

async function reportLegacyDollarUsage(
  admin: AdminGraphql,
  shop: ShopRecord,
  input: {
    subscriptionId: string;
    usageLineId: string;
    periodEndIso: string;
    visitorCount: number;
    state: UsageState;
  },
): Promise<void> {
  const expected = Math.min(priceForMonthlyVisitors(input.visitorCount), USAGE_CAP_USD);
  const delta = Math.round((expected - input.state.amount_billed) * 100) / 100;
  if (delta <= 0) {
    if (input.state.period_end !== shop.settings.billing_usage?.period_end) {
      await saveUsageState(shop, {
        ...input.state,
        reported_visitors: input.visitorCount,
      });
    }
    return;
  }

  const createResponse = await admin.graphql(USAGE_RECORD_CREATE, {
    variables: {
      description: `${input.visitorCount} unique visitors this period → $${expected.toFixed(2)}`,
      price: { amount: String(delta), currencyCode: "USD" },
      subscriptionLineItemId: input.usageLineId,
      idempotencyKey: `${input.subscriptionId}:${input.periodEndIso}:${expected.toFixed(2)}`,
    },
  });
  const created = await createResponse.json();
  const errors = created.data?.appUsageRecordCreate?.userErrors ?? [];
  if (errors.length > 0) {
    console.error("appUsageRecordCreate", errors);
    return;
  }

  await saveUsageState(shop, {
    ...input.state,
    period_end: input.periodEndIso,
    amount_billed: expected,
    reported_visitors: input.visitorCount,
  });
}

async function saveUsageState(shop: ShopRecord, state: UsageState) {
  const { error } = await supabase
    .from("shops")
    .update({
      settings: {
        ...shop.settings,
        billing_usage: state,
      },
    })
    .eq("id", shop.id);
  if (error) throw new Error(error.message);
  const { clearShopCache } = await import("./shop.server");
  clearShopCache();
}
