import type { HeadersFunction, LoaderFunctionArgs } from "react-router";
import { useLoaderData, useRouteLoaderData } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { requireShop } from "../lib/require-shop.server";
import { resolveRange } from "../lib/dates";
import {
  loadCampaignCodesIssued,
  loadCampaignFacts,
  loadHoldoutFacts,
  loadShopFacts,
  loadSliceDetailRows,
  loadVariantGameIds,
  sliceRowsToCampaignFacts,
  sliceRowsToShopFacts,
  sumCodesIssued,
} from "../lib/analytics.server";
import { listCampaigns } from "../lib/campaigns.server";
import { withBillingReturnParams } from "../lib/billing-gate";
import { embeddedRedirect } from "../lib/embedded-app.server";
import { getKlaviyoAccount } from "../lib/klaviyo.server";
import {
  formatMoney,
  formatNumber,
  formatPercent,
  formatSignedPercent,
  conversionRate,
} from "../lib/format";
import { Metric, AppEmbedSetupBanner, MerchantPausedBanner } from "../components/ui";
import { ReportFilterBar } from "../components/report-filters";
import {
  CampaignPerformanceTable,
  CapturesChart,
  IncrementalTile,
} from "../components/dashboard";
import { APP_NAME } from "../constants/branding";
import { useAppDataLoading } from "../lib/app-nav";
import { DataLoading } from "../components/data-loading";
import {
  buildCampaignRows,
  campaignRowsToCsv,
  dailyIncrementalSeries,
  fillHoldoutTrend,
  fillShopTrend,
  incrementalFromHoldout,
  parseCampaignSort,
  periodDelta,
  sortCampaignRows,
  sparklineRates,
} from "../lib/dashboard";
import { hasCodeSliceFilters, parseReportFilters, reportFilterParams, sliceQuery } from "../lib/report-filters";
import { finishCsvExport } from "../lib/report-export.server";

