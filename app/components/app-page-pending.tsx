import { ReportFilterBar } from "./report-filters";
import { ReportNav } from "./report-nav";
import { DataLoading } from "./data-loading";
import { appPageHeading, appPendingKind } from "../lib/app-nav";
import { EMPTY_REPORT_FILTERS, parseChoiceFilter } from "../lib/report-filters";
import { parseReportType } from "../lib/report-types";

function pendingSearch(search: string): URLSearchParams {
  return new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
}

function SubscriberPendingFilters({ search }: { search: URLSearchParams }) {
  const query = search.get("q") || "";
  const campaignId = parseChoiceFilter(search.get("campaignId"));
  const variantId = parseChoiceFilter(search.get("variantId"));
  const gameId = parseChoiceFilter(search.get("gameId"));
  const klaviyo = parseChoiceFilter(search.get("klaviyo"));
  const consent = parseChoiceFilter(search.get("consent"));
  return (
    <s-section heading="Filters">
      <s-stack direction="block" gap="base">
        <s-grid gridTemplateColumns="repeat(auto-fit, minmax(220px, 1fr))" gap="base">
          <s-text-field name="q" label="Search email or phone" value={query} />
          <s-select name="campaignId" label="Campaign" value={campaignId || "all"}>
            <s-option value="all">All campaigns</s-option>
          </s-select>
          <s-select name="variantId" label="Variant" value={variantId || "all"}>
            <s-option value="all">All variants</s-option>
          </s-select>
          <s-select name="gameId" label="Game" value={gameId || "all"}>
            <s-option value="all">All games</s-option>
          </s-select>
          <s-select name="klaviyo" label="Klaviyo" value={klaviyo || "all"}>
            <s-option value="all">All Klaviyo statuses</s-option>
            <s-option value="pending">pending</s-option>
            <s-option value="synced">synced</s-option>
            <s-option value="error">error</s-option>
            <s-option value="skipped">skipped</s-option>
          </s-select>
          <s-select name="consent" label="Consent" value={consent || "all"}>
            <s-option value="all">All consent</s-option>
            <s-option value="email">Email</s-option>
            <s-option value="sms">SMS</s-option>
          </s-select>
        </s-grid>
        <s-stack direction="inline" gap="base" justifyContent="end">
          <s-button type="submit" variant="primary">
            Filter
          </s-button>
        </s-stack>
      </s-stack>
    </s-section>
  );
}

export function AppPagePending({ pathname, search = "" }: { pathname: string; search?: string }) {
  const kind = appPendingKind(pathname);
  const heading = appPageHeading(pathname);
  const params = pendingSearch(search);

  if (kind === "subscribers") {
    return (
      <s-page heading={heading}>
        <s-button slot="primary-action" variant="primary">
          Export CSV
        </s-button>
        <s-stack direction="block" gap="large">
          <s-paragraph color="subdued">
            Open a row’s consent snapshot when a complaint arrives.
          </s-paragraph>
          <SubscriberPendingFilters search={params} />
          <s-section heading="Results">
            <DataLoading label="Loading subscribers" />
          </s-section>
        </s-stack>
      </s-page>
    );
  }

  if (kind === "dashboard" || kind === "reports") {
    const type = parseReportType(params.get("type"));
    return (
      <s-page heading={heading}>
        {kind === "reports" ? (
          <s-button slot="primary-action" variant="primary">
            Export CSV
          </s-button>
        ) : null}
        <s-stack direction="block" gap="large">
          {kind === "reports" ? <ReportNav current={type} /> : null}
          <ReportFilterBar
            preset="last_30"
            start=""
            end=""
            filters={EMPTY_REPORT_FILTERS}
            campaigns={[]}
            variants={[]}
            games={[]}
            showCompare={kind === "dashboard"}
          />
          <DataLoading label="Loading report" />
        </s-stack>
      </s-page>
    );
  }

  if (kind === "integrations") {
    return (
      <s-page heading={heading}>
        <s-stack direction="block" gap="large">
          <s-section heading="Shopify">
            <DataLoading label="Loading Shopify settings" />
          </s-section>
          <s-section heading="Klaviyo">
            <s-paragraph color="subdued">
              Every captured email and SMS consent is sent to a Klaviyo list for flows and campaigns.
              Connect with Klaviyo (OAuth) or a private API key. Keys and tokens are encrypted at rest
              and only decrypted on the server when syncing.
            </s-paragraph>
            <DataLoading label="Loading Klaviyo" />
          </s-section>
        </s-stack>
      </s-page>
    );
  }

  if (kind === "settings") {
    return (
      <s-page heading={heading}>
        <s-stack direction="block" gap="large">
          <s-section heading="Store">
            <DataLoading label="Loading settings" />
          </s-section>
        </s-stack>
      </s-page>
    );
  }

  if (kind === "campaigns") {
    return (
      <s-page heading={heading}>
        <s-section heading="Your campaigns">
          <DataLoading label="Loading campaigns" />
        </s-section>
      </s-page>
    );
  }

  return (
    <s-page heading={heading}>
      <DataLoading label="Loading page" />
    </s-page>
  );
}
