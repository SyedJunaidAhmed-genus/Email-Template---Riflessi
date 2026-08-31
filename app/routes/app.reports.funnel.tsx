import type { HeadersFunction, LoaderFunctionArgs } from "react-router";
import { Form, useLoaderData } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { requireShop } from "../lib/require-shop.server";
import { resolveRange } from "../lib/dates";
import { listCampaigns } from "../lib/campaigns.server";
import { loadGameFacts, loadStepFacts, loadVariantFunnels } from "../lib/analytics.server";
import { DateRangeBar } from "../components/ui";
import { formatNumber, formatPercent } from "../lib/format";
import { parseDeviceGrain, parseVisitorGrain } from "../lib/game-report";
import {
  buildFunnel,
  funnelCsv,
  largestDrop,
  parseFunnelSteps,
  type FunnelHop,
} from "../lib/funnel";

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
  const requestedVariant = url.searchParams.get("variant") || "";

  const [campaigns, variants, gameFacts] = await Promise.all([
    listCampaigns(shop.id),
    loadVariantFunnels(shop.id),
    loadGameFacts({
      shopId: shop.id,
      start: range.start,
      end: range.end,
      device,
      visitorType,
      campaignId: campaignId || undefined,
      variantId: requestedVariant || undefined,
    }),
  ]);

  const visibleVariants = variants.filter((row) => !campaignId || row.campaignId === campaignId);
  const withImpressions = gameFacts.find((row) => row.impressions > 0);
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
        device,
        visitorType,
        variantId,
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
    return new Response(funnelCsv(hops), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="funnel-${range.start}-${range.end}.csv"`,
      },
    });
  }

  return {
    range,
    device,
    visitorType,
    campaignId,
    variantId,
    campaigns: campaigns.map((c) => ({ id: c.id, name: c.name })),
    variants: visibleVariants.map((v) => ({ id: v.id, name: v.name, campaignId: v.campaignId })),
    hops,
    drop: drop
      ? { key: drop.key, label: drop.label, dropOff: drop.dropOff }
      : null,
  };
};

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

export default function FunnelReport() {
  const data = useLoaderData<typeof loader>();
  const hidden: Record<string, string> = {
    device: data.device,
    visitor: data.visitorType,
  };
  if (data.campaignId) hidden.campaign = data.campaignId;
  if (data.variantId) hidden.variant = data.variantId;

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

  return (
    <s-page heading="Funnel">
      <s-stack direction="block" gap="base">
        <s-paragraph>
          <s-link href="/app/reports/games">Game performance</s-link>
        </s-paragraph>
        {data.drop ? (
          <s-banner heading="Largest drop" tone="warning">
            {data.drop.label} — {formatPercent(data.drop.dropOff)} dropped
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
              {data.variants.map((variant) => (
                <s-option key={variant.id} value={variant.id}>
                  {variant.name}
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
      </s-stack>
    </s-page>
  );
}

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};
