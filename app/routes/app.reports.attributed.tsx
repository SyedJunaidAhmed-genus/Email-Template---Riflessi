import type { HeadersFunction, LoaderFunctionArgs } from "react-router";
import { Form, useLoaderData } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { requireShop } from "../lib/require-shop.server";
import { resolveRange } from "../lib/dates";
import { listCampaigns } from "../lib/campaigns.server";
import { loadAttributedOrderRows, loadVariantGameIds } from "../lib/analytics.server";
import { DateRangeBar } from "../components/ui";
import { ReportNav } from "../components/report-nav";
import { formatNumber } from "../lib/format";
import {
  attributedOrderCsv,
  clipExport,
  REPORT_EXPORT_MAX,
} from "../lib/attribution-report";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { shop } = await requireShop(request);
  const url = new URL(request.url);
  const range = resolveRange(
    url.searchParams.get("range"),
    shop.iana_timezone,
    url.searchParams.get("start"),
    url.searchParams.get("end"),
  );
  const campaignId = url.searchParams.get("campaign") || "";
  const variantId = url.searchParams.get("variant") || "";
  const gameId = url.searchParams.get("game") || "";
  const [campaigns, variants, loaded] = await Promise.all([
    listCampaigns(shop.id),
    loadVariantGameIds(shop.id),
    loadAttributedOrderRows({
      shopId: shop.id,
      start: range.start,
      end: range.end,
      campaignId: campaignId || undefined,
      variantId: variantId || undefined,
      gameId: gameId || undefined,
      drivenOnly: false,
      limit: REPORT_EXPORT_MAX + 1,
    }),
  ]);
  const { rows, truncated } = clipExport(loaded);
  if (url.searchParams.get("export") === "csv") {
    return new Response(attributedOrderCsv(rows), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="attributed-orders-${range.start}-${range.end}.csv"`,
      },
    });
  }
  return {
    range,
    campaignId,
    variantId,
    gameId,
    currency: shop.currency_code || "USD",
    truncated,
    campaigns: campaigns.map((c) => ({ id: c.id, name: c.name })),
    variants: variants.map((v) => ({ id: v.id, name: v.name, campaignId: v.campaignId })),
    gameOptions: [...new Set(variants.map((v) => v.primaryGameId).filter((id): id is string => Boolean(id)))],
    rows,
  };
};

function money(value: number, currency: string): string {
  try {
    return new Intl.NumberFormat("en-US", { style: "currency", currency, minimumFractionDigits: 2 }).format(value);
  } catch {
    return `$${value.toFixed(2)}`;
  }
}

export default function AttributedOrdersReport() {
  const data = useLoaderData<typeof loader>();
  const hidden: Record<string, string> = {};
  if (data.campaignId) hidden.campaign = data.campaignId;
  if (data.variantId) hidden.variant = data.variantId;
  if (data.gameId) hidden.game = data.gameId;
  const csv = new URLSearchParams({ range: data.range.preset, export: "csv" });
  if (data.range.preset === "custom") {
    csv.set("start", data.range.start);
    csv.set("end", data.range.end);
  }
  if (data.campaignId) csv.set("campaign", data.campaignId);
  if (data.variantId) csv.set("variant", data.variantId);
  if (data.gameId) csv.set("game", data.gameId);

  return (
    <s-page heading="Attributed orders">
      <s-stack direction="block" gap="base">
        <ReportNav current="/app/reports/attributed" />
        <s-paragraph>
          Orders from people who signed up through a popup, whether or not they used the code.
        </s-paragraph>
        {data.truncated ? (
          <s-banner tone="warning" heading="Export capped">
            Showing the first {formatNumber(REPORT_EXPORT_MAX)} rows. Larger exports are not streamed from this page.
          </s-banner>
        ) : null}
        <DateRangeBar
          preset={data.range.preset}
          start={data.range.start}
          end={data.range.end}
          compareStart={data.range.compareStart}
          compareEnd={data.range.compareEnd}
          hiddenFields={hidden}
        />
        <Form method="get">
          <input type="hidden" name="range" value={data.range.preset} />
          {data.range.preset === "custom" ? (
            <>
              <input type="hidden" name="start" value={data.range.start} />
              <input type="hidden" name="end" value={data.range.end} />
            </>
          ) : null}
          <s-stack direction="inline" gap="base" alignItems="end">
            <s-select name="campaign" label="Campaign" value={data.campaignId}>
              <s-option value="">All campaigns</s-option>
              {data.campaigns.map((campaign) => (
                <s-option key={campaign.id} value={campaign.id}>
                  {campaign.name}
                </s-option>
              ))}
            </s-select>
            <s-select name="variant" label="Variant" value={data.variantId}>
              <s-option value="">All variants</s-option>
              {data.variants.map((variant) => (
                <s-option key={variant.id} value={variant.id}>
                  {variant.name}
                </s-option>
              ))}
            </s-select>
            <s-select name="game" label="Game" value={data.gameId}>
              <s-option value="">All games</s-option>
              {data.gameOptions.map((id) => (
                <s-option key={id} value={id}>
                  {id}
                </s-option>
              ))}
            </s-select>
            <s-button type="submit" variant="primary">
              Apply
            </s-button>
          </s-stack>
        </Form>
        <s-link href={`?${csv.toString()}`}>Export CSV</s-link>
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
      </s-stack>
    </s-page>
  );
}

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};
