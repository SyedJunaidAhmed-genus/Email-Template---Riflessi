import type { LoaderFunctionArgs } from "react-router";
import { requireShop } from "../require-shop.server";
import { resolveRange } from "../dates";
import { listCampaigns } from "../campaigns.server";
import { loadGameFacts, loadSliceFacts, loadVariantGameIds } from "../analytics.server";
import {
  gameReportConclusion,
  gameReportCsv,
  mergeGameFacts,
  toReportRow,
  type GameFactRow,
} from "../game-report";
import { editorGame } from "@email-popup/games";
import { needsSliceFacts, parseReportFilters, sliceQuery } from "../report-filters";
import { finishCsvExport } from "../report-export.server";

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
