/** Shopify Billing API and App Pricing return params after the merchant approves. */
export function isBillingReturn(url: URL): boolean {
  return (
    url.searchParams.get("subscribed") === "true" ||
    Boolean(url.searchParams.get("charge_id")) ||
    Boolean(url.searchParams.get("plan_handle"))
  );
}

export function billingHomePath(): string {
  return "/app?subscribed=true";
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
