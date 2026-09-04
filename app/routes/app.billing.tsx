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
  useSearchParams,
} from "react-router";
import { useState } from "react";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";
import {
  cancelShopSubscription,
  getBillingContext,
  resolveBillingIsTest,
  buildBillingReturnUrl,
} from "../lib/billing.server";
import { updateShopPlan, getOrCreateShop } from "../lib/shop.server";
import { recordBillingHistory } from "../lib/billing-history.server";
import {
  PLAN_PRICES_MONTHLY,
  PLAN_PRICES_ANNUAL,
  ANNUAL_DISCOUNT,
  ALL_PLANS,
  STARTER_PLAN,
  GROWTH_PLAN,
  UNLIMITED_PLAN,
  toAnnualPlan,
  monthlyEquivalent,
  type PlanName,
  type MonthlyPlanName,
} from "../constants/billing";
import { APP_NAME } from "../constants/branding";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session, billing, admin } = await authenticate.admin(request);
  const billingContext = await getBillingContext(billing, session.shop, admin, {
    pauseWhenUnpaid: false,
  });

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
      return { success: "Subscription cancelled." };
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
    "/app/billing",
    { subscribed: "true" },
    { host: new URL(request.url).searchParams.get("host") },
  );

  await updateShopPlan(session.shop, plan);

  await recordBillingHistory({
    shopDomain: session.shop,
    planName: plan,
    status: "PENDING",
    eventSource: "subscribe",
  });

  const isTest = await resolveBillingIsTest(admin);

  throw await billing.request({
    plan,
    isTest,
    returnUrl,
  });
};

const PLAN_TIERS: Array<{
  monthlyId: MonthlyPlanName;
  name: string;
  description: string;
  features: string[];
}> = [
  {
    monthlyId: STARTER_PLAN,
    name: "Starter",
    description: "Email capture popups for growing stores",
    features: [
      "All popup templates",
      "Email + SMS capture",
      "Klaviyo sync",
      "Campaign analytics",
    ],
  },
  {
    monthlyId: GROWTH_PLAN,
    name: "Growth",
    description: "Higher volume list growth",
    features: [
      "Everything in Starter",
      "Multiple published campaigns",
      "Faster Klaviyo drain",
      "Priority support",
    ],
  },
  {
    monthlyId: UNLIMITED_PLAN,
    name: "Unlimited",
    description: "High-traffic stores and brands",
    features: [
      "Everything in Growth",
      "Unlimited campaigns",
      "Gaming templates (when added)",
      "Highest sync throughput",
    ],
  },
];

function planIdForInterval(
  monthlyId: MonthlyPlanName,
  interval: "monthly" | "annual",
): PlanName {
  if (interval === "monthly") return monthlyId;
  return toAnnualPlan(monthlyId);
}

export default function BillingPage() {
  const { billingContext } = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();
  const navigation = useNavigation();
  const [searchParams] = useSearchParams();
  const [interval, setInterval] = useState<"monthly" | "annual">("monthly");
  const justSubscribed = searchParams.get("subscribed") === "true";

  function subscribeButtonLabel(isCurrent: boolean) {
    if (isCurrent) return "Current plan";
    return "Subscribe";
  }

  return (
    <s-page heading="Choose your plan">
      <s-stack direction="block" gap="large">
      {!billingContext.hasPaidPlan && (
        <s-section>
          <s-banner tone="info">
            <s-text>
              {APP_NAME} requires a paid subscription. Choose a plan to publish
              popups and sync subscribers to Klaviyo.
            </s-text>
          </s-banner>
        </s-section>
      )}

      {justSubscribed && (
        <s-section>
          <s-banner tone="success">
            <s-text>Subscription approved. Your plan is now active.</s-text>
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

      {billingContext.hasPaidPlan && billingContext.currentPlan && (
        <s-section heading="Current subscription">
          <s-stack direction="block" gap="base">
            <s-banner tone="success">
              <s-text>
                Active plan: <strong>{billingContext.currentPlan}</strong>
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
        <s-banner tone="info">
          <s-text>
            Save {ANNUAL_DISCOUNT * 100}% with annual billing compared to 12
            monthly payments.
          </s-text>
        </s-banner>

        <div className="interval-toggle">
          <button
            type="button"
            className={`interval-btn ${interval === "monthly" ? "interval-btn--active" : ""}`}
            onClick={() => setInterval("monthly")}
          >
            Monthly
          </button>
          <button
            type="button"
            className={`interval-btn ${interval === "annual" ? "interval-btn--active" : ""}`}
            onClick={() => setInterval("annual")}
          >
            Annual
            <span className="save-badge">Save 20%</span>
          </button>
        </div>

        <div className="plans-grid">
          {PLAN_TIERS.map((tier) => {
            const planId = planIdForInterval(tier.monthlyId, interval);
            const monthlyPrice = PLAN_PRICES_MONTHLY[tier.monthlyId];
            const annualPrice = PLAN_PRICES_ANNUAL[toAnnualPlan(tier.monthlyId)];
            const isCurrent = billingContext.currentPlan === planId;

            return (
              <div
                key={planId}
                className={`plan-card ${isCurrent ? "plan-card--current" : ""}`}
              >
                <h3 className="plan-name">{tier.name}</h3>
                <div className="plan-price">
                  {interval === "monthly" ? (
                    <>
                      <span className="plan-amount">${monthlyPrice}</span>
                      <span className="plan-period">/month</span>
                    </>
                  ) : (
                    <>
                      <span className="plan-amount">${annualPrice}</span>
                      <span className="plan-period">/year</span>
                      <span className="plan-equiv">
                        ${monthlyEquivalent(annualPrice)}/mo billed annually
                      </span>
                    </>
                  )}
                </div>
                <p className="plan-desc">{tier.description}</p>
                <ul className="plan-features">
                  {tier.features.map((feature) => (
                    <li key={feature}>{feature}</li>
                  ))}
                </ul>
                <Form method="post" className="plan-form">
                  <input type="hidden" name="intent" value="subscribe" />
                  <input type="hidden" name="plan" value={planId} />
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
  .interval-toggle {
    display: inline-flex;
    background: #f6f6f7;
    border-radius: 10px;
    padding: 4px;
    margin-bottom: 24px;
    gap: 4px;
  }
  .interval-btn {
    border: none;
    background: transparent;
    padding: 10px 20px;
    border-radius: 8px;
    font-size: 14px;
    font-weight: 600;
    cursor: pointer;
    color: #616161;
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .interval-btn--active {
    background: #fff;
    color: #202223;
    box-shadow: 0 1px 3px rgba(0,0,0,0.1);
  }
  .save-badge {
    background: #008060;
    color: #fff;
    font-size: 10px;
    font-weight: 700;
    padding: 2px 6px;
    border-radius: 4px;
  }
  .plans-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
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
  .plan-name { font-size: 20px; font-weight: 700; margin: 0 0 8px; }
  .plan-price { margin-bottom: 12px; }
  .plan-amount { font-size: 36px; font-weight: 800; color: #202223; }
  .plan-period { font-size: 14px; color: #616161; margin-left: 4px; }
  .plan-equiv {
    display: block;
    font-size: 12px;
    color: #008060;
    font-weight: 600;
    margin-top: 4px;
  }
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
