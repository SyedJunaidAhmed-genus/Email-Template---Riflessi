import type { HeadersFunction, LoaderFunctionArgs } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { requireShop } from "../lib/require-shop.server";
import { resolveRange } from "../lib/dates";
import { listCampaigns } from "../lib/campaigns.server";
import { loadGameFacts, loadSliceFacts, loadVariantGameIds } from "../lib/analytics.server";
import { ReportFilterBar } from "../components/report-filters";
import { ReportChrome } from "../components/report-chrome";
import { formatNumber, formatPercent } from "../lib/format";
import { embeddedRedirect } from "../lib/embedded-app.server";
import { legacyReportPath, reportQuery } from "../lib/report-types";
import {
  gameReportConclusion,
  gameReportCsv,
  mergeGameFacts,
  toReportRow,
  type GameFactRow,
} from "../lib/game-report";
import { editorGame } from "@email-popup/games";
import { needsSliceFacts, parseReportFilters, sliceQuery } from "../lib/report-filters";
import { finishCsvExport } from "../lib/report-export.server";

function gameName(id: string): string {
  return editorGame(id)?.meta.name || id;
}

function toFacts(
  rows: Array<{
    variantId: string;
    impressions: number;
    gameStarts: number;
    gameCompletes: number;
    submits: number;
    emails: number;
    attributedRevenue?: number;
    durationBuckets?: number[];
  }>,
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
      attributedRevenue: row.attributedRevenue ?? 0,
      durationBuckets: row.durationBuckets ?? Array(16).fill(0),
    });
  }
  return mergeGameFacts(facts);
}

export async function loadGamesReport({ request }: LoaderFunctionArgs) {
  const { shop } = await requireShop(request);
  const url = new URL(request.url);
  const range = resolveRange(
    url.searchParams.get("range"),
    shop.iana_timezone,
    url.searchParams.get("start"),
    url.searchParams.get("end"),
  );
  const filters = parseReportFilters(url.searchParams);
  const grain = sliceQuery(filters);
  const currency = shop.currency_code || "USD";
  const loadTable = needsSliceFacts(filters) ? loadSliceFacts : loadGameFacts;

  const [campaigns, variants, tableFacts, mobileNew, desktopNew] = await Promise.all([
    listCampaigns(shop.id),
    loadVariantGameIds(shop.id),
    loadTable({
      shopId: shop.id,
      start: range.start,
      end: range.end,
      ...grain,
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

  const rows = toFacts(tableFacts, variants, filters.gameId || null).map((row) => toReportRow(row));
  const conclusion = gameReportConclusion({
    mobileNew: toFacts(mobileNew, variants, null),
    desktopNew: toFacts(desktopNew, variants, null),
  });

  if (url.searchParams.get("export") === "csv") {
    const exported = await finishCsvExport({
      request,
      shopId: shop.id,
      shopDomain: shop.shop_domain,
      filename: `games-${range.start}-${range.end}.csv`,
      kind: "games",
      rowCount: rows.length,
      csv: gameReportCsv(rows),
    });
    if (exported) return exported;
  }

  const gameOptions = [
    ...new Set(variants.map((row) => row.primaryGameId).filter((id): id is string => Boolean(id))),
  ];

  return {
    range,
    filters,
    currency,
    campaigns: campaigns.map((c) => ({ id: c.id, name: c.name })),
    variants: variants.map((v) => ({ id: v.id, name: v.name, campaignId: v.campaignId })),
    gameOptions,
    conclusion,
    queued: url.searchParams.get("queued") === "1",
    rows,
  };
}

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

export type GamesReportData = Exclude<Awaited<ReturnType<typeof loadGamesReport>>, Response>;

export const loader = async ({ request }: LoaderFunctionArgs) => {
  embeddedRedirect(request, legacyReportPath(request, "games"));
};

export function GamesReportView({ data }: { data: GamesReportData }) {
  const csv = reportQuery({
    type: "games",
    rangePreset: data.range.preset,
    start: data.range.start,
    end: data.range.end,
    filters: data.filters,
    extra: { export: "csv" },
  });

  return (
    <ReportChrome type="games" csvHref={`?${csv}`} description={data.conclusion}>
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
        hiddenFields={{ type: "games" }}
      />
      <s-section heading="Results">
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
      </s-section>
    </ReportChrome>
  );
}

export default function GamePerformanceReport() {
  return null;
}

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};
