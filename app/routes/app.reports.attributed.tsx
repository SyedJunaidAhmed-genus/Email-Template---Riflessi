import type { HeadersFunction, LoaderFunctionArgs } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { requireShop } from "../lib/require-shop.server";
import { resolveRange } from "../lib/dates";
import { listCampaigns } from "../lib/campaigns.server";
import { loadAttributedOrderRows, loadVariantGameIds } from "../lib/analytics.server";
import { ReportFilterBar } from "../components/report-filters";
import { ReportChrome } from "../components/report-chrome";
import { formatNumber } from "../lib/format";
import { embeddedRedirect } from "../lib/embedded-app.server";
import { legacyReportPath, reportQuery } from "../lib/report-types";
import {
  attributedOrderCsv,
  clipExport,
  REPORT_EXPORT_MAX,
} from "../lib/attribution-report";
import { parseReportFilters } from "../lib/report-filters";
import { finishCsvExport } from "../lib/report-export.server";
import { REPORT_EXPORT_INLINE_MAX } from "../lib/report-export";

export async function loadAttributedReport({ request }: LoaderFunctionArgs) {
  const { shop } = await requireShop(request);
  const url = new URL(request.url);
  const range = resolveRange(
    url.searchParams.get("range"),
    shop.iana_timezone,
    url.searchParams.get("start"),
    url.searchParams.get("end"),
  );
  const filters = parseReportFilters(url.searchParams);
  const [campaigns, variants, loaded] = await Promise.all([
    listCampaigns(shop.id),
    loadVariantGameIds(shop.id),
    loadAttributedOrderRows({
      shopId: shop.id,
      start: range.start,
      end: range.end,
      campaignId: filters.campaignId || undefined,
      variantId: filters.variantId || undefined,
      gameId: filters.gameId || undefined,
      country: filters.country || undefined,
      pageType: filters.pageType || undefined,
      utmSource: filters.utmSource || undefined,
      utmMedium: filters.utmMedium || undefined,
      utmCampaign: filters.utmCampaign || undefined,
      device: filters.device !== "all" ? filters.device : undefined,
      visitorType: filters.visitorType !== "all" ? filters.visitorType : undefined,
      drivenOnly: false,
      limit: REPORT_EXPORT_INLINE_MAX + 1,
    }),
  ]);
  const exported = await finishCsvExport({
    request,
    shopId: shop.id,
    shopDomain: shop.shop_domain,
    filename: `attributed-orders-${range.start}-${range.end}.csv`,
    kind: "attributed",
    rowCount: loaded.length,
    csv: url.searchParams.get("export") === "csv" ? attributedOrderCsv(loaded) : "",
  });
  if (exported) return exported;
  const { rows, truncated } = clipExport(loaded);
  return {
    range,
    filters,
    currency: shop.currency_code || "USD",
    truncated,
    campaigns: campaigns.map((c) => ({ id: c.id, name: c.name })),
    variants: variants.map((v) => ({ id: v.id, name: v.name, campaignId: v.campaignId })),
    gameOptions: [...new Set(variants.map((v) => v.primaryGameId).filter((id): id is string => Boolean(id)))],
    queued: url.searchParams.get("queued") === "1",
    rows,
  };
}

function money(value: number, currency: string): string {
  try {
    return new Intl.NumberFormat("en-US", { style: "currency", currency, minimumFractionDigits: 2 }).format(value);
  } catch {
    return `$${value.toFixed(2)}`;
  }
}

export type AttributedReportData = Exclude<Awaited<ReturnType<typeof loadAttributedReport>>, Response>;

export const loader = async ({ request }: LoaderFunctionArgs) => {
  embeddedRedirect(request, legacyReportPath(request, "attributed"));
};

export function AttributedReportView({ data }: { data: AttributedReportData }) {
  const csv = reportQuery({
    type: "attributed",
    rangePreset: data.range.preset,
    start: data.range.start,
    end: data.range.end,
    filters: data.filters,
    extra: { export: "csv" },
  });

  return (
    <ReportChrome type="attributed" csvHref={`?${csv}`}>
      {data.truncated ? (
        <s-banner tone="info" heading="Large table">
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
        hiddenFields={{ type: "attributed" }}
      />
      <s-section heading="Results">
        {data.rows.length === 0 ? (
          <s-paragraph>No attributed orders in this range.</s-paragraph>
        ) : (
          <s-table>
            <s-table-header-row>
              <s-table-header>Order</s-table-header>
              <s-table-header>Date</s-table-header>
              <s-table-header>Subscriber email</s-table-header>
              <s-table-header>Campaign</s-table-header>
              <s-table-header>Variant</s-table-header>
              <s-table-header>Game</s-table-header>
              <s-table-header>Code used</s-table-header>
              <s-table-header>Order total</s-table-header>
            </s-table-header-row>
            <s-table-body>
              {data.rows.map((row) => (
                <s-table-row key={row.shopifyOrderId}>
                  <s-table-cell>{row.shopifyOrderId}</s-table-cell>
                  <s-table-cell>{row.orderedAt.slice(0, 10)}</s-table-cell>
                  <s-table-cell>{row.subscriberEmail || "—"}</s-table-cell>
                  <s-table-cell>{row.campaignName || "—"}</s-table-cell>
                  <s-table-cell>{row.variantName || "—"}</s-table-cell>
                  <s-table-cell>{row.gameId || "—"}</s-table-cell>
                  <s-table-cell>{row.codeUsed || "—"}</s-table-cell>
                  <s-table-cell>{money(row.orderTotal, row.currencyCode || data.currency)}</s-table-cell>
                </s-table-row>
              ))}
            </s-table-body>
          </s-table>
        )}
      </s-section>
    </ReportChrome>
  );
}

export default function AttributedOrdersReport() {
  return null;
}

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};
