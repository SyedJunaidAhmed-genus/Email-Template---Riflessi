import type { HeadersFunction, LoaderFunctionArgs } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { requireShop } from "../lib/require-shop.server";
import { resolveRange } from "../lib/dates";
import { listCampaigns } from "../lib/campaigns.server";
import { loadLtvFacts, loadVariantGameIds } from "../lib/analytics.server";
import { ReportFilterBar } from "../components/report-filters";
import { ReportChrome } from "../components/report-chrome";
import { formatNumber } from "../lib/format";
import { embeddedRedirect } from "../lib/embedded-app.server";
import { legacyReportPath, reportQuery } from "../lib/report-types";
import { clipExport, ltvCsv, ltvPerSubscriber, mergeLtvFacts, REPORT_EXPORT_MAX } from "../lib/attribution-report";
import { parseReportFilters, sliceQuery } from "../lib/report-filters";
import { finishCsvExport } from "../lib/report-export.server";
import { editorGame } from "@email-popup/games";

export async function loadLtvReport({ request }: LoaderFunctionArgs) {
  const { shop } = await requireShop(request);
  const url = new URL(request.url);
  const range = resolveRange(
    url.searchParams.get("range"),
    shop.iana_timezone,
    url.searchParams.get("start"),
    url.searchParams.get("end"),
  );
  const filters = parseReportFilters(url.searchParams);
  const [campaigns, variants, facts] = await Promise.all([
    listCampaigns(shop.id),
    loadVariantGameIds(shop.id),
    loadLtvFacts({
      shopId: shop.id,
      start: range.start,
      end: range.end,
      campaignId: filters.campaignId || undefined,
      variantId: filters.variantId || undefined,
      gameId: filters.gameId || undefined,
      ...sliceQuery(filters),
    }),
  ]);
  const rows = mergeLtvFacts(facts).map((row) => ({
    ...row,
    gameName: editorGame(row.gameId)?.meta.name || row.gameId || "—",
    ltv: ltvPerSubscriber(row),
  }));
  if (url.searchParams.get("export") === "csv") {
    const exported = await finishCsvExport({
      request,
      shopId: shop.id,
      shopDomain: shop.shop_domain,
      filename: `ltv-${range.start}-${range.end}.csv`,
      kind: "ltv",
      rowCount: rows.length,
      csv: ltvCsv(rows),
    });
    if (exported) return exported;
  }
  const clipped = clipExport(rows);
  return {
    range,
    filters,
    currency: shop.currency_code || "USD",
    truncated: clipped.truncated,
    queued: url.searchParams.get("queued") === "1",
    campaigns: campaigns.map((c) => ({ id: c.id, name: c.name })),
    variants: variants.map((v) => ({ id: v.id, name: v.name, campaignId: v.campaignId })),
    gameOptions: [...new Set(variants.map((v) => v.primaryGameId).filter((id): id is string => Boolean(id)))],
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

export type LtvReportData = Exclude<Awaited<ReturnType<typeof loadLtvReport>>, Response>;

export const loader = async ({ request }: LoaderFunctionArgs) => {
  embeddedRedirect(request, legacyReportPath(request, "ltv"));
};

export function LtvReportView({ data }: { data: LtvReportData }) {
  const csv = reportQuery({
    type: "ltv",
    rangePreset: data.range.preset,
    start: data.range.start,
    end: data.range.end,
    filters: data.filters,
    extra: { export: "csv" },
  });

  return (
    <ReportChrome type="ltv" csvHref={`?${csv}`}>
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
        hiddenFields={{ type: "ltv" }}
      />
      <s-section heading="Results">
        {data.rows.length === 0 ? (
          <s-paragraph>No attributed customers in this range.</s-paragraph>
        ) : (
          <s-table>
            <s-table-header-row>
              <s-table-header>Capture month</s-table-header>
              <s-table-header>Campaign</s-table-header>
              <s-table-header>Game</s-table-header>
              <s-table-header>Subscribers</s-table-header>
              <s-table-header>Orders</s-table-header>
              <s-table-header>Revenue</s-table-header>
              <s-table-header>LTV</s-table-header>
            </s-table-header-row>
            <s-table-body>
              {data.rows.map((row) => (
                <s-table-row key={`${row.captureMonth}:${row.campaignId}:${row.gameId}`}>
                  <s-table-cell>{row.captureMonth}</s-table-cell>
                  <s-table-cell>{row.campaignName || "—"}</s-table-cell>
                  <s-table-cell>{row.gameName}</s-table-cell>
                  <s-table-cell>{formatNumber(row.subscribers)}</s-table-cell>
                  <s-table-cell>{formatNumber(row.orders)}</s-table-cell>
                  <s-table-cell>{money(row.revenue, data.currency)}</s-table-cell>
                  <s-table-cell>{money(row.ltv, data.currency)}</s-table-cell>
                </s-table-row>
              ))}
            </s-table-body>
          </s-table>
        )}
      </s-section>
    </ReportChrome>
  );
}

export default function LtvReport() {
  return null;
}

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};
