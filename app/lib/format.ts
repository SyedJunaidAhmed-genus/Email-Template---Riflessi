export function formatPercent(value: number | null | undefined) {
  const amount = Number(value || 0);
  return `${(amount * 100).toFixed(1)}%`;
}

export function formatNumber(value: number | null | undefined) {
  return new Intl.NumberFormat("en-US").format(Number(value || 0));
}

export function conversionRate(submits: number, impressions: number): number {
  if (!impressions) return 0;
  return submits / impressions;
}
