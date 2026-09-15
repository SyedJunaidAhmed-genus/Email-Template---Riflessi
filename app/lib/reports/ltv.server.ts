import type { LoaderFunctionArgs } from "react-router";
import { requireShop } from "../require-shop.server";
import { resolveRange } from "../dates";
import { listCampaigns } from "../campaigns.server";
import { loadLtvFacts, loadVariantGameIds } from "../analytics.server";
import { clipExport, ltvCsv, ltvPerSubscriber, mergeLtvFacts } from "../attribution-report";
import { parseReportFilters, sliceQuery } from "../report-filters";
import { finishCsvExport } from "../report-export.server";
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
