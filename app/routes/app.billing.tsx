import type {
  ActionFunctionArgs,
  HeadersFunction,
  LoaderFunctionArgs,
} from "react-router";
import {
  Form,
  useActionData,
  useLoaderData,
  useNavigation,
} from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";
import {
  cancelShopSubscription,
  getBillingContext,
  invalidateBillingContext,
} from "../lib/billing.server";
import {
  billingHomePath,
  hostedPricingPlansUrl,
  isBillingReturn,
} from "../lib/billing-gate";
import { getOrCreateShop } from "../lib/shop.server";
import { recordBillingHistory } from "../lib/billing-history.server";
import { embeddedRedirect } from "../lib/embedded-app.server";
import {
  countUniqueVisitorsInRange,
  ensureBillingUsageJob,
  reportVisitorUsage,
} from "../lib/billing-usage.server";
import {
  PLAN_FEATURES,
  USAGE_PLAN,
  VOLUME_TIERS,
  priceForMonthlyVisitors,
  shopifyAppHandle,
  volumeTierId,
} from "../constants/billing";
import { APP_NAME } from "../constants/branding";
import { formatMoney, formatNumber } from "../lib/format";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session, billing, admin } = await authenticate.admin(request);
  const url = new URL(request.url);
  const billingReturn = isBillingReturn(url);
  const billingContext = await getBillingContext(billing, session.shop, admin, {
    pauseWhenUnpaid: false,
    skipCache: billingReturn,
  });

  if (billingReturn && billingContext.hasPaidPlan) {
    throw embeddedRedirect(request, billingHomePath());
  }

  const shop = await getOrCreateShop(session.shop);
  const periodEnd = new Date();
  const periodStart = new Date(periodEnd.getTime() - 30 * 24 * 60 * 60 * 1000);
  const monthlyVisitors = await countUniqueVisitorsInRange(
    shop.id,
    periodStart.toISOString(),
    periodEnd.toISOString(),
  );
  const expectedPrice = priceForMonthlyVisitors(monthlyVisitors);
  const usage = shop.settings.billing_usage;

  if (billingContext.hasPaidPlan) {
    await reportVisitorUsage(admin, shop);
    await ensureBillingUsageJob({
      shopId: shop.id,
      shopDomain: session.shop,
    });
  }

  return {
    billingContext,
    monthlyVisitors,
    expectedPrice,
    activeTier: volumeTierId(monthlyVisitors),
    reportedVisitors: usage?.reported_visitors ?? 0,
  };
};

const APP_HANDLE_QUERY = `#graphql
  query BillingAppHandle {
    currentAppInstallation {
      app {
        handle
      }
    }
  }
`;

export const action = async ({ request }: ActionFunctionArgs) => {
  const { session, billing, admin, redirect } = await authenticate.admin(request);
  const form = await request.formData();
  const intent = String(form.get("intent") ?? "subscribe");

  if (intent === "cancel") {
    const billingContext = await getBillingContext(billing, session.shop, admin, {
      pauseWhenUnpaid: false,
    });

    const shopRecord = await getOrCreateShop(session.shop);
    const subscriptionId =
      billingContext.subscription?.id ?? shopRecord.subscription_id;

    if (!subscriptionId) {
      return { error: "No active subscription to cancel." };
    }

    try {
      await cancelShopSubscription(
        billing as Parameters<typeof cancelShopSubscription>[0],
        session.shop,
        subscriptionId,
        admin,
      );
      await recordBillingHistory({
        shopDomain: session.shop,
        subscriptionId,
        planName: billingContext.currentPlan,
        status: "CANCELLED",
        eventSource: "cancel",
      });
      return { success: "Subscription cancelled.", cancelled: true as const };
    } catch (error) {
      return {
        error:
          error instanceof Error
            ? error.message
            : "Could not cancel subscription. Try again.",
      };
    }
  }

  let appHandle = shopifyAppHandle();
  try {
    const response = await admin.graphql(APP_HANDLE_QUERY);
    const json = await response.json();
    const handle = json.data?.currentAppInstallation?.app?.handle;
    if (typeof handle === "string" && handle.length > 0) {
      appHandle = handle;
    }
  } catch (error) {
    console.error("Could not load app handle for pricing plans:", error);
  }

  await recordBillingHistory({
    shopDomain: session.shop,
    planName: USAGE_PLAN,
    status: "PENDING",
    eventSource: "subscribe",
  });

  invalidateBillingContext(session.shop);

  throw redirect(hostedPricingPlansUrl(session.shop, appHandle), {
    target: "_top",
  });
};

