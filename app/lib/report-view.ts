import type { ReportFilters } from "./report-filters.ts";

export type ReportChoice = { id: string; name: string; campaignId?: string };

export type ReportPageMeta = {
  range: {
    preset: string;
    start: string;
    end: string;
    compareStart?: string;
    compareEnd?: string;
  };
  filters: ReportFilters;
  campaigns: ReportChoice[];
  variants: ReportChoice[];
  queued: boolean;
};

export function reportMoney(value: number, currency: string): string {
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
      minimumFractionDigits: 2,
    }).format(value);
  } catch {
    return `$${value.toFixed(2)}`;
  }
}
