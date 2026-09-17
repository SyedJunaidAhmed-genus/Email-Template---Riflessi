import { ALL_PLANS, USAGE_PLAN, type PlanName } from "../constants/billing";
import {
  billingGateAction,
  isBillingReturn,
  unpaidBillingPath,
} from "./billing-gate";
import { isShopifyTestCharge } from "./billing-is-test";
import { clearShopPlan, getOrCreateShop, updateShopPlan } from "./shop.server";
import { embeddedRedirect } from "./embedded-app.server";

export interface BillingContextResult {
  hasActivePlan: boolean;
  hasPaidPlan: boolean;
  requiresBillingGate: boolean;
  currentPlan: PlanName | null;
  billingAvailable: boolean;
  subscription: {
    id: string;
    name: string;
    status: string;
  } | null;
}

type AdminBilling = {
  check: (options: {
    plans: PlanName[];
    isTest?: boolean;
  }) => Promise<{
    hasActivePayment: boolean;
    appSubscriptions: Array<{
      id: string;
      name: string;
      status: string;
    }>;
  }>;
  cancel: (options: {
    subscriptionId: string;
    isTest?: boolean;
    prorate?: boolean;
  }) => Promise<unknown>;
};

type AdminGraphql = {
  graphql: (
    query: string,
    options?: { variables?: Record<string, unknown> },
  ) => Promise<Response>;
};

const LAUNCH_URL_QUERY = `#graphql
  query BillingReturnLaunchUrl {
    currentAppInstallation {
      launchUrl
    }
  }
`;

/** Return URL after billing approval — must use launchUrl so the session survives. */
export async function buildBillingReturnUrl(
  admin: AdminGraphql,
  shop: string,
  path = "/app",
  params: Record<string, string> = {},
  options?: { host?: string | null },
): Promise<string> {
  let baseUrl = process.env.SHOPIFY_APP_URL?.replace(/\/$/, "") ?? "";
  let usedLaunchUrl = false;

  try {
    const response = await admin.graphql(LAUNCH_URL_QUERY);
    const json = await response.json();
    const launchUrl = json.data?.currentAppInstallation?.launchUrl;
    if (typeof launchUrl === "string" && launchUrl.length > 0) {
      baseUrl = launchUrl.replace(/\/$/, "");
      usedLaunchUrl = true;
    }
  } catch (error) {
    console.error("Could not load currentAppInstallation.launchUrl:", error);
  }

  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const url = new URL(`${baseUrl}${normalizedPath}`);
  url.searchParams.set("shop", shop);
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, value);
  }

  if (!usedLaunchUrl && options?.host) {
    url.searchParams.set("host", options.host);
    url.searchParams.set("embedded", "1");
  }

  return url.toString();
}

const SHOP_BILLING_PLAN_QUERY = `#graphql
  query ShopBillingPlan {
    shop {
      plan {
        partnerDevelopment
      }
    }
  }
`;

export async function resolveBillingIsTest(admin: AdminGraphql): Promise<boolean> {
  try {
    const response = await admin.graphql(SHOP_BILLING_PLAN_QUERY);
    const json = await response.json();
    return isShopifyTestCharge({
      partnerDevelopment: json.data?.shop?.plan?.partnerDevelopment,
    });
  } catch (error) {
    console.error("Could not load shop.plan.partnerDevelopment:", error);
    return isShopifyTestCharge({ queryFailed: true });
  }
}

const BILLING_CACHE_TTL_MS = 120_000;
const billingContextCache = new Map<
  string,
  { expires: number; value: Promise<BillingContextResult> }
>();

export function invalidateBillingContext(shopDomain: string) {
  billingContextCache.delete(shopDomain);
}

const ACTIVE_SUBSCRIPTIONS_QUERY = `#graphql
  query ActiveAppSubscriptions {
    currentAppInstallation {
      activeSubscriptions {
        id
        name
        status
      }
    }
  }
`;

async function loadBillingContext(
  billing: { check: (options: Record<string, unknown>) => Promise<unknown> },
  shopDomain: string,
  admin: AdminGraphql,
): Promise<BillingContextResult> {
  const shop = await getOrCreateShop(shopDomain);
  const isTest = await resolveBillingIsTest(admin);

  let billingAvailable = true;
  let subscription: BillingContextResult["subscription"] = null;
  let hasPaidPlan = false;

  try {
    const response = await admin.graphql(ACTIVE_SUBSCRIPTIONS_QUERY);
    const json = await response.json();
    const subscriptions =
      json.data?.currentAppInstallation?.activeSubscriptions ?? [];
    const active = subscriptions.find(
      (item: { status?: string }) => item.status === "ACTIVE",
    );
    if (active?.id) {
      subscription = {
        id: String(active.id),
        name: String(active.name || USAGE_PLAN),
        status: String(active.status || "ACTIVE"),
      };
      hasPaidPlan = true;
    }
  } catch (error) {
    billingAvailable = false;
    console.error("Active app subscriptions query failed:", error);
  }

  if (!subscription) {
    try {
      const billingCheck = (await billing.check({
        plans: [...ALL_PLANS],
        isTest,
      })) as Awaited<ReturnType<AdminBilling["check"]>>;
      const checked = billingCheck.appSubscriptions[0] ?? null;
      if (billingCheck.hasActivePayment && checked) {
        subscription = checked;
        hasPaidPlan = true;
      }
    } catch (error) {
      billingAvailable = false;
      console.error("Shopify billing.check failed:", error);
    }
  }

  const currentPlan =
    (subscription?.name as PlanName) ?? (shop.billing_plan_name as PlanName | null);

  if (hasPaidPlan && subscription) {
    await updateShopPlan(shopDomain, subscription.name, subscription.id);
  }

  return {
    hasActivePlan: hasPaidPlan,
    hasPaidPlan,
    requiresBillingGate: !hasPaidPlan,
    currentPlan: hasPaidPlan ? currentPlan : null,
    billingAvailable,
    subscription,
  };
}

export async function getBillingContext(
  billing: { check: (options: Record<string, unknown>) => Promise<unknown> },
  shopDomain: string,
  admin: AdminGraphql,
  options?: { pauseWhenUnpaid?: boolean; skipCache?: boolean },
): Promise<BillingContextResult> {
  const key = shopDomain;
  if (options?.skipCache) {
    billingContextCache.delete(key);
  }

  const now = Date.now();
  const cached = billingContextCache.get(key);
  if (cached && cached.expires > now) {
    return cached.value;
  }

  const value = loadBillingContext(billing, shopDomain, admin).catch((error) => {
    billingContextCache.delete(key);
    throw error;
  });
  billingContextCache.set(key, { expires: now + BILLING_CACHE_TTL_MS, value });
  return value;
}

export function enforceBillingGate(
  request: Request,
  billingContext: BillingContextResult,
): void {
  const url = new URL(request.url);
  const action = billingGateAction({
    hasPaidPlan: !billingContext.requiresBillingGate,
    isBillingReturn: isBillingReturn(url),
    onBillingPage: url.pathname.startsWith("/app/billing"),
  });

  if (action === "allow" || action === "confirming") return;

  throw embeddedRedirect(request, unpaidBillingPath());
}

export async function cancelShopSubscription(
  billing: AdminBilling,
  shopDomain: string,
  subscriptionId: string,
  admin: AdminGraphql,
) {
  const isTest = await resolveBillingIsTest(admin);

  await billing.cancel({
    subscriptionId,
    isTest,
    prorate: true,
  });

  await clearShopPlan(shopDomain);
  invalidateBillingContext(shopDomain);
}
