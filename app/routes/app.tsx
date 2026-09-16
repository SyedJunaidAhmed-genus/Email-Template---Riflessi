import { useEffect, useState } from "react";
import type { HeadersFunction, LoaderFunctionArgs, ShouldRevalidateFunctionArgs } from "react-router";
import {
  Outlet,
  useLoaderData,
  useLocation,
  useNavigation,
  useRevalidator,
  useRouteError,
  useSearchParams,
} from "react-router";
import { NavMenu } from "@shopify/app-bridge-react";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { AppProvider } from "@shopify/shopify-app-react-router/react";
import { SessionTokenProbe } from "../components/session-token-probe";
import { AppPagePending } from "../components/app-page-pending";
import { requireShop } from "../lib/require-shop.server";
import { enforceBillingGate, getBillingContext } from "../lib/billing.server";
import { isBillingReturn } from "../lib/billing-gate";
import { isThemeAppEmbedEnabled } from "../lib/theme-embed.server";
import { isAppPageSwitch, pathFromHref, shouldRevalidateAppLayout } from "../lib/app-nav";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session, admin, billing, shop } = await requireShop(request);
  const skipCache = isBillingReturn(new URL(request.url));
  const billingContext = await getBillingContext(billing, session.shop, admin, {
    pauseWhenUnpaid: false,
    skipCache,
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

export function shouldRevalidate({
  currentUrl,
  nextUrl,
  formMethod,
}: ShouldRevalidateFunctionArgs) {
  if (isBillingReturn(nextUrl) || isBillingReturn(currentUrl)) return true;
  return shouldRevalidateAppLayout({
    formMethod,
    currentPathname: currentUrl.pathname,
    nextPathname: nextUrl.pathname,
  });
}

export default function App() {
  const { apiKey, billingContext } = useLoaderData<typeof loader>();
  const gated = billingContext.requiresBillingGate;
  const location = useLocation();
  const navigation = useNavigation();
  const revalidator = useRevalidator();
  const [searchParams] = useSearchParams();
  const justSubscribed = searchParams.get("subscribed") === "true";
  const confirming = justSubscribed && gated;
  const [optimistic, setOptimistic] = useState<{ pathname: string; search: string } | null>(null);

  useEffect(() => {
    const handleNavigate = (event: Event) => {
      const href = (event.target as HTMLElement | null)?.getAttribute("href");
      if (!href) return;
      setOptimistic(pathFromHref(href));
    };
    document.addEventListener("shopify:navigate", handleNavigate, true);
    return () => document.removeEventListener("shopify:navigate", handleNavigate, true);
  }, []);

  useEffect(() => {
    if (!confirming) return;
    const timer = window.setInterval(() => {
      if (revalidator.state === "idle") revalidator.revalidate();
    }, 1500);
    return () => window.clearInterval(timer);
  }, [confirming, revalidator]);

  useEffect(() => {
    if (!justSubscribed || gated) return;
    const shopifyGlobal = (
      window as Window & { shopify?: { toast?: { show: (message: string) => void } } }
    ).shopify;
    shopifyGlobal?.toast?.show("Subscription activated.");
  }, [justSubscribed, gated]);

  const navPendingPath = navigation.location?.pathname;
  const useOptimistic =
    !navPendingPath &&
    Boolean(optimistic) &&
    isAppPageSwitch(location.pathname, optimistic?.pathname || location.pathname);
  const pendingPath = navPendingPath ?? (useOptimistic ? optimistic?.pathname : undefined);
  const pendingSearch = navigation.location?.search ?? (useOptimistic ? optimistic?.search : "") ?? "";
  const showPending = Boolean(pendingPath) && isAppPageSwitch(location.pathname, pendingPath || location.pathname);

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
            <a href="/app/reports">Reports</a>
            <a href="/app/ab-tests">Tests</a>
            <a href="/app/subscribers">Subscribers</a>
            <a href="/app/integrations">Integrations</a>
            <a href="/app/settings">Settings</a>
          </>
        )}
        <a href="/app/billing">Plans</a>
      </NavMenu>
      {justSubscribed && !gated ? (
        <s-banner tone="success">
          <s-text>Subscription approved. Your plan is now active.</s-text>
        </s-banner>
      ) : null}
      {confirming ? (
        <s-page heading="Activating your plan">
          <s-stack direction="block" gap="base">
            <s-spinner accessibilityLabel="Confirming billing"></s-spinner>
            <s-text>Confirming your plan with Shopify…</s-text>
          </s-stack>
        </s-page>
      ) : showPending && pendingPath ? (
        <AppPagePending pathname={pendingPath} search={pendingSearch} />
      ) : (
        <Outlet />
      )}
    </AppProvider>
  );
}

export function ErrorBoundary() {
  return boundary.error(useRouteError());
}

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};
