import type { LoaderFunctionArgs } from "react-router";
import { requireShop } from "../require-shop.server";
import { resolveRange } from "../dates";
import { listCampaigns } from "../campaigns.server";
import { loadGameFacts, loadSliceFacts, loadStepFacts, loadVariantFunnels } from "../analytics.server";
import {
  buildFunnel,
  funnelCsv,
  largestDrop,
  parseFunnelSteps,
} from "../funnel";
import { needsSliceFacts, parseReportFilters, sliceQuery, variantsMatchingFilters, hasDimensionFilters } from "../report-filters";
import { finishCsvExport } from "../report-export.server";

export async function loadFunnelReport({ request }: LoaderFunctionArgs) {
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
  const requestedVariant = filters.variantId;
  const loadTable = needsSliceFacts(filters) ? loadSliceFacts : loadGameFacts;

  const [campaigns, variants, gameFacts] = await Promise.all([
    listCampaigns(shop.id),
    loadVariantFunnels(shop.id),
    loadTable({
      shopId: shop.id,
      start: range.start,
      end: range.end,
      ...grain,
    }),
  ]);

  const visibleVariants = variantsMatchingFilters(variants, filters);
  const withImpressions = gameFacts.find(
    (row) => row.impressions > 0 && visibleVariants.some((variant) => variant.id === row.variantId),
  );
  const variantId =
    (requestedVariant && visibleVariants.some((row) => row.id === requestedVariant)
      ? requestedVariant
      : "") ||
    withImpressions?.variantId ||
    visibleVariants[0]?.id ||
    "";

  const selected = visibleVariants.find((row) => row.id === variantId) ?? null;
  // variants.funnel_steps is denormalised on publish (SPEC 15.5). Do not parse documents here.
  const factsForVariant = gameFacts.find((row) => row.variantId === variantId);
  const stepFacts = variantId
    ? await loadStepFacts({
        shopId: shop.id,
        start: range.start,
        end: range.end,
        device: filters.device,
        visitorType: filters.visitorType,
        variantId,
        sliced: hasDimensionFilters(filters),
        country: grain.country,
        utmSource: grain.utmSource,
        utmMedium: grain.utmMedium,
        utmCampaign: grain.utmCampaign,
        pageType: grain.pageType,
      })
    : {};

  const hops = selected
    ? buildFunnel({
        impressions: factsForVariant?.impressions ?? 0,
        gameStarts: factsForVariant?.gameStarts ?? 0,
        gameCompletes: factsForVariant?.gameCompletes ?? 0,
        steps: parseFunnelSteps(selected.funnelSteps),
        stepFacts,
      })
    : [];
  const drop = largestDrop(hops);

  if (url.searchParams.get("export") === "csv") {
    const exported = await finishCsvExport({
      request,
      shopId: shop.id,
      shopDomain: shop.shop_domain,
      filename: `funnel-${range.start}-${range.end}.csv`,
      kind: "funnel",
      rowCount: hops.length,
      csv: funnelCsv(hops),
    });
    if (exported) return exported;
  }

  return {
    range,
    filters,
    campaigns: campaigns.map((c) => ({ id: c.id, name: c.name })),
    variants: visibleVariants.map((v) => ({ id: v.id, name: v.name, campaignId: v.campaignId })),
    gameOptions: [
      ...new Set(variants.map((row) => row.primaryGameId).filter((id): id is string => Boolean(id))),
    ],
    hops,
    queued: url.searchParams.get("queued") === "1",
    drop: drop
      ? { key: drop.key, label: drop.label, dropOff: drop.dropOff }
      : null,
  };
}
