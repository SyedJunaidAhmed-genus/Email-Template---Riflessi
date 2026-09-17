import { USAGE_PLAN_HANDLE, isUsagePlanHandle, pricingPlansUrl, shopifyAppHandle } from "../constants/billing.ts";

/** Shopify Billing API and App Pricing return params after the merchant approves. */
export function isBillingReturn(url: URL): boolean {
  return (
    url.searchParams.get("subscribed") === "true" ||
    Boolean(url.searchParams.get("charge_id")) ||
    isUsagePlanHandle(url.searchParams.get("plan_handle"))
  );
}

export function billingHomePath(): string {
  return `/app?subscribed=true&plan_handle=${USAGE_PLAN_HANDLE}`;
}

export function hostedPricingPlansUrl(
  shopDomain: string,
  appHandle = shopifyAppHandle(),
): string {
  return pricingPlansUrl(shopDomain, appHandle);
}

/** Keep Shopify billing return params when redirecting inside the embedded app. */
export function withBillingReturnParams(path: string, from: URL): string {
  const next = new URL(path, "https://email-popup.invalid");
  if (from.searchParams.get("subscribed") === "true") {
    next.searchParams.set("subscribed", "true");
  }
  const chargeId = from.searchParams.get("charge_id");
  if (chargeId) next.searchParams.set("charge_id", chargeId);
  if (isUsagePlanHandle(from.searchParams.get("plan_handle"))) {
    next.searchParams.set("plan_handle", USAGE_PLAN_HANDLE);
  }
  return `${next.pathname}${next.search}`;
}

export function unpaidBillingPath(): string {
  return "/app/billing";
}

export function billingGateAction(input: {
  hasPaidPlan: boolean;
  isBillingReturn: boolean;
  onBillingPage: boolean;
}): "allow" | "confirming" | "app-billing" {
  if (input.hasPaidPlan) return "allow";
  if (input.isBillingReturn) return "confirming";
  if (input.onBillingPage) return "allow";
  return "app-billing";
}
