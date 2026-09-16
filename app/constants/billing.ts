export const STARTER_PLAN = "Starter";
export const GROWTH_PLAN = "Growth";
export const UNLIMITED_PLAN = "Unlimited";
export const SCALE_PLAN = "Scale";

export const ALL_PLANS = [
  STARTER_PLAN,
  GROWTH_PLAN,
  UNLIMITED_PLAN,
  SCALE_PLAN,
] as const;

/** Public list prices before the 20% launch discount. No free trial. */
export const LIST_PRICES_MONTHLY: Record<(typeof ALL_PLANS)[number], number> = {
  [STARTER_PLAN]: 100,
  [GROWTH_PLAN]: 200,
  [UNLIMITED_PLAN]: 300,
  [SCALE_PLAN]: 400,
};

export const PLAN_PRICE_DISCOUNT = 0.2;

export function discountedMonthlyPrice(listPrice: number): number {
  return Math.round(listPrice * (1 - PLAN_PRICE_DISCOUNT));
}

export const PLAN_PRICES_MONTHLY: Record<string, number> = {
  [STARTER_PLAN]: discountedMonthlyPrice(LIST_PRICES_MONTHLY[STARTER_PLAN]),
  [GROWTH_PLAN]: discountedMonthlyPrice(LIST_PRICES_MONTHLY[GROWTH_PLAN]),
  [UNLIMITED_PLAN]: discountedMonthlyPrice(LIST_PRICES_MONTHLY[UNLIMITED_PLAN]),
  [SCALE_PLAN]: discountedMonthlyPrice(LIST_PRICES_MONTHLY[SCALE_PLAN]),
};

export const PLAN_VISITORS: Record<
  (typeof ALL_PLANS)[number],
  { label: string; cap: string }
> = {
  [STARTER_PLAN]: {
    label: "20,000 visitors/mo",
    cap: "Up to 20,000 monthly visitors",
  },
  [GROWTH_PLAN]: {
    label: "50,000 visitors/mo",
    cap: "Up to 50,000 monthly visitors",
  },
  [UNLIMITED_PLAN]: {
    label: "100k visitors/mo",
    cap: "Up to 100,000 monthly visitors",
  },
  [SCALE_PLAN]: {
    label: "300k visitors/mo",
    cap: "Up to 300,000 monthly visitors",
  },
};

export type PlanName = (typeof ALL_PLANS)[number];
