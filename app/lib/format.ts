export function formatPercent(value: number | null | undefined) {
  const amount = Number(value || 0);
  return `${(amount * 100).toFixed(1)}%`;
}

export function formatSignedPercent(value: number | null | undefined) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return "—";
  const amount = Number(value);
  const sign = amount > 0 ? "+" : "";
  return `${sign}${(amount * 100).toFixed(1)}%`;
}

export function formatNumber(value: number | null | undefined) {
  return new Intl.NumberFormat("en-US").format(Number(value || 0));
}

export function formatMoney(value: number | null | undefined, currency = "USD") {
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: currency || "USD",
      maximumFractionDigits: 0,
    }).format(Number(value || 0));
  } catch {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: "USD",
      maximumFractionDigits: 0,
    }).format(Number(value || 0));
  }
}

export function conversionRate(submits: number, impressions: number): number {
  if (!impressions) return 0;
  return submits / impressions;
}
