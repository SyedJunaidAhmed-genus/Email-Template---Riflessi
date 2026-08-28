export const STARTER_PLAN = "Starter";
export const GROWTH_PLAN = "Growth";
export const UNLIMITED_PLAN = "Unlimited";

export const STARTER_ANNUAL = "Starter (Annual)";
export const GROWTH_ANNUAL = "Growth (Annual)";
export const UNLIMITED_ANNUAL = "Unlimited (Annual)";

export const MONTHLY_PLANS = [STARTER_PLAN, GROWTH_PLAN, UNLIMITED_PLAN] as const;
export const ANNUAL_PLANS = [
  STARTER_ANNUAL,
  GROWTH_ANNUAL,
  UNLIMITED_ANNUAL,
] as const;

export const ALL_PLANS = [...MONTHLY_PLANS, ...ANNUAL_PLANS] as const;

export const ANNUAL_DISCOUNT = 0.2;

export const PLAN_PRICES_MONTHLY: Record<string, number> = {
  [STARTER_PLAN]: 29,
  [GROWTH_PLAN]: 79,
  [UNLIMITED_PLAN]: 149,
};

export function annualPrice(monthlyPrice: number): number {
  return Math.round(monthlyPrice * 12 * (1 - ANNUAL_DISCOUNT));
}

export const PLAN_PRICES_ANNUAL: Record<string, number> = {
  [STARTER_ANNUAL]: annualPrice(PLAN_PRICES_MONTHLY[STARTER_PLAN]),
  [GROWTH_ANNUAL]: annualPrice(PLAN_PRICES_MONTHLY[GROWTH_PLAN]),
  [UNLIMITED_ANNUAL]: annualPrice(PLAN_PRICES_MONTHLY[UNLIMITED_PLAN]),
};

export type PlanName = (typeof ALL_PLANS)[number];
export type MonthlyPlanName = (typeof MONTHLY_PLANS)[number];
export type AnnualPlanName = (typeof ANNUAL_PLANS)[number];

export function monthlyEquivalent(annualPriceValue: number): number {
  return Math.round((annualPriceValue / 12) * 100) / 100;
}

export function toAnnualPlan(monthlyPlan: MonthlyPlanName): AnnualPlanName {
  const map: Record<MonthlyPlanName, AnnualPlanName> = {
    [STARTER_PLAN]: STARTER_ANNUAL,
    [GROWTH_PLAN]: GROWTH_ANNUAL,
    [UNLIMITED_PLAN]: UNLIMITED_ANNUAL,
  };
  return map[monthlyPlan];
}

export function isAnnualPlan(planName: string): boolean {
  return planName.includes("(Annual)");
}