type AppLayoutData = {
  themeAppEmbedEnabled?: boolean;
  apiKey?: string;
  shop?: string;
};

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { shop } = await requireShop(request);
  const campaigns = await listCampaigns(shop.id);
  const url = new URL(request.url);
  if (campaigns.length === 0) {
    throw embeddedRedirect(request, withBillingReturnParams("/app/setup", url));
  }
  const range = resolveRange(
    url.searchParams.get("range"),
    shop.iana_timezone,
    url.searchParams.get("start"),
    url.searchParams.get("end"),
  );
  const sort = parseCampaignSort(url.searchParams.get("sort"), url.searchParams.get("dir"));
  const filters = parseReportFilters(url.searchParams);
  const sliced = hasCodeSliceFilters(filters);
  const grain = sliceQuery(filters);
  const currency = shop.currency_code || "USD";
  const emptyFacts = {
    impressions: 0,
    unique_visitors: 0,
    submits: 0,
    emails_captured: 0,
    sms_captured: 0,
    attributed_revenue: 0,
  };
  const emptyHoldout = {
    totals: {
      holdoutSessions: 0,
      exposedSessions: 0,
      holdoutOrders: 0,
      exposedOrders: 0,
      holdoutRevenue: 0,
      exposedRevenue: 0,
    },
    trend: [],
  };
  const campaignEmpty = {
    impressions: 0,
    submits: 0,
    emails_captured: 0,
    sms_captured: 0,
    attributed_revenue: 0,
  };
  type CampaignFactMap = Record<string, typeof campaignEmpty>;
  const emptyCampaignMap: CampaignFactMap = {};

  const [
    facts,
    previousFacts,
    klaviyo,
    holdout,
    previousHoldout,
    campaignFacts,
    previousCampaignFacts,
    codes,
    variants,
    sliceRows,
    previousSliceRows,
  ] = await Promise.all([
    sliced ? Promise.resolve({ current: emptyFacts, trend: [] }) : loadShopFacts(shop.id, range.start, range.end),
    filters.compare && !sliced
      ? loadShopFacts(shop.id, range.compareStart, range.compareEnd)
      : Promise.resolve({ current: emptyFacts, trend: [] }),
    getKlaviyoAccount(shop.id),
    sliced ? Promise.resolve(emptyHoldout) : loadHoldoutFacts(shop.id, range.start, range.end),
    filters.compare && !sliced
      ? loadHoldoutFacts(shop.id, range.compareStart, range.compareEnd)
      : Promise.resolve(emptyHoldout),
    sliced ? Promise.resolve(emptyCampaignMap) : loadCampaignFacts(shop.id, range.start, range.end),
    filters.compare && !sliced
      ? loadCampaignFacts(shop.id, range.compareStart, range.compareEnd)
      : Promise.resolve(emptyCampaignMap),
    sliced
      ? loadCampaignCodesIssued(shop.id, range.start, range.end, { sliced: true, ...grain })
      : loadCampaignCodesIssued(shop.id, range.start, range.end),
    loadVariantGameIds(shop.id),
    sliced
      ? loadSliceDetailRows({ shopId: shop.id, start: range.start, end: range.end, ...grain })
      : Promise.resolve([]),
    sliced && filters.compare
      ? loadSliceDetailRows({
          shopId: shop.id,
          start: range.compareStart,
          end: range.compareEnd,
          ...grain,
        })
      : Promise.resolve([]),
  ]);

  const gameByVariant = new Map(variants.map((row) => [row.id, row.primaryGameId]));
  const filteredSlice = sliceRows.filter(
    (row) => !filters.gameId || gameByVariant.get(row.variantId) === filters.gameId,
  );
  const filteredPreviousSlice = previousSliceRows.filter(
    (row) => !filters.gameId || gameByVariant.get(row.variantId) === filters.gameId,
  );
  const sliceShop = sliceRowsToShopFacts(filteredSlice);
  const previousSliceShop = sliceRowsToShopFacts(filteredPreviousSlice);
  const sliceCampaignFacts = sliced ? sliceRowsToCampaignFacts(filteredSlice) : campaignFacts;
  const slicePreviousCampaignFacts = sliced
    ? sliceRowsToCampaignFacts(filteredPreviousSlice)
    : previousCampaignFacts;
  const codesByCampaign = sumCodesIssued(codes, gameByVariant, filters.gameId || undefined);

  let campaignRows = sortCampaignRows(
    buildCampaignRows(
      campaigns.map((campaign) => ({
        id: campaign.id,
        name: campaign.name,
        status: campaign.status,
        current: sliceCampaignFacts[campaign.id] ?? campaignEmpty,
        previous: slicePreviousCampaignFacts[campaign.id] ?? campaignEmpty,
        codesIssued: codesByCampaign[campaign.id] ?? 0,
        attributedRevenue: (sliceCampaignFacts[campaign.id] ?? campaignEmpty).attributed_revenue,
      })),
      { compare: filters.compare },
    ),
    sort.key,
    sort.dir,
  );
  if (filters.campaignId) {
    campaignRows = campaignRows.filter((row) => row.id === filters.campaignId);
  }

  if (url.searchParams.get("export") === "csv") {
    const exported = await finishCsvExport({
      request,
      shopId: shop.id,
      shopDomain: shop.shop_domain,
      filename: `campaigns-${range.start}-${range.end}.csv`,
      kind: "campaigns",
      rowCount: campaignRows.length,
      csv: campaignRowsToCsv(campaignRows, currency),
    });
    if (exported) return exported;
  }

  const current = sliced ? sliceShop.current : facts.current;
  const previousCurrent = sliced ? previousSliceShop.current : previousFacts.current;
  const days = fillShopTrend(sliced ? sliceShop.trend : facts.trend, range.start, range.end);
  const incremental = incrementalFromHoldout(holdout.totals);
  const previousIncremental = incrementalFromHoldout(previousHoldout.totals);

  return {
    shop,
    range,
    filters,
    campaigns: campaigns.map((c) => ({ id: c.id, name: c.name })),
    variants: variants.map((v) => ({ id: v.id, name: v.name, campaignId: v.campaignId })),
    gameOptions: [...new Set(variants.map((v) => v.primaryGameId).filter((id): id is string => Boolean(id)))],
    currency,
    klaviyoConnected: Boolean(klaviyo?.connected),
    sort,
    showHoldout: !sliced,
    tiles: {
      emails: current.emails_captured,
      emailsDelta: filters.compare ? periodDelta(current.emails_captured, previousCurrent.emails_captured) : null,
      emailsSpark: days.map((d) => d.emails_captured),
      sms: current.sms_captured,
      smsDelta: filters.compare ? periodDelta(current.sms_captured, previousCurrent.sms_captured) : null,
      smsSpark: days.map((d) => d.sms_captured),
      submitRate: conversionRate(current.submits, current.impressions),
      submitDelta: filters.compare
        ? periodDelta(
            conversionRate(current.submits, current.impressions),
            conversionRate(previousCurrent.submits, previousCurrent.impressions),
          )
        : null,
      submitSpark: sparklineRates(days),
      attributed: current.attributed_revenue,
      attributedDelta: filters.compare
        ? periodDelta(current.attributed_revenue, previousCurrent.attributed_revenue)
        : null,
      attributedSpark: days.map((d) => d.attributed_revenue),
      incrementalDelta: filters.compare
        ? periodDelta(incremental.incrementalRevenue, previousIncremental.incrementalRevenue)
        : null,
      incrementalSpark: dailyIncrementalSeries(fillHoldoutTrend(holdout.trend, range.start, range.end)),
    },
    incremental,
    days,
    campaignRows,
    queued: url.searchParams.get("queued") === "1",
  };
};

