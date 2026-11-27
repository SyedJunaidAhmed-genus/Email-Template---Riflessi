import { useEffect, useRef, useState } from "react";
import type { HeadersFunction, LoaderFunctionArgs, ShouldRevalidateFunctionArgs } from "react-router";
import {
  Outlet,
  useLoaderData,
  useLocation,
  useNavigation,
  useRouteError,
} from "react-router";
import { NavMenu } from "@shopify/app-bridge-react";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { AppProvider } from "@shopify/shopify-app-react-router/react";
import { SessionTokenProbe } from "../components/session-token-probe";
import { AppPagePending } from "../components/app-page-pending";
import { requireShop } from "../lib/require-shop.server";
import { isThemeAppEmbedEnabled } from "../lib/theme-embed.server";
import { isAppPageSwitch, rememberInAppClick, resolvePendingShell, shouldRevalidateAppLayout } from "../lib/app-nav";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session, admin, shop } = await requireShop(request);
  const themeAppEmbedEnabled = await isThemeAppEmbedEnabled(admin, session.shop);

  return {
    apiKey: process.env.SHOPIFY_API_KEY || "",
    shop: session.shop,
    shopName: shop.name || shop.shop_domain,
    themeAppEmbedEnabled,
  };
};

export function shouldRevalidate({
  currentUrl,
  nextUrl,
  formMethod,
}: ShouldRevalidateFunctionArgs) {
  return shouldRevalidateAppLayout({
    formMethod,
    currentPathname: currentUrl.pathname,
    nextPathname: nextUrl.pathname,
  });
}

export default function App() {
  const { apiKey } = useLoaderData<typeof loader>();
  const location = useLocation();
  const navigation = useNavigation();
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
        <a href="/app" rel="home">
          Dashboard
        </a>
        <a href="/app/campaigns">Campaigns</a>
        <a href="/app/reports">Reports</a>
        <a href="/app/ab-tests">Tests</a>
        <a href="/app/subscribers">Subscribers</a>
        <a href="/app/integrations">Integrations</a>
        <a href="/app/settings">Settings</a>
      </NavMenu>
      {showPending && pendingShell ? (
        <AppPagePending pathname={pendingShell.pathname} search={pendingShell.search} />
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
