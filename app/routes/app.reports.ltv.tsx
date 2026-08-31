import type { HeadersFunction, LoaderFunctionArgs } from "react-router";
import { Form, useLoaderData } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { requireShop } from "../lib/require-shop.server";
import { resolveRange } from "../lib/dates";
import { listCampaigns } from "../lib/campaigns.server";
import { loadLtvFacts, loadVariantGameIds } from "../lib/analytics.server";
import { DateRangeBar } from "../components/ui";
import { ReportNav } from "../components/report-nav";
import { formatNumber } from "../lib/format";
import { clipExport, ltvCsv, ltvPerSubscriber, REPORT_EXPORT_MAX } from "../lib/attribution-report";
import { editorGame } from "@email-popup/games";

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
  const gameId = url.searchParams.get("game") || "";
  const [campaigns, variants, facts] = await Promise.all([
    listCampaigns(shop.id),
    loadVariantGameIds(shop.id),
    loadLtvFacts({
      shopId: shop.id,
      start: range.start,
      end: range.end,
      campaignId: campaignId || undefined,
      gameId: gameId || undefined,
    }),
  ]);
  const rows = facts.map((row) => ({
    ...row,
    gameName: editorGame(row.gameId)?.meta.name || row.gameId || "—",
    ltv: ltvPerSubscriber(row),
  }));
  const clipped = clipExport(rows);
  if (url.searchParams.get("export") === "csv") {
    return new Response(ltvCsv(clipped.rows), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="ltv-${range.start}-${range.end}.csv"`,
      },
    });
  }
  return {
    range,
    campaignId,
    gameId,
    currency: shop.currency_code || "USD",
    truncated: clipped.truncated,
    campaigns: campaigns.map((c) => ({ id: c.id, name: c.name })),
    gameOptions: [...new Set(variants.map((v) => v.primaryGameId).filter((id): id is string => Boolean(id)))],
    rows: clipped.rows,
  };
};

function money(value: number, currency: string): string {
  try {
    return new Intl.NumberFormat("en-US", { style: "currency", currency, minimumFractionDigits: 2 }).format(value);
  } catch {
    return `$${value.toFixed(2)}`;
  }
}

export default function LtvReport() {
  const data = useLoaderData<typeof loader>();
  const hidden: Record<string, string> = {};
  if (data.campaignId) hidden.campaign = data.campaignId;
  if (data.gameId) hidden.game = data.gameId;
  const csv = new URLSearchParams({ range: data.range.preset, export: "csv" });
  if (data.range.preset === "custom") {
    csv.set("start", data.range.start);
    csv.set("end", data.range.end);
  }
  if (data.campaignId) csv.set("campaign", data.campaignId);
  if (data.gameId) csv.set("game", data.gameId);

  return (
    <s-page heading="LTV">
      <s-stack direction="block" gap="base">
        <ReportNav current="/app/reports/ltv" />
        <s-paragraph>
          Attributed revenue and order count since capture, bucketed by capture month, campaign, and game.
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
            <s-select name="game" label="Game" value={data.gameId}>
              <s-option value="">All games</s-option>
              {data.gameOptions.map((id) => (
                <s-option key={id} value={id}>
                  {editorGame(id)?.meta.name || id}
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
      </s-stack>
    </s-page>
  );
}

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};
