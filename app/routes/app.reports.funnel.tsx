import type { HeadersFunction, LoaderFunctionArgs } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { requireShop } from "../lib/require-shop.server";
import { resolveRange } from "../lib/dates";
import { listCampaigns } from "../lib/campaigns.server";
import { loadGameFacts, loadSliceFacts, loadStepFacts, loadVariantFunnels } from "../lib/analytics.server";
import { ReportFilterBar } from "../components/report-filters";
import { ReportChrome } from "../components/report-chrome";
import { formatNumber, formatPercent } from "../lib/format";
import { embeddedRedirect } from "../lib/embedded-app.server";
import { legacyReportPath, reportQuery } from "../lib/report-types";
import {
  buildFunnel,
  funnelCsv,
  largestDrop,
  parseFunnelSteps,
  type FunnelHop,
} from "../lib/funnel";
import { needsSliceFacts, parseReportFilters, sliceQuery, variantsMatchingFilters, hasDimensionFilters } from "../lib/report-filters";
import { finishCsvExport } from "../lib/report-export.server";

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

function conversionLabel(hop: FunnelHop): string {
  if (hop.key === "impression") return "100%";
  const rate = formatPercent(hop.rate);
  if (hop.rateOf === "starts") return `${rate} of starts`;
  return rate;
}

function dropLabel(hop: FunnelHop): string {
  if (hop.key === "impression" || hop.dropOff == null) return "—";
  return `▼ ${formatPercent(hop.dropOff)} dropped`;
}

export type FunnelReportData = Exclude<Awaited<ReturnType<typeof loadFunnelReport>>, Response>;

export const loader = async ({ request }: LoaderFunctionArgs) => {
  embeddedRedirect(request, legacyReportPath(request, "funnel"));
};

export function FunnelReportView({ data }: { data: FunnelReportData }) {
  const csv = reportQuery({
    type: "funnel",
    rangePreset: data.range.preset,
    start: data.range.start,
    end: data.range.end,
    filters: data.filters,
    extra: { export: "csv" },
  });

  return (
    <ReportChrome type="funnel" csvHref={`?${csv}`}>
      {data.drop ? (
        <s-banner heading="Largest drop" tone="warning">
          {data.drop.label} — {formatPercent(data.drop.dropOff)} dropped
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
        hiddenFields={{ type: "funnel" }}
      />
      <s-section heading="Results">
        {data.hops.length === 0 ? (
          <s-paragraph>No variants in this shop yet.</s-paragraph>
        ) : (
          <s-table>
            <s-table-header-row>
              <s-table-header>Hop</s-table-header>
              <s-table-header>Count</s-table-header>
              <s-table-header>Conversion</s-table-header>
              <s-table-header>Drop-off</s-table-header>
            </s-table-header-row>
            <s-table-body>
              {data.hops.map((hop) => (
                <s-table-row key={hop.key}>
                  <s-table-cell>
                    {hop.label}
                    {data.drop?.key === hop.key ? " — largest drop" : ""}
                  </s-table-cell>
                  <s-table-cell>{formatNumber(hop.count)}</s-table-cell>
                  <s-table-cell>{conversionLabel(hop)}</s-table-cell>
                  <s-table-cell>{dropLabel(hop)}</s-table-cell>
                </s-table-row>
              ))}
            </s-table-body>
          </s-table>
        )}
      </s-section>
    </ReportChrome>
  );
}

export default function FunnelReport() {
  return null;
}

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};
