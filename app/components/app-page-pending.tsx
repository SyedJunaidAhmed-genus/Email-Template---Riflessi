import { ReportFilterBar } from "./report-filters";
import { ReportNav } from "./report-nav";
import { appPageHeading, appPendingKind } from "../lib/app-nav";
import { APP_NAME } from "../constants/branding";
import { COMPLIANCE_CONFIRM_LABEL } from "../lib/compliance";
import { KLAVIYO_LIST_HELP } from "../lib/klaviyo-sync";
import { reportTypeMeta, parseReportType } from "../lib/report-types";
import { EMPTY_REPORT_FILTERS, parseChoiceFilter } from "../lib/report-filters";
import { HOUSEKEEPING_LABEL, SIGNUP_HOOK_SCOPE } from "../lib/shop-settings";
import { TAG_COUNTRY_LABEL, TAG_CUSTOMERS_LABEL, TAG_ORDERS_LABEL } from "../lib/shopify-tags";
import { DashboardSkeleton, FieldSkeleton, SkeletonLines, SkeletonTable } from "./skeleton";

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

const SUBSCRIBER_HEADERS = [
  "Email",
  "Phone",
  "Campaign",
  "Variant",
  "Game",
  "Answers",
  "Consent",
  "Klaviyo",
  "Code",
  "Attributed revenue",
  "Snapshot",
];

const CAMPAIGN_LIST_HEADERS = ["Name", "Status", "Views", "Emails", "Rate", "Actions"];

const TEST_HEADERS = ["Name", "Campaign", "Started", "Ended", "Variants", "Outcome", "Winner"];

const CAMPAIGN_SECTIONS = [
  "A/B test",
  "Content",
  "Fields",
  "Reward",
  "Holdout",
  "Frequency",
  "Design",
  "New reward",
  "Campaign",
];

