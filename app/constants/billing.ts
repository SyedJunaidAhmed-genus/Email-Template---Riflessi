export const USAGE_PLAN = "Email Popup";
/** Partner Dashboard internal plan handle. Cannot change after save. */
export const USAGE_PLAN_HANDLE = "email-popup";
/** Partner Dashboard usage meter event handle. */
export const UNIQUE_VISITORS_EVENT = "unique_visitors";
export const ALL_PLANS = [USAGE_PLAN] as const;
export type PlanName = (typeof ALL_PLANS)[number];

export function isUsagePlanHandle(handle: string | null | undefined): boolean {
  return handle === USAGE_PLAN_HANDLE;
}

/** App handle in admin URLs (`/apps/<handle>`), not the plan handle. */
export function shopifyAppHandle(): string {
  return process.env.SHOPIFY_APP_HANDLE?.trim() || "email-popup-13";
}

export function pricingPlansUrl(
  shopDomain: string,
  appHandle = shopifyAppHandle(),
): string {
  const storeHandle = shopDomain.replace(/\.myshopify\.com$/i, "");
  return `https://admin.shopify.com/store/${storeHandle}/charges/${appHandle}/pricing_plans`;
}

export const PLAN_PRICE_DISCOUNT = 0.2;

export function discountedMonthlyPrice(listPrice: number): number {
  return Math.round(listPrice * (1 - PLAN_PRICE_DISCOUNT));
}

export const VOLUME_TIERS = [
  {
    id: "20k",
    name: "Starter",
    label: "20,000 visitors/mo",
    visitors: "Up to 20,000 monthly visitors",
    listPrice: 100,
    price: discountedMonthlyPrice(100),
    min: 0,
    max: 20_000,
  },
  {
    id: "50k",
    name: "Growth",
    label: "50,000 visitors/mo",
    visitors: "Up to 50,000 monthly visitors",
    listPrice: 200,
    price: discountedMonthlyPrice(200),
    min: 20_001,
    max: 50_000,
  },
  {
    id: "100k",
    name: "Pro",
    label: "100k visitors/mo",
    visitors: "Up to 100,000 monthly visitors",
    listPrice: 300,
    price: discountedMonthlyPrice(300),
    min: 50_001,
    max: 100_000,
  },
  {
    id: "300k",
    name: "Scale",
    label: "300k visitors/mo",
    visitors: "Up to 300,000 monthly visitors",
    listPrice: 400,
    price: discountedMonthlyPrice(400),
    min: 100_001,
    max: 300_000,
  },
] as const;

export const USAGE_CAP_USD = VOLUME_TIERS[VOLUME_TIERS.length - 1].price;

export const USAGE_TERMS =
  "Monthly charge from unique visitors: $80 (up to 20,000), $160 (up to 50,000), $240 (up to 100,000), $320 (up to 300,000)";

export const PLAN_FEATURES = [
  "All popup templates",
  "Email + SMS capture",
  "Klaviyo sync",
  "Campaign analytics",
  "Email support",
] as const;

export function priceForMonthlyVisitors(visitorCount: number): number {
  const n = Math.max(0, Math.floor(visitorCount));
  if (n <= 20_000) return 80;
  if (n <= 50_000) return 160;
  if (n <= 100_000) return 240;
  return USAGE_CAP_USD;
}

export function volumeTierId(visitorCount: number): string {
  const n = Math.max(0, Math.floor(visitorCount));
  if (n <= 20_000) return "20k";
  if (n <= 50_000) return "50k";
  if (n <= 100_000) return "100k";
  return "300k";
}
