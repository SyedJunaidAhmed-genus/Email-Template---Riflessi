import type { HeadersFunction, LoaderFunctionArgs } from "react-router";
import { Outlet, useLoaderData, useRouteError } from "react-router";
import { NavMenu } from "@shopify/app-bridge-react";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { AppProvider } from "@shopify/shopify-app-react-router/react";
import { SessionTokenProbe } from "../components/session-token-probe";
import { requireShop } from "../lib/require-shop.server";
import { enforceBillingGate, getBillingContext } from "../lib/billing.server";
import { isThemeAppEmbedEnabled } from "../lib/theme-embed.server";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session, admin, billing, shop } = await requireShop(request);
  const billingContext = await getBillingContext(billing, session.shop, admin, {
    pauseWhenUnpaid: false,
  });
  enforceBillingGate(request, billingContext);

  const themeAppEmbedEnabled = billingContext.requiresBillingGate
    ? false
    : await isThemeAppEmbedEnabled(admin, session.shop);

  return {
    apiKey: process.env.SHOPIFY_API_KEY || "",
    shop: session.shop,
    shopName: shop.name || shop.shop_domain,
    billingContext,
    themeAppEmbedEnabled,
  };
};

export default function App() {
  const { apiKey, billingContext } = useLoaderData<typeof loader>();
  const gated = billingContext.requiresBillingGate;

  return (
    <AppProvider apiKey={apiKey}>
      <SessionTokenProbe />
      <NavMenu>
        {!gated && (
          <>
            <a href="/app" rel="home">
              Dashboard
            </a>
            <a href="/app/campaigns">Campaigns</a>
            <a href="/app/reports/games">Reports</a>
            <a href="/app/reports/funnel">Funnel</a>
            <a href="/app/reports/attributed">Attributed orders</a>
            <a href="/app/reports/driven">Driven orders</a>
            <a href="/app/reports/ltv">LTV</a>
            <a href="/app/reports/codes">Code performance</a>
            <a href="/app/reports/answers">Answers</a>
            <a href="/app/reports/answer-performance">Performance by answer</a>
            <a href="/app/ab-tests">Tests</a>
            <a href="/app/subscribers">Subscribers</a>
            <a href="/app/integrations">Integrations</a>
            <a href="/app/settings">Settings</a>
          </>
        )}
        <a href="/app/billing">Plans</a>
      </NavMenu>
      <Outlet />
    </AppProvider>
  );
}

export function ErrorBoundary() {
  return boundary.error(useRouteError());
}

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};
