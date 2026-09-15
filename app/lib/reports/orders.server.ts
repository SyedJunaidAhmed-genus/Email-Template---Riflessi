import type { LoaderFunctionArgs } from "react-router";
import { requireShop } from "../require-shop.server";
import { resolveRange } from "../dates";
import { listCampaigns } from "../campaigns.server";
import { loadAttributedOrderRows, loadVariantGameIds } from "../analytics.server";
import { attributedOrderCsv, clipExport } from "../attribution-report";
import { parseReportFilters } from "../report-filters";
import { finishCsvExport } from "../report-export.server";
import { REPORT_EXPORT_INLINE_MAX } from "../report-export";

async function loadOrderReport(request: Request, drivenOnly: boolean) {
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
      drivenOnly,
      limit: REPORT_EXPORT_INLINE_MAX + 1,
    }),
  ]);
  const kind = drivenOnly ? "driven" : "attributed";
  const exported = await finishCsvExport({
    request,
    shopId: shop.id,
    shopDomain: shop.shop_domain,
    filename: `${kind}-orders-${range.start}-${range.end}.csv`,
    kind,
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

export async function loadAttributedReport({ request }: LoaderFunctionArgs) {
  return loadOrderReport(request, false);
}

export async function loadDrivenReport({ request }: LoaderFunctionArgs) {
  return loadOrderReport(request, true);
}
