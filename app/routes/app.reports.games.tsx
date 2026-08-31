import type { HeadersFunction, LoaderFunctionArgs } from "react-router";
import { Form, useLoaderData } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { requireShop } from "../lib/require-shop.server";
import { resolveRange } from "../lib/dates";
import { listCampaigns } from "../lib/campaigns.server";
import { loadGameFacts, loadVariantGameIds } from "../lib/analytics.server";
import { DateRangeBar } from "../components/ui";
import { formatNumber, formatPercent } from "../lib/format";
import {
  gameReportConclusion,
  gameReportCsv,
  mergeGameFacts,
  parseDeviceGrain,
  parseVisitorGrain,
  toReportRow,
  type GameFactRow,
} from "../lib/game-report";
import { editorGame } from "@email-popup/games";

function gameName(id: string): string {
  return editorGame(id)?.meta.name || id;
}

function toFacts(
  rows: Awaited<ReturnType<typeof loadGameFacts>>,
  games: Awaited<ReturnType<typeof loadVariantGameIds>>,
  gameFilter: string | null,
): GameFactRow[] {
  const byVariant = new Map(games.map((row) => [row.id, row]));
  const facts: GameFactRow[] = [];
  for (const row of rows) {
    const variant = byVariant.get(row.variantId);
    const gameId = variant?.primaryGameId;
    if (!gameId) continue;
    if (gameFilter && gameId !== gameFilter) continue;
    facts.push({
      gameId,
      gameName: gameName(gameId),
      impressions: row.impressions,
      gameStarts: row.gameStarts,
      gameCompletes: row.gameCompletes,
      submits: row.submits,
      emails: row.emails,
      attributedRevenue: row.attributedRevenue,
      durationBuckets: row.durationBuckets,
    });
  }
  return mergeGameFacts(facts);
}

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { shop } = await requireShop(request);
  const url = new URL(request.url);
  const range = resolveRange(
    url.searchParams.get("range"),
    shop.iana_timezone,
    url.searchParams.get("start"),
    url.searchParams.get("end"),
  );
  const device = parseDeviceGrain(url.searchParams.get("device"));
  const visitorType = parseVisitorGrain(url.searchParams.get("visitor"));
  const campaignId = url.searchParams.get("campaign") || "";
  const variantId = url.searchParams.get("variant") || "";
  const gameId = url.searchParams.get("game") || "";
  const currency = shop.currency_code || "USD";

  const [campaigns, variants, tableFacts, moneyFacts, mobileNew, desktopNew] = await Promise.all([
    listCampaigns(shop.id),
    loadVariantGameIds(shop.id),
    loadGameFacts({
      shopId: shop.id,
      start: range.start,
      end: range.end,
      device,
      visitorType,
      campaignId: campaignId || undefined,
      variantId: variantId || undefined,
    }),
    loadGameFacts({
      shopId: shop.id,
      start: range.start,
      end: range.end,
      device: "all",
      visitorType: "all",
      campaignId: campaignId || undefined,
      variantId: variantId || undefined,
    }),
    loadGameFacts({
      shopId: shop.id,
      start: range.start,
      end: range.end,
      device: "mobile",
      visitorType: "new",
    }),
    loadGameFacts({
      shopId: shop.id,
      start: range.start,
      end: range.end,
      device: "desktop",
      visitorType: "new",
    }),
  ]);

  const moneyByGame = new Map(
    toFacts(moneyFacts, variants, gameId || null).map((row) => [row.gameId, row]),
  );
  const rows = toFacts(tableFacts, variants, gameId || null).map((row) => {
    const report = toReportRow(row);
    const money = moneyByGame.get(row.gameId);
    return {
      ...report,
      revenuePerImpression:
        money && money.impressions ? money.attributedRevenue / money.impressions : null,
    };
  });
  const conclusion = gameReportConclusion({
    mobileNew: toFacts(mobileNew, variants, null),
    desktopNew: toFacts(desktopNew, variants, null),
  });

  if (url.searchParams.get("export") === "csv") {
    return new Response(gameReportCsv(rows), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="games-${range.start}-${range.end}.csv"`,
      },
    });
  }

  const gameOptions = [
    ...new Set(variants.map((row) => row.primaryGameId).filter((id): id is string => Boolean(id))),
  ];

  return {
    range,
    device,
    visitorType,
    campaignId,
    variantId,
    gameId,
    currency,
    campaigns: campaigns.map((c) => ({ id: c.id, name: c.name })),
    variants: variants.map((v) => ({ id: v.id, name: v.name, campaignId: v.campaignId })),
    gameOptions,
    conclusion,
    rows,
  };
};

function formatRpi(value: number, currency: string): string {
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: currency || "USD",
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(value);
  } catch {
    return `$${value.toFixed(2)}`;
  }
}

function formatMs(ms: number | null): string {
  if (ms == null) return "—";
  if (ms < 1000) return `${Math.round(ms)} ms`;
  return `${(ms / 1000).toFixed(1)} s`;
}

export default function GamePerformanceReport() {
  const data = useLoaderData<typeof loader>();
  const hidden: Record<string, string> = {
    device: data.device,
    visitor: data.visitorType,
  };
  if (data.campaignId) hidden.campaign = data.campaignId;
  if (data.variantId) hidden.variant = data.variantId;
  if (data.gameId) hidden.game = data.gameId;

  const csv = new URLSearchParams({
    range: data.range.preset,
    device: data.device,
    visitor: data.visitorType,
    export: "csv",
  });
  if (data.range.preset === "custom") {
    csv.set("start", data.range.start);
    csv.set("end", data.range.end);
  }
  if (data.campaignId) csv.set("campaign", data.campaignId);
  if (data.variantId) csv.set("variant", data.variantId);
  if (data.gameId) csv.set("game", data.gameId);

  return (
    <s-page heading="Game performance">
      <s-stack direction="block" gap="base">
        <s-paragraph>
          <s-link href="/app/reports/funnel">Funnel</s-link>
        </s-paragraph>
        <s-paragraph>{data.conclusion}</s-paragraph>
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
                  {gameName(id)}
                </s-option>
              ))}
            </s-select>
            <s-select name="device" label="Device" value={data.device}>
              <s-option value="all">All devices</s-option>
              <s-option value="mobile">Mobile</s-option>
              <s-option value="desktop">Desktop</s-option>
              <s-option value="tablet">Tablet</s-option>
            </s-select>
            <s-select name="visitor" label="Visitor" value={data.visitorType}>
              <s-option value="all">All visitors</s-option>
              <s-option value="new">New</s-option>
              <s-option value="returning">Returning</s-option>
            </s-select>
            <s-button type="submit" variant="primary">
              Apply
            </s-button>
          </s-stack>
        </Form>
        <s-link href={`?${csv.toString()}`}>Export CSV</s-link>
        {data.rows.length === 0 ? (
          <s-paragraph>No game impressions in this range.</s-paragraph>
        ) : (
          <s-table>
            <s-table-header-row>
              <s-table-header>Game</s-table-header>
              <s-table-header>Impressions</s-table-header>
              <s-table-header>Game start rate</s-table-header>
              <s-table-header>Completion rate</s-table-header>
              <s-table-header>Submit rate</s-table-header>
              <s-table-header>Email rate</s-table-header>
              <s-table-header>Revenue per impression</s-table-header>
              <s-table-header>Median time to complete</s-table-header>
            </s-table-header-row>
            <s-table-body>
              {data.rows.map((row) => (
                <s-table-row key={row.gameId}>
                  <s-table-cell>{row.gameName}</s-table-cell>
                  <s-table-cell>{formatNumber(row.impressions)}</s-table-cell>
                  <s-table-cell>{formatPercent(row.startRate)}</s-table-cell>
                  <s-table-cell>{formatPercent(row.completionRate)}</s-table-cell>
                  <s-table-cell>{formatPercent(row.submitRate)}</s-table-cell>
                  <s-table-cell>{formatPercent(row.emailRate)}</s-table-cell>
                  <s-table-cell>
                    {row.revenuePerImpression == null
                      ? "—"
                      : formatRpi(row.revenuePerImpression, data.currency)}
                  </s-table-cell>
                  <s-table-cell>{formatMs(row.medianCompleteMs)}</s-table-cell>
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
