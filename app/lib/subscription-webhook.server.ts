import { invalidateBillingContext } from "./billing.server";
import { clearShopPlan, getShopByDomain, updateShopPlan } from "./shop.server";
import {
  parseSubscriptionPrice,
  parseSubscriptionWebhookPayload,
  recordBillingHistory,
  subscriptionStatusGrantsAccess,
  subscriptionStatusRevokesAccess,
  type AppSubscriptionWebhookPayload,
} from "./billing-history.server";

export async function handleAppSubscriptionUpdate(
  shopDomain: string,
  payload: unknown,
) {
  const sub = parseSubscriptionWebhookPayload(payload);
  if (!sub?.status) return;

  await recordBillingHistory({
    shopDomain,
    subscriptionId: sub.admin_graphql_api_id ?? null,
    planName: sub.name ?? null,
    status: sub.status,
    price: parseSubscriptionPrice(sub.price),
    currency: sub.currency ?? null,
    interval: sub.interval ?? null,
    eventSource: "webhook",
    rawPayload: payload,
  });

  await applySubscriptionState(shopDomain, sub);
  invalidateBillingContext(shopDomain);
}

async function applySubscriptionState(
  shopDomain: string,
  sub: AppSubscriptionWebhookPayload,
) {
  if (subscriptionStatusGrantsAccess(sub.status) && sub.name) {
    await updateShopPlan(shopDomain, sub.name, sub.admin_graphql_api_id);
    try {
      const shop = await getShopByDomain(shopDomain);
      if (shop) {
        const { unauthenticated } = await import("../shopify.server");
        const { admin } = await unauthenticated.admin(shopDomain);
        const { reportVisitorUsage, ensureBillingUsageJob } = await import(
          "./billing-usage.server"
        );
        await reportVisitorUsage(admin, shop);
        await ensureBillingUsageJob({
          shopId: shop.id,
          shopDomain,
        });
      }
    } catch (error) {
      console.error("reportVisitorUsage after subscription update", error);
    }
    return;
  }

  if (subscriptionStatusRevokesAccess(sub.status)) {
    await clearShopPlan(shopDomain);
  }
}