export default function Dashboard() {
  const data = useLoaderData<typeof loader>();
  const layout = useRouteLoaderData("routes/app") as AppLayoutData | undefined;
  const loadingData = useAppDataLoading();
  const { range, tiles, incremental, days, campaignRows, sort, currency, shop, klaviyoConnected, filters, campaigns, variants, gameOptions, queued, showHoldout } =
    data;

  const query: Record<string, string> = {
    range: range.preset,
    sort: sort.key,
    dir: sort.dir,
    ...reportFilterParams(filters),
  };
  if (range.preset === "custom") {
    query.start = range.start;
    query.end = range.end;
  }

  return (
    <s-page heading={APP_NAME}>
      <s-stack direction="block" gap="large">
        <s-paragraph color="subdued">
          Show templates on your storefront, collect emails and SMS, and send every
          subscriber to Klaviyo for marketing.
        </s-paragraph>
        <AppEmbedSetupBanner />
        <MerchantPausedBanner
          paused={shop.popups_paused_by_merchant}
          pausedAt={shop.popups_paused_at}
          timeZone={shop.iana_timezone}
        />
        {!klaviyoConnected ? (
          <s-banner tone="info" heading="Connect Klaviyo">
            Subscribers stay in this app until Klaviyo is connected. Open Integrations
            to connect with Klaviyo or a private API key.
          </s-banner>
        ) : null}

        <ReportFilterBar
          preset={range.preset}
          start={range.start}
          end={range.end}
          compareStart={range.compareStart}
          compareEnd={range.compareEnd}
          filters={filters}
          campaigns={campaigns}
          variants={variants}
          games={gameOptions}
          hiddenFields={{ sort: sort.key, dir: sort.dir }}
          queued={queued}
          showCompare
        />

        {loadingData ? (
          <DataLoading label="Loading dashboard" />
        ) : (
          <s-stack direction="block" gap="large">
        <s-grid gridTemplateColumns="repeat(4, 1fr)" gap="base">
          <Metric
            label="Emails captured"
            value={formatNumber(tiles.emails)}
            delta={formatSignedPercent(tiles.emailsDelta)}
            sparkline={tiles.emailsSpark}
          />
          <Metric
            label="SMS captured"
            value={formatNumber(tiles.sms)}
            delta={formatSignedPercent(tiles.smsDelta)}
            sparkline={tiles.smsSpark}
          />
          <Metric
            label="Submit rate"
            value={formatPercent(tiles.submitRate)}
            delta={formatSignedPercent(tiles.submitDelta)}
            sparkline={tiles.submitSpark}
          />
          <Metric
            label="Attributed revenue"
            value={formatMoney(tiles.attributed, currency)}
            delta={formatSignedPercent(tiles.attributedDelta)}
            sparkline={tiles.attributedSpark}
          />
        </s-grid>

        {showHoldout ? (
          <IncrementalTile
            result={incremental}
            sparkline={tiles.incrementalSpark}
            currency={currency}
            delta={formatSignedPercent(tiles.incrementalDelta)}
          />
        ) : null}

        <CapturesChart days={days} />

        <CampaignPerformanceTable
          rows={campaignRows}
          sortKey={sort.key}
          sortDir={sort.dir}
          currency={currency}
          query={query}
        />

        {layout?.themeAppEmbedEnabled === false ? (
          <s-section heading="Go live">
            <s-unordered-list>
              <s-list-item>
                Enable the app embed in the theme editor. Setup and Settings have
                the full steps, including how to turn it off and which pages it
                appears on.
              </s-list-item>
              <s-list-item>Publish a campaign from Campaigns</s-list-item>
              <s-list-item>Connect Klaviyo so new emails sync automatically</s-list-item>
            </s-unordered-list>
          </s-section>
        ) : null}
          </s-stack>
        )}
      </s-stack>
    </s-page>
  );
}

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};
