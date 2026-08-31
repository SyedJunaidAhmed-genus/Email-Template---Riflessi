import type { WindowGlobals } from "./globals.ts";

export type ResolvedPageContext = {
  path: string;
  pageType: string;
  referrerDomain: string;
  search: string;
  cartTotal: number | null;
  loggedIn: boolean;
};

export function readPageContext(
  w: Window & WindowGlobals,
  locationLike: { pathname: string; search: string } = w.location,
): ResolvedPageContext {
  const ctx = w.__EMAIL_POPUP_CTX__ || {};
  let referrerDomain = "";
  try {
    referrerDomain = w.document?.referrer ? new URL(w.document.referrer).hostname : "";
  } catch {
    referrerDomain = "";
  }
  const analyticsType = String(
    (w as Window & { ShopifyAnalytics?: { meta?: { page?: { pageType?: string } } } }).ShopifyAnalytics
      ?.meta?.page?.pageType || "",
  );
  const shopifyCustomer = Boolean(
    (w as Window & { Shopify?: { customer?: unknown } }).Shopify?.customer,
  );
  const cartCents = typeof ctx.cartTotal === "number" && Number.isFinite(ctx.cartTotal) ? ctx.cartTotal : null;
  return {
    path: locationLike.pathname || "",
    pageType: String(ctx.pageType || analyticsType || ""),
    referrerDomain,
    search: locationLike.search || "",
    cartTotal: cartCents == null ? null : cartCents / 100,
    loggedIn: ctx.customerId != null && ctx.customerId !== "" ? true : shopifyCustomer,
  };
}
