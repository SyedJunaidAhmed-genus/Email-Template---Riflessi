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
  resolveBillingIsTest,
  buildBillingReturnUrl,
  invalidateBillingContext,
} from "../lib/billing.server";
import {
  billingHomePath,
  isBillingReturn,
} from "../lib/billing-gate";
import { getOrCreateShop } from "../lib/shop.server";
import { recordBillingHistory } from "../lib/billing-history.server";
import { embeddedRedirect } from "../lib/embedded-app.server";
import {
  PLAN_PRICES_MONTHLY,
  PLAN_VISITORS,
  ALL_PLANS,
  STARTER_PLAN,
  GROWTH_PLAN,
  UNLIMITED_PLAN,
  SCALE_PLAN,
  type PlanName,
} from "../constants/billing";
import { APP_NAME } from "../constants/branding";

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

  return {
    billingContext,
    shop: session.shop,
  };
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const { session, billing, admin } = await authenticate.admin(request);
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

  const plan = String(form.get("plan") ?? "") as PlanName;

  if (!ALL_PLANS.includes(plan)) {
    return { error: "Invalid plan selected." };
  }

  const returnUrl = await buildBillingReturnUrl(
    admin,
    session.shop,
    "/app",
    { subscribed: "true" },
    { host: new URL(request.url).searchParams.get("host") },
  );

  await recordBillingHistory({
    shopDomain: session.shop,
    planName: plan,
    status: "PENDING",
    eventSource: "subscribe",
  });

  invalidateBillingContext(session.shop);

  const isTest = await resolveBillingIsTest(admin);

  throw await billing.request({
    plan,
    isTest,
    returnUrl,
  });
};

const PLAN_TIERS: Array<{
  planId: PlanName;
  name: string;
  features: string[];
}> = [
  {
    planId: STARTER_PLAN,
    name: "Starter",
    features: [
      "All features",
      PLAN_VISITORS[STARTER_PLAN].cap,
      "Live chat & email support",
      "Capture email and SMS",
    ],
  },
  {
    planId: GROWTH_PLAN,
    name: "Growth",
    features: [
      "All features",
      PLAN_VISITORS[GROWTH_PLAN].cap,
      "Live chat & email support",
      "Capture email and SMS",
    ],
  },
  {
    planId: UNLIMITED_PLAN,
    name: "Unlimited",
    features: [
      "All features",
      PLAN_VISITORS[UNLIMITED_PLAN].cap,
      "Live chat & email support",
      "Capture email and SMS",
    ],
  },
  {
    planId: SCALE_PLAN,
    name: "Scale",
    features: [
      "All features",
      PLAN_VISITORS[SCALE_PLAN].cap,
      "Live chat & email support",
      "Capture email and SMS",
    ],
  },
];

export default function BillingPage() {
  const { billingContext } = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();
  const navigation = useNavigation();
  const cancelled = Boolean(actionData && "cancelled" in actionData && actionData.cancelled);
  const hasPaidPlan = billingContext.hasPaidPlan && !cancelled;
  const currentPlan = hasPaidPlan ? billingContext.currentPlan : null;

  function subscribeButtonLabel(isCurrent: boolean) {
    if (isCurrent) return "Current plan";
    return "Subscribe";
  }

  return (
    <s-page heading="Choose your plan">
      <s-stack direction="block" gap="large">
      {!hasPaidPlan && (
        <s-section>
          <s-banner tone="info">
            <s-text>
              {APP_NAME} requires a paid subscription. Choose a plan to publish
              popups and sync subscribers to Klaviyo.
            </s-text>
          </s-banner>
        </s-section>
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

      {hasPaidPlan && currentPlan && (
        <s-section heading="Current subscription">
          <s-stack direction="block" gap="base">
            <s-banner tone="success">
              <s-text>
                Active plan: <strong>{currentPlan}</strong>
                {billingContext.subscription?.status
                  ? ` (${billingContext.subscription.status.toLowerCase()})`
                  : ""}
              </s-text>
            </s-banner>
            {billingContext.subscription?.id && (
              <Form method="post">
                <input type="hidden" name="intent" value="cancel" />
                <s-button
                  type="submit"
                  variant="secondary"
                  tone="critical"
                  {...(navigation.state !== "idle" ? { loading: true } : {})}
                >
                  Cancel subscription
                </s-button>
              </Form>
            )}
          </s-stack>
        </s-section>
      )}

      <s-section>
        <div className="plans-grid">
          {PLAN_TIERS.map((tier) => {
            const monthlyPrice = PLAN_PRICES_MONTHLY[tier.planId];
            const isCurrent = currentPlan === tier.planId;
            const visitors = PLAN_VISITORS[tier.planId];

            return (
              <div
                key={tier.planId}
                className={`plan-card ${isCurrent ? "plan-card--current" : ""}`}
              >
                <p className="plan-visitors">{visitors.label}</p>
                <h3 className="plan-name">{tier.name}</h3>
                <div className="plan-price">
                  <span className="plan-amount">${monthlyPrice}</span>
                  <span className="plan-period">/month</span>
                </div>
                <p className="plan-desc">Features</p>
                <ul className="plan-features">
                  {tier.features.map((feature) => (
                    <li key={feature}>{feature}</li>
                  ))}
                </ul>
                <Form method="post" className="plan-form">
                  <input type="hidden" name="intent" value="subscribe" />
                  <input type="hidden" name="plan" value={tier.planId} />
                  <s-button
                    type="submit"
                    variant="secondary"
                    {...(navigation.state !== "idle" ? { loading: true } : {})}
                    {...(isCurrent ? { disabled: true } : {})}
                  >
                    {subscribeButtonLabel(isCurrent)}
                  </s-button>
                </Form>
              </div>
            );
          })}
        </div>
      </s-section>
      </s-stack>

      <style>{planStyles}</style>
    </s-page>
  );
}

const planStyles = `
  .plans-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
    gap: 24px;
  }
  .plan-card {
    position: relative;
    border: 1px solid #e3e3e3;
    border-radius: 16px;
    padding: 28px 24px;
    background: #fff;
    display: flex;
    flex-direction: column;
    transition: box-shadow 0.2s, transform 0.2s;
  }
  .plan-card:hover {
    box-shadow: 0 8px 24px rgba(0,0,0,0.08);
    transform: translateY(-2px);
  }
  .plan-card--current { background: #f6f6f7; }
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
  .plan-desc { font-size: 14px; color: #616161; margin: 0 0 16px; line-height: 1.5; }
  .plan-features { list-style: none; padding: 0; margin: 0 0 20px; flex: 1; }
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
  .plan-form { display: flex; flex-direction: column; gap: 12px; }
`;

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};
