import type { LoaderFunctionArgs } from "react-router";
import { requireShop } from "../require-shop.server";
import { resolveRange } from "../dates";
import { listRewards } from "../rewards.server";
import { listCampaigns } from "../campaigns.server";
import { loadCodeFacts, loadShopOrderTotals, loadVariantGameIds } from "../analytics.server";
import {
  baselineAov,
  clipExport,
  codePerformanceCsv,
  mergeCodeFacts,
  toCodePerformance,
} from "../attribution-report";
import { parseReportFilters, hasCodeSliceFilters, sliceQuery, variantsMatchingFilters } from "../report-filters";
import { finishCsvExport } from "../report-export.server";

export async function loadCodesReport({ request }: LoaderFunctionArgs) {
  const { shop } = await requireShop(request);
  const url = new URL(request.url);
  const range = resolveRange(
    url.searchParams.get("range"),
    shop.iana_timezone,
    url.searchParams.get("start"),
    url.searchParams.get("end"),
  );
  const filters = parseReportFilters(url.searchParams);
  const currency = shop.currency_code || "USD";
  const [rewards, store, campaigns, variants] = await Promise.all([
    listRewards(shop.id),
    loadShopOrderTotals(shop.id, range.start, range.end),
    listCampaigns(shop.id),
    loadVariantGameIds(shop.id),
  ]);
  const matching = variantsMatchingFilters(variants, filters);
  const facts = await loadCodeFacts({
    shopId: shop.id,
    start: range.start,
    end: range.end,
    sliced: hasCodeSliceFilters(filters),
    ...sliceQuery(filters),
    variantIds: filters.gameId ? matching.map((row) => row.id) : undefined,
  });
  const names = Object.fromEntries(rewards.map((row) => [row.id, row.name]));
  const rows = toCodePerformance(mergeCodeFacts(facts), names, baselineAov(store.orders, store.revenue));
  if (url.searchParams.get("export") === "csv") {
    const exported = await finishCsvExport({
      request,
      shopId: shop.id,
      shopDomain: shop.shop_domain,
      filename: `codes-${range.start}-${range.end}.csv`,
      kind: "codes",
      rowCount: rows.length,
      csv: codePerformanceCsv(rows),
    });
    if (exported) return exported;
  }
  const clipped = clipExport(rows);
  return {
    range,
    filters,
    campaigns: campaigns.map((c) => ({ id: c.id, name: c.name })),
    variants: variants.map((v) => ({ id: v.id, name: v.name, campaignId: v.campaignId })),
    gameOptions: [...new Set(variants.map((v) => v.primaryGameId).filter((id): id is string => Boolean(id)))],
    currency,
    truncated: clipped.truncated,
    queued: url.searchParams.get("queued") === "1",
    storeAov: baselineAov(store.orders, store.revenue),
    rows: clipped.rows,
  };
}
