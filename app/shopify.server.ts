import "./lib/load-env.server";
import "@shopify/shopify-app-react-router/adapters/node";
import {
  ApiVersion,
  AppDistribution,
  BillingInterval,
  shopifyApp,
} from "@shopify/shopify-app-react-router/server";
import { SupabaseSessionStorage } from "./lib/session-storage.server";
import { enqueueJob, processShopJobs } from "./lib/jobs.server";
import { upsertShopFromSession } from "./lib/shop.server";
import {
  GROWTH_ANNUAL,
  GROWTH_PLAN,
  PLAN_PRICES_ANNUAL,
  PLAN_PRICES_MONTHLY,
  STARTER_ANNUAL,
  STARTER_PLAN,
  UNLIMITED_ANNUAL,
  UNLIMITED_PLAN,
} from "./constants/billing";
import { REQUIRED_SCOPES } from "./lib/access-scopes";

const configuredScopes = () => {
  const fromEnv = process.env.SCOPES?.split(",")
    .map((scope) => scope.trim())
    .filter(Boolean);
  return fromEnv && fromEnv.length > 0 ? fromEnv : [...REQUIRED_SCOPES];
};

if (process.env.NODE_ENV === "production" && !process.env.SHOPIFY_API_SECRET) {
  console.error(
    "SHOPIFY_API_SECRET is missing — webhook HMAC verification will fail",
  );
}

const sessionStorage = new SupabaseSessionStorage();
const apiVersion = ApiVersion.October26;

const shopify = shopifyApp({
  apiKey: process.env.SHOPIFY_API_KEY,
  apiSecretKey: process.env.SHOPIFY_API_SECRET || "",
  apiVersion,
  scopes: configuredScopes(),
  appUrl: process.env.SHOPIFY_APP_URL || "",
  authPathPrefix: "/auth",
  sessionStorage,
  distribution: AppDistribution.AppStore,
  billing: {
    [STARTER_PLAN]: {
      lineItems: [
        {
          amount: PLAN_PRICES_MONTHLY[STARTER_PLAN],
          currencyCode: "USD",
          interval: BillingInterval.Every30Days,
        },
      ],
    },
    [GROWTH_PLAN]: {
      lineItems: [
        {
          amount: PLAN_PRICES_MONTHLY[GROWTH_PLAN],
          currencyCode: "USD",
          interval: BillingInterval.Every30Days,
        },
      ],
    },
    [UNLIMITED_PLAN]: {
      lineItems: [
        {
          amount: PLAN_PRICES_MONTHLY[UNLIMITED_PLAN],
          currencyCode: "USD",
          interval: BillingInterval.Every30Days,
        },
      ],
    },
    [STARTER_ANNUAL]: {
      lineItems: [
        {
          amount: PLAN_PRICES_ANNUAL[STARTER_ANNUAL],
          currencyCode: "USD",
          interval: BillingInterval.Annual,
        },
      ],
    },
    [GROWTH_ANNUAL]: {
      lineItems: [
        {
          amount: PLAN_PRICES_ANNUAL[GROWTH_ANNUAL],
          currencyCode: "USD",
          interval: BillingInterval.Annual,
        },
      ],
    },
    [UNLIMITED_ANNUAL]: {
      lineItems: [
        {
          amount: PLAN_PRICES_ANNUAL[UNLIMITED_ANNUAL],
          currencyCode: "USD",
          interval: BillingInterval.Annual,
        },
      ],
    },
  },
  future: {
    expiringOfflineAccessTokens: true,
  },
  hooks: {
    afterAuth: async ({ session }) => {
      const shop = await upsertShopFromSession(session);
      await enqueueJob({
        shopId: shop.id,
        shopDomain: session.shop,
        type: "bootstrap",
      });
      const { ensureCodeCleanupJob } = await import("./lib/shop-settings.server");
      await ensureCodeCleanupJob({
        shopId: shop.id,
        shopDomain: session.shop,
        settingsRaw: shop.settings,
      });
      const { ensureDelayOptimizeJob } = await import("./lib/auto-delay.server");
      await ensureDelayOptimizeJob({
        shopId: shop.id,
        shopDomain: session.shop,
      });
      void processShopJobs(shop.id, session.shop).catch((error) => {
        console.error("afterAuth bootstrap failed", error);
      });
    },
  },
  ...(process.env.SHOP_CUSTOM_DOMAIN
    ? { customShopDomains: [process.env.SHOP_CUSTOM_DOMAIN] }
    : {}),
});

export default shopify;
export { apiVersion };
export const addDocumentResponseHeaders = shopify.addDocumentResponseHeaders;
export const authenticate = shopify.authenticate;
export const unauthenticated = shopify.unauthenticated;
export const login = shopify.login;
export const registerWebhooks = shopify.registerWebhooks;
export { sessionStorage };

export {
  STARTER_PLAN,
  GROWTH_PLAN,
  UNLIMITED_PLAN,
  STARTER_ANNUAL,
  GROWTH_ANNUAL,
  UNLIMITED_ANNUAL,
} from "./constants/billing";
