import { useEffect, useRef, useState } from "react";
import type { HeadersFunction, LoaderFunctionArgs, ShouldRevalidateFunctionArgs } from "react-router";
import {
  Outlet,
  useLoaderData,
  useLocation,
  useNavigation,
  useRevalidator,
  useRouteError,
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
import { isAppPageSwitch, rememberInAppClick, resolvePendingShell, shouldRevalidateAppLayout } from "../lib/app-nav";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session, admin, billing, shop } = await requireShop(request);
  const skipCache = isBillingReturn(new URL(request.url));
  const billingContext = await getBillingContext(billing, session.shop, admin, {
    pauseWhenUnpaid: false,
    skipCache,
  });
  enforceBillingGate(request, billingContext);

  if (billingContext.hasPaidPlan) {
    try {
      const { reportVisitorUsage, ensureBillingUsageJob } = await import(
        "../lib/billing-usage.server"
      );
      if (skipCache) {
        await reportVisitorUsage(admin, session.shop);
      }
      await ensureBillingUsageJob({
        shopId: shop.id,
        shopDomain: session.shop,
      });
    } catch (error) {
      console.error("reportVisitorUsage after billing return", error);
    }
  }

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
  const justSubscribed = isBillingReturn(
    new URL(`${location.pathname}${location.search}`, "https://email-popup.invalid"),
  );
  const confirming = justSubscribed && gated;
  const [clicked, setClicked] = useState<{
    pathname: string;
    search: string;
    origin: string;
  } | null>(null);
  const originPath = useRef(location.pathname);
  const ignoreHref = useRef<string | null>(null);
  const [sawLoading, setSawLoading] = useState(false);

  useEffect(() => {
    const remember = (href: string | null | undefined) => {
      if (!href) return;
      setClicked((current) => rememberInAppClick(current, href, originPath.current));
    };
    const onClick = (event: MouseEvent) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      const link = target.closest("a[href], s-link[href], s-button[href]");
      if (!link) return;
      const href = link.getAttribute("href");
      const targetAttr = link.getAttribute("target");
      const modified =
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey ||
        Boolean(targetAttr && targetAttr !== "_self");
      if (modified) {
        if (href) {
          ignoreHref.current = href;
          queueMicrotask(() => {
            if (ignoreHref.current === href) ignoreHref.current = null;
          });
        }
        return;
      }
      remember(href);
    };
    const onShopifyNavigate = (event: Event) => {
      const href = (event.target as HTMLElement | null)?.getAttribute?.("href");
      if (href && ignoreHref.current === href) {
        ignoreHref.current = null;
        return;
      }
      remember(href);
    };
    document.addEventListener("click", onClick, true);
    document.addEventListener("shopify:navigate", onShopifyNavigate, true);
    return () => {
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("shopify:navigate", onShopifyNavigate, true);
    };
  }, []);

  const stillWaiting =
    clicked !== null &&
    navigation.state === "idle" &&
    !isAppPageSwitch(clicked.origin, location.pathname) &&
    isAppPageSwitch(location.pathname, clicked.pathname);
  if (navigation.state !== "idle" && !sawLoading) {
    setSawLoading(true);
  } else if (navigation.state === "idle" && (clicked !== null || sawLoading) && !(stillWaiting && !sawLoading)) {
    setSawLoading(false);
    if (clicked) setClicked(null);
  }

  useEffect(() => {
    if (navigation.state === "idle" && !clicked) originPath.current = location.pathname;
  }, [navigation.state, location.pathname, clicked]);

  useEffect(() => {
    if (!clicked || navigation.state !== "idle") return;
    const timer = window.setTimeout(() => setClicked(null), 12_000);
    return () => window.clearTimeout(timer);
  }, [clicked, navigation.state]);

  useEffect(() => {
    if (!justSubscribed || gated) return;
    const shopifyGlobal = (
      window as Window & { shopify?: { toast?: { show: (message: string) => void } } }
    ).shopify;
    shopifyGlobal?.toast?.show("Subscription activated.");
  }, [justSubscribed, gated]);

  const pendingShell = resolvePendingShell({
    locationPathname: location.pathname,
    navigationState: navigation.state,
    navigationPathname: navigation.location?.pathname,
    navigationSearch: navigation.location?.search,
    clicked,
    sawLoading,
  });
  const showPending = Boolean(pendingShell);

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
        <ActivatingPlanNotice />
      ) : showPending && pendingShell ? (
        <AppPagePending
          pathname={pendingShell.pathname}
          search={pendingShell.search}
          billingPaid={billingContext.hasPaidPlan}
        />
      ) : (
        <Outlet />
      )}
    </AppProvider>
  );
}

function ActivatingPlanNotice() {
  const revalidator = useRevalidator();
  const [activationTimedOut, setActivationTimedOut] = useState(false);

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (revalidator.state === "idle") revalidator.revalidate();
    }, 1500);
    const timeout = window.setTimeout(() => setActivationTimedOut(true), 12_000);
    return () => {
      window.clearInterval(timer);
      window.clearTimeout(timeout);
    };
  }, [revalidator]);

  return (
    <s-page heading="Activating your plan">
      <s-stack direction="block" gap="base">
        {activationTimedOut ? (
          <>
            <s-banner tone="warning">
              <s-text>
                Shopify has not confirmed this charge yet. If you declined the
                approval, open Plans to try again.
              </s-text>
            </s-banner>
            <s-link href="/app/billing">Open Plans</s-link>
          </>
        ) : (
          <>
            <s-spinner accessibilityLabel="Confirming billing"></s-spinner>
            <s-text>Confirming your plan with Shopify…</s-text>
          </>
        )}
      </s-stack>
    </s-page>
  );
}

export function ErrorBoundary() {
  return boundary.error(useRouteError());
}

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};
