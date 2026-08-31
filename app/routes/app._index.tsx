import type { HeadersFunction, LoaderFunctionArgs } from "react-router";
import { useLoaderData, useRouteLoaderData } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { requireShop } from "../lib/require-shop.server";
import { resolveRange } from "../lib/dates";
import { loadShopFacts } from "../lib/analytics.server";
import { listCampaigns } from "../lib/campaigns.server";
import { getKlaviyoAccount } from "../lib/klaviyo.server";
import { formatNumber, formatPercent, conversionRate } from "../lib/format";
import { DateRangeBar, Metric, AppEmbedSetupBanner, MerchantPausedBanner } from "../components/ui";
import { APP_NAME } from "../constants/branding";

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
  const [facts, campaigns, klaviyo] = await Promise.all([
    loadShopFacts(shop.id, range.start, range.end),
    listCampaigns(shop.id),
    getKlaviyoAccount(shop.id),
  ]);

  return {
    shop,
    range,
    current: facts.current,
    trend: facts.trend,
    publishedCount: campaigns.filter((item) => item.status === "published").length,
    campaignCount: campaigns.length,
    klaviyoConnected: Boolean(klaviyo?.connected && klaviyo.listId),
  };
};

export default function Dashboard() {
  const { current, range, publishedCount, campaignCount, klaviyoConnected, shop } =
    useLoaderData<typeof loader>();
  const layout = useRouteLoaderData("routes/app") as AppLayoutData | undefined;
  const rate = conversionRate(current.submits, current.impressions);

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

        <DateRangeBar preset={range.preset} start={range.start} end={range.end} />

        <s-grid gridTemplateColumns="repeat(4, 1fr)" gap="base">
          <Metric label="Emails captured" value={formatNumber(current.emails_captured)} />
          <Metric label="SMS captured" value={formatNumber(current.sms_captured)} />
          <Metric label="Popup views" value={formatNumber(current.impressions)} />
          <Metric label="Opt-in rate" value={formatPercent(rate)} />
        </s-grid>

        <s-grid gridTemplateColumns="repeat(3, 1fr)" gap="base">
          <Metric label="Campaigns" value={formatNumber(campaignCount)} />
          <Metric label="Published" value={formatNumber(publishedCount)} />
          <Metric
            label="Klaviyo"
            value={klaviyoConnected ? "Connected" : "Not connected"}
          />
        </s-grid>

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