export function AppPagePending({
  pathname,
  search = "",
  billingPaid = false,
}: {
  pathname: string;
  search?: string;
  billingPaid?: boolean;
}) {
  const kind = appPendingKind(pathname);
  const heading = kind === "billing"
    ? billingPaid
      ? "Usage billing is active"
      : "Approve usage billing"
    : appPageHeading(pathname);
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
            <SkeletonTable headers={SUBSCRIBER_HEADERS} label="Loading subscribers" />
          </s-section>
        </s-stack>
      </s-page>
    );
  }

  if (kind === "dashboard") {
    return (
      <s-page heading={APP_NAME}>
        <s-stack direction="block" gap="large">
          <s-paragraph color="subdued">
            Show templates on your storefront, collect emails and SMS, and send every
            subscriber to Klaviyo for marketing.
          </s-paragraph>
          <div
            onSubmitCapture={(event) => {
              event.preventDefault();
              event.stopPropagation();
            }}
          >
            <ReportFilterBar
              preset="last_30"
              start=""
              end=""
              filters={EMPTY_REPORT_FILTERS}
              campaigns={[]}
              variants={[]}
              games={[]}
              showCompare
            />
          </div>
          <DashboardSkeleton />
        </s-stack>
      </s-page>
    );
  }

  if (kind === "reports") {
    const type = parseReportType(params.get("type"));
    const meta = reportTypeMeta(type);
    return (
      <s-page heading={heading}>
        <s-button slot="primary-action" variant="primary">
          Export CSV
        </s-button>
        <s-stack direction="block" gap="large">
          <ReportNav current={type} />
          <s-stack direction="block" gap="small">
            <s-heading>{meta.heading}</s-heading>
            <s-text color="subdued">{meta.description}</s-text>
          </s-stack>
          <div
            onSubmitCapture={(event) => {
              event.preventDefault();
              event.stopPropagation();
            }}
          >
            <ReportFilterBar
              preset="last_30"
              start=""
              end=""
              filters={EMPTY_REPORT_FILTERS}
              campaigns={[]}
              variants={[]}
              games={[]}
            />
          </div>
          <s-section heading="Results">
            <SkeletonLines count={5} label="Loading report" />
          </s-section>
        </s-stack>
      </s-page>
    );
  }

  if (kind === "integrations") {
    return (
      <s-page heading={heading}>
        <s-stack direction="block" gap="large">
          <s-section heading="Shopify">
            <s-stack direction="block" gap="base">
              <s-text>{TAG_CUSTOMERS_LABEL}</s-text>
              <s-text>{TAG_ORDERS_LABEL}</s-text>
              <FieldSkeleton label={TAG_COUNTRY_LABEL} />
            </s-stack>
          </s-section>
          <s-section heading="Klaviyo">
            <s-stack direction="block" gap="base">
              <s-paragraph color="subdued">
                Every captured email and SMS consent is sent to a Klaviyo list for flows and campaigns.
                Connect with Klaviyo (OAuth) or a private API key. Keys and tokens are encrypted at rest
                and only decrypted on the server when syncing.
              </s-paragraph>
              <s-paragraph color="subdued">{KLAVIYO_LIST_HELP}</s-paragraph>
              <SkeletonLines count={3} label="Loading Klaviyo" />
            </s-stack>
          </s-section>
        </s-stack>
      </s-page>
    );
  }

  if (kind === "settings") {
    return (
      <s-page heading={heading}>
        <s-stack direction="block" gap="large">
          <s-box padding="base" border="base" borderRadius="base">
            <s-stack direction="block" gap="small">
              <s-heading>Popups</s-heading>
              <s-paragraph>
                Pausing stops all popups on your storefront immediately. Your campaigns, designs and
                settings are kept exactly as they are.
              </s-paragraph>
              <SkeletonLines count={1} label="Loading popup status" />
            </s-stack>
          </s-box>
          <s-section heading="Store">
            <s-stack direction="block" gap="base">
              <FieldSkeleton label="Legal name" />
              <FieldSkeleton label="Terms URL" />
              <FieldSkeleton label="Privacy URL" />
            </s-stack>
          </s-section>
          <s-section heading="Compliance">
            <s-text>{COMPLIANCE_CONFIRM_LABEL}</s-text>
          </s-section>
          <s-section heading="Appearance">
            <s-stack direction="block" gap="small">
              <s-text>Use shadow DOM</s-text>
              <s-paragraph color="subdued">
                If your theme is applying unintended styles to your popups, enabling this may help. Note
                that autofill may not work with shadow DOM, which could result in a decreased opt-in rate
                and/or list quality.
              </s-paragraph>
            </s-stack>
          </s-section>
          <s-section heading="Data">
            <s-stack direction="block" gap="base">
              <FieldSkeleton label="Subscriber retention (days)" />
              <s-paragraph color="subdued">Leave blank to keep subscribers until you delete them.</s-paragraph>
              <s-text>Export all subscribers</s-text>
            </s-stack>
          </s-section>
          <s-section heading="Housekeeping">
            <s-text>{HOUSEKEEPING_LABEL}</s-text>
          </s-section>
          <s-section heading="Timezone">
            <s-stack direction="block" gap="small">
              <FieldSkeleton label="Dashboard timezone" />
              <s-paragraph color="subdued">Used for dashboard dates and unique visitor days.</s-paragraph>
            </s-stack>
          </s-section>
          <s-section heading="Developer">
            <s-stack direction="block" gap="small">
              <FieldSkeleton label="Custom event names" />
              <s-paragraph color="subdued">
                {`Comma-separated names. Custom event triggers listen for ep:<name>.`}
              </s-paragraph>
              <s-text>Execute code on signup</s-text>
              <s-paragraph color="subdued">Scope: {SIGNUP_HOOK_SCOPE}.</s-paragraph>
            </s-stack>
          </s-section>
        </s-stack>
      </s-page>
    );
  }

  if (kind === "campaigns") {
    return (
      <s-page heading={heading}>
        <s-button slot="primary-action" variant="primary" href="/app/setup">
          Create campaign
        </s-button>
        <s-section heading="Your campaigns">
          <SkeletonTable headers={CAMPAIGN_LIST_HEADERS} label="Loading campaigns" />
        </s-section>
      </s-page>
    );
  }

  if (kind === "campaign") {
    return (
      <s-page heading={heading}>
        <s-link slot="breadcrumb-actions" href="/app/campaigns">
          Campaigns
        </s-link>
        <s-stack direction="block" gap="large">
          {CAMPAIGN_SECTIONS.map((section) => (
            <s-section key={section} heading={section}>
              <SkeletonLines count={2} label={`Loading ${section}`} />
            </s-section>
          ))}
        </s-stack>
      </s-page>
    );
  }

  if (kind === "tests") {
    return (
      <s-page heading={heading}>
        <s-stack direction="block" gap="large">
          <s-paragraph>
            A permanent log of every test: name, campaign, dates, variants, outcome (ongoing, winner,
            inconclusive, stopped), and winner.
          </s-paragraph>
          <s-text>Export CSV</s-text>
          <SkeletonTable headers={TEST_HEADERS} label="Loading tests" />
        </s-stack>
      </s-page>
    );
  }

  if (kind === "billing") {
    return (
      <s-page heading={heading}>
        {billingPaid ? (
          <s-link slot="breadcrumb-actions" href="/app">
            Dashboard
          </s-link>
        ) : (
          <s-banner tone="info">
            <s-text>
              {APP_NAME} needs one usage approval. Shopify then charges the visitor band that matches
              this month — you do not pick a plan.
            </s-text>
          </s-banner>
        )}
        <SkeletonLines count={4} label="Loading billing" />
      </s-page>
    );
  }

  if (kind === "setup") {
    return (
      <s-page heading={heading}>
        <s-section heading="Start from a template">
          <s-stack direction="block" gap="base">
            <s-paragraph color="subdued">
              Thirty templates: six flows and five looks. Phone always comes after email.
            </s-paragraph>
            <SkeletonLines count={4} label="Loading templates" />
          </s-stack>
        </s-section>
      </s-page>
    );
  }

  return (
    <s-page heading={heading}>
      <SkeletonLines label="Loading page" />
    </s-page>
  );
}
