import type { HeadersFunction, LoaderFunctionArgs } from "react-router";
import { useLoaderData, useRouteLoaderData } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { requireShop } from "../lib/require-shop.server";
import { resolveRange } from "../lib/dates";
import {
  loadAttributedRevenue,
  loadCampaignCodesIssued,
  loadCampaignFacts,
  loadHoldoutFacts,
  loadShopFacts,
} from "../lib/analytics.server";
import { listCampaigns } from "../lib/campaigns.server";
import { getKlaviyoAccount } from "../lib/klaviyo.server";
import {
  formatMoney,
  formatNumber,
  formatPercent,
  formatSignedPercent,
  conversionRate,
} from "../lib/format";
import { DateRangeBar, Metric, AppEmbedSetupBanner, MerchantPausedBanner } from "../components/ui";
import {
  CampaignPerformanceTable,
  CapturesChart,
  IncrementalTile,
} from "../components/dashboard";
import { APP_NAME } from "../constants/branding";
import {
  buildCampaignRows,
  campaignRowsToCsv,
  dailyIncrementalSeries,
  fillAmountTrend,
  fillHoldoutTrend,
  fillShopTrend,
  incrementalFromHoldout,
  parseCampaignSort,
  periodDelta,
  sortCampaignRows,
  sparklineRates,
} from "../lib/dashboard";

type AppLayoutData = {
  themeAppEmbedEnabled?: boolean;
  apiKey?: string;
  shop?: string;
};

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { shop } = await requireShop(request);
  const url = new URL(request.url);
  const range = resolveRange(
    url.searchParams.get("range"),
    shop.iana_timezone,
    url.searchParams.get("start"),
    url.searchParams.get("end"),
  );
  const sort = parseCampaignSort(url.searchParams.get("sort"), url.searchParams.get("dir"));
  const currency = shop.currency_code || "USD";

  const [
    facts,
    previousFacts,
    campaigns,
    klaviyo,
    holdout,
    previousHoldout,
    campaignFacts,
    previousCampaignFacts,
    codes,
    attributed,
    previousAttributed,
  ] = await Promise.all([
    loadShopFacts(shop.id, range.start, range.end),
    loadShopFacts(shop.id, range.compareStart, range.compareEnd),
    listCampaigns(shop.id),
    getKlaviyoAccount(shop.id),
    loadHoldoutFacts(shop.id, range.start, range.end),
    loadHoldoutFacts(shop.id, range.compareStart, range.compareEnd),
    loadCampaignFacts(shop.id, range.start, range.end),
    loadCampaignFacts(shop.id, range.compareStart, range.compareEnd),
    loadCampaignCodesIssued(shop.id, range.start, range.end),
    loadAttributedRevenue(shop.id, range.start, range.end, shop.iana_timezone),
    loadAttributedRevenue(shop.id, range.compareStart, range.compareEnd, shop.iana_timezone),
  ]);

  const emptyFacts = { impressions: 0, submits: 0, emails_captured: 0, sms_captured: 0 };
  const campaignRows = sortCampaignRows(
    buildCampaignRows(
      campaigns.map((campaign) => ({
        id: campaign.id,
        name: campaign.name,
        status: campaign.status,
        current: campaignFacts[campaign.id] ?? emptyFacts,
        previous: previousCampaignFacts[campaign.id] ?? emptyFacts,
        codesIssued: codes[campaign.id] ?? 0,
        attributedRevenue: attributed.byCampaign[campaign.id] ?? 0,
      })),
    ),
    sort.key,
    sort.dir,
  );

  if (url.searchParams.get("export") === "csv") {
    return new Response(campaignRowsToCsv(campaignRows, currency), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="campaigns-${range.start}-${range.end}.csv"`,
      },
    });
  }

  const days = fillShopTrend(facts.trend, range.start, range.end);
  const incremental = incrementalFromHoldout(holdout.totals);
  const previousIncremental = incrementalFromHoldout(previousHoldout.totals);

  return {
    shop,
    range,
    currency,
    klaviyoConnected: Boolean(klaviyo?.connected && klaviyo.listId),
    sort,
    tiles: {
      emails: facts.current.emails_captured,
      emailsDelta: periodDelta(facts.current.emails_captured, previousFacts.current.emails_captured),
      emailsSpark: days.map((d) => d.emails_captured),
      sms: facts.current.sms_captured,
      smsDelta: periodDelta(facts.current.sms_captured, previousFacts.current.sms_captured),
      smsSpark: days.map((d) => d.sms_captured),
      submitRate: conversionRate(facts.current.submits, facts.current.impressions),
      submitDelta: periodDelta(
        conversionRate(facts.current.submits, facts.current.impressions),
        conversionRate(previousFacts.current.submits, previousFacts.current.impressions),
      ),
      submitSpark: sparklineRates(days),
      attributed: attributed.total,
      attributedDelta: periodDelta(attributed.total, previousAttributed.total),
      attributedSpark: fillAmountTrend(attributed.trend, range.start, range.end),
      incrementalDelta: periodDelta(
        incremental.incrementalRevenue,
        previousIncremental.incrementalRevenue,
      ),
      incrementalSpark: dailyIncrementalSeries(fillHoldoutTrend(holdout.trend, range.start, range.end)),
    },
    incremental,
    days,
    campaignRows,
  };
};

export default function Dashboard() {
  const data = useLoaderData<typeof loader>();
  const layout = useRouteLoaderData("routes/app") as AppLayoutData | undefined;
  const { range, tiles, incremental, days, campaignRows, sort, currency, shop, klaviyoConnected } =
    data;

  const query: Record<string, string> = {
    range: range.preset,
    sort: sort.key,
    dir: sort.dir,
  };
  if (range.preset === "custom") {
    query.start = range.start;
    query.end = range.end;
  }

  return (
    <s-page heading={APP_NAME}>
      <s-stack direction="block" gap="base">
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
            to paste your private API key and pick a list.
          </s-banner>
        ) : null}

        <DateRangeBar
          preset={range.preset}
          start={range.start}
          end={range.end}
          compareStart={range.compareStart}
          compareEnd={range.compareEnd}
          hiddenFields={{ sort: sort.key, dir: sort.dir }}
        />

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

        <IncrementalTile
          result={incremental}
          sparkline={tiles.incrementalSpark}
          currency={currency}
          delta={formatSignedPercent(tiles.incrementalDelta)}
        />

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
              <s-list-item>Enable the app embed in the theme editor</s-list-item>
              <s-list-item>Publish a campaign from Campaigns</s-list-item>
              <s-list-item>Connect Klaviyo so new emails sync automatically</s-list-item>
            </s-unordered-list>
          </s-section>
        ) : null}
      </s-stack>
    </s-page>
  );
}

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};
