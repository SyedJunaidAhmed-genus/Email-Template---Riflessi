import type { HeadersFunction, LoaderFunctionArgs } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { requireShop } from "../lib/require-shop.server";
import { resolveRange } from "../lib/dates";
import { listRewards } from "../lib/rewards.server";
import { listCampaigns } from "../lib/campaigns.server";
import {
  loadCodeFacts,
  loadShopOrderTotals,
  loadVariantGameIds,
} from "../lib/analytics.server";
import { ReportFilterBar } from "../components/report-filters";
import { ReportChrome } from "../components/report-chrome";
import { formatNumber, formatPercent } from "../lib/format";
import { embeddedRedirect } from "../lib/embedded-app.server";
import { legacyReportPath, reportQuery } from "../lib/report-types";
import {
  baselineAov,
  clipExport,
  codePerformanceCsv,
  mergeCodeFacts,
  REPORT_EXPORT_MAX,
  toCodePerformance,
} from "../lib/attribution-report";
import { parseReportFilters, hasCodeSliceFilters, sliceQuery, variantsMatchingFilters } from "../lib/report-filters";
import { finishCsvExport } from "../lib/report-export.server";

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

function money(value: number, currency: string): string {
  try {
    return new Intl.NumberFormat("en-US", { style: "currency", currency, minimumFractionDigits: 2 }).format(value);
  } catch {
    return `$${value.toFixed(2)}`;
  }
}

export type CodesReportData = Exclude<Awaited<ReturnType<typeof loadCodesReport>>, Response>;

export const loader = async ({ request }: LoaderFunctionArgs) => {
  embeddedRedirect(request, legacyReportPath(request, "codes"));
};

export function CodesReportView({ data }: { data: CodesReportData }) {
  const csv = reportQuery({
    type: "codes",
    rangePreset: data.range.preset,
    start: data.range.start,
    end: data.range.end,
    filters: data.filters,
    extra: { export: "csv" },
  });
  const description = `Issued, redeemed, redemption rate, revenue, and average order value per reward, next to the store baseline AOV${
    data.storeAov == null ? "" : ` (${money(data.storeAov, data.currency)})`
  }.`;

  return (
    <ReportChrome type="codes" csvHref={`?${csv}`} description={description}>
      {data.truncated ? (
        <s-banner tone="warning" heading="Export capped">
          Showing the first {formatNumber(REPORT_EXPORT_MAX)} rows. Export CSV emails a download link when the full
          file is over 5,000 rows.
        </s-banner>
      ) : null}
      <ReportFilterBar
        preset={data.range.preset}
        start={data.range.start}
        end={data.range.end}
        compareStart={data.range.compareStart}
        compareEnd={data.range.compareEnd}
        filters={data.filters}
        campaigns={data.campaigns}
        variants={data.variants}
        games={data.gameOptions}
        queued={data.queued}
        hiddenFields={{ type: "codes" }}
      />
      <s-section heading="Results">
        {data.rows.length === 0 ? (
          <s-paragraph>No codes issued in this range.</s-paragraph>
        ) : (
          <s-table>
            <s-table-header-row>
              <s-table-header>Reward</s-table-header>
              <s-table-header>Issued</s-table-header>
              <s-table-header>Redeemed</s-table-header>
              <s-table-header>Redemption rate</s-table-header>
              <s-table-header>Revenue</s-table-header>
              <s-table-header>Average order value</s-table-header>
              <s-table-header>Store baseline AOV</s-table-header>
            </s-table-header-row>
            <s-table-body>
              {data.rows.map((row) => (
                <s-table-row key={row.rewardId}>
                  <s-table-cell>{row.rewardName}</s-table-cell>
                  <s-table-cell>{formatNumber(row.issued)}</s-table-cell>
                  <s-table-cell>{formatNumber(row.redeemed)}</s-table-cell>
                  <s-table-cell>{formatPercent(row.redemptionRate)}</s-table-cell>
                  <s-table-cell>{money(row.revenue, data.currency)}</s-table-cell>
                  <s-table-cell>
                    {row.averageOrderValue == null ? "—" : money(row.averageOrderValue, data.currency)}
                  </s-table-cell>
                  <s-table-cell>
                    {row.baselineAov == null ? "—" : money(row.baselineAov, data.currency)}
                  </s-table-cell>
                </s-table-row>
              ))}
            </s-table-body>
          </s-table>
        )}
      </s-section>
    </ReportChrome>
  );
}

export default function CodePerformanceReport() {
  return null;
}

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};