export default function BillingPage() {
  const {
    billingContext,
    monthlyVisitors,
    expectedPrice,
    activeTier,
    reportedVisitors,
  } = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();
  const navigation = useNavigation();
  const cancelled = Boolean(actionData && "cancelled" in actionData && actionData.cancelled);
  const paid = billingContext.hasPaidPlan && !cancelled;
  const busy = navigation.state !== "idle";

  return (
    <s-page heading={paid ? "Usage billing is active" : "Approve usage billing"}>
      <s-stack direction="block" gap="large">
      {paid ? (
        <s-link slot="breadcrumb-actions" href="/app">
          Dashboard
        </s-link>
      ) : null}

      {!paid && (
        <s-banner tone="info">
          <s-text>
            {APP_NAME} needs one usage approval. Shopify then charges the visitor
            band that matches this month — you do not pick a plan.
          </s-text>
        </s-banner>
      )}

      {actionData?.error && (
        <s-banner tone="critical">
          <s-text>{actionData.error}</s-text>
        </s-banner>
      )}

      {actionData?.success && (
        <s-banner tone="success">
          <s-text>{actionData.success}</s-text>
        </s-banner>
      )}

      {!billingContext.billingAvailable && (
        <s-banner tone="warning">
          <s-text>
            Could not reach Shopify billing. Try refreshing, or reinstall the
            app if this persists.
          </s-text>
        </s-banner>
      )}

      <s-section>
        <p className="hero-lead">
          {paid
            ? `${APP_NAME} reports unique visitors to Shopify each period. Shopify charges $80, $160, $240, or $320 from that volume.`
            : `Approve once on Shopify. ${APP_NAME} then reports unique visitors so Shopify can charge $80, $160, $240, or $320.`}
        </p>

        <div className="metrics">
          <s-box padding="base" background="subdued" border="base" borderRadius="base">
            <s-stack direction="block" gap="small">
              <s-text color="subdued">This month’s visitors</s-text>
              <s-heading>{formatNumber(monthlyVisitors)}</s-heading>
            </s-stack>
          </s-box>
          <s-box padding="base" background="subdued" border="base" borderRadius="base">
            <s-stack direction="block" gap="small">
              <s-text color="subdued">This month’s price</s-text>
              <s-heading>{formatMoney(expectedPrice, "USD")}</s-heading>
            </s-stack>
          </s-box>
          <s-box padding="base" background="subdued" border="base" borderRadius="base">
            <s-stack direction="block" gap="small">
              <s-text color="subdued">{paid ? "Visitors reported" : "Your band"}</s-text>
              <s-heading>
                {paid
                  ? formatNumber(reportedVisitors)
                  : VOLUME_TIERS.find((tier) => tier.id === activeTier)?.label ?? "—"}
              </s-heading>
            </s-stack>
          </s-box>
        </div>

        <div className="plans-grid">
          {VOLUME_TIERS.map((tier) => {
            const current = activeTier === tier.id;
            return (
              <div
                key={tier.id}
                className={`plan-card ${current ? "plan-card--current" : ""}`}
              >
                {current ? <p className="plan-badge">Your volume</p> : null}
                <p className="plan-visitors">{tier.label}</p>
                <h3 className="plan-name">{tier.name}</h3>
                <div className="plan-price">
                  <span className="plan-amount">${tier.price}</span>
                  <span className="plan-period">/month</span>
                </div>
                <p className="plan-desc">{tier.visitors}</p>
              </div>
            );
          })}
        </div>

        <ul className="plan-features">
          {PLAN_FEATURES.map((feature) => (
            <li key={feature}>{feature}</li>
          ))}
        </ul>

        {paid ? (
          <s-stack direction="inline" gap="base">
            <s-text>
              {formatMoney(expectedPrice, "USD")} this period from{" "}
              {formatNumber(monthlyVisitors)} visitors
            </s-text>
            {billingContext.subscription?.id ? (
              <Form method="post">
                <input type="hidden" name="intent" value="cancel" />
                <s-button
                  type="submit"
                  variant="secondary"
                  tone="critical"
                  {...(busy ? { loading: true } : {})}
                >
                  Cancel billing
                </s-button>
              </Form>
            ) : null}
          </s-stack>
        ) : (
          <Form method="post">
            <input type="hidden" name="intent" value="subscribe" />
            <s-button type="submit" variant="primary" {...(busy ? { loading: true } : {})}>
              Approve usage billing
            </s-button>
          </Form>
        )}
      </s-section>
      </s-stack>

      <style>{planStyles}</style>
    </s-page>
  );
}

const planStyles = `
  .hero-lead {
    font-size: 14px;
    color: #616161;
    line-height: 1.5;
    margin: 0 0 16px;
  }
  .metrics {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
    gap: 12px;
    margin-bottom: 24px;
  }
  .plans-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
    gap: 24px;
    margin-bottom: 20px;
  }
  .plan-card {
    position: relative;
    border: 1px solid #e3e3e3;
    border-radius: 16px;
    padding: 28px 24px;
    background: #fff;
    display: flex;
    flex-direction: column;
  }
  .plan-card--current { background: #f6f6f7; }
  .plan-badge {
    font-size: 12px;
    font-weight: 700;
    color: #008060;
    margin: 0 0 8px;
  }
  .plan-visitors {
    font-size: 14px;
    font-weight: 600;
    color: #616161;
    margin: 0 0 4px;
  }
  .plan-name { font-size: 20px; font-weight: 700; margin: 0 0 8px; }
  .plan-price { margin-bottom: 12px; }
  .plan-amount { font-size: 36px; font-weight: 800; color: #202223; }
  .plan-period { font-size: 14px; color: #616161; margin-left: 4px; }
  .plan-desc { font-size: 14px; color: #616161; margin: 0; line-height: 1.5; }
  .plan-features { list-style: none; padding: 0; margin: 0 0 20px; }
  .plan-features li {
    padding: 6px 0 6px 24px;
    font-size: 14px;
    position: relative;
  }
  .plan-features li::before {
    content: "✓";
    position: absolute;
    left: 0;
    color: #008060;
    font-weight: 700;
  }
`;

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};
