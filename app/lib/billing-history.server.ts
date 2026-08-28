import supabase from "../db.server";
import { getOrCreateShop } from "./shop.server";

export type AppSubscriptionWebhookPayload = {
  admin_graphql_api_id?: string;
  name?: string;
  status?: string;
  admin_graphql_api_shop_id?: string;
  created_at?: string;
  updated_at?: string;
  currency?: string;
  price?: string;
  interval?: string;
  plan_handle?: string;
  capped_amount?: string;
};

export type RecordBillingHistoryInput = {
  shopDomain: string;
  subscriptionId?: string | null;
  planName?: string | null;
  status: string;
  price?: number | null;
  currency?: string | null;
  interval?: string | null;
  eventSource?: string;
  rawPayload?: unknown;
};

export async function recordBillingHistory(input: RecordBillingHistoryInput) {
  const shop = await getOrCreateShop(input.shopDomain);

  const { error } = await supabase.from("billing_history").insert({
    shop_id: shop.id,
    subscription_id: input.subscriptionId ?? null,
    plan_name: input.planName ?? null,
    status: input.status,
    price: input.price ?? null,
    currency: input.currency ?? null,
    interval: input.interval ?? null,
    event_source: input.eventSource ?? "webhook",
    raw_payload: input.rawPayload ?? null,
  });

  if (error) {
    console.error("recordBillingHistory", error);
  }
}

export function parseSubscriptionWebhookPayload(
  payload: unknown,
): AppSubscriptionWebhookPayload | null {
  if (!payload || typeof payload !== "object") return null;
  const root = payload as { app_subscription?: AppSubscriptionWebhookPayload };
  return root.app_subscription ?? null;
}

export function parseSubscriptionPrice(price: string | undefined): number | null {
  if (!price) return null;
  const value = parseFloat(price);
  return Number.isFinite(value) ? value : null;
}

/** Statuses that grant paid app access per Shopify app billing docs. */
export function subscriptionStatusGrantsAccess(status: string | undefined): boolean {
  return status === "ACTIVE";
}

export function subscriptionStatusRevokesAccess(status: string | undefined): boolean {
  return (
    status === "CANCELLED" ||
    status === "EXPIRED" ||
    status === "DECLINED" ||
    status === "FROZEN"
  );
}
