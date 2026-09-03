/** Stage 1 launcher (SPEC 6.2). Must stay under 8 KB gzipped. */
import { eligibilityAllowsLaunch } from "./eligibility.ts";
import { sendTrackPayload } from "./events.ts";
import type { WindowGlobals } from "./globals.ts";
import {
  calendarDay,
  decideHoldout,
  holdoutFromState,
} from "./holdout.ts";
import { loadVisitor, patchCampaign, visitorTypeFromState } from "./identity.ts";
import { parseFrequency, sessionAlreadyShown } from "./frequency.ts";
import { shouldDecideHoldout } from "./launch-gate.ts";
import { readPageContext } from "./page-context.ts";
import { hourInZone, targetingNeedsCart } from "./targeting.ts";

declare const __EP_BUILD_ID__: string;

try {
  boot();
} catch {
  /* never break the storefront */
}

function boot(): void {
  const w = window as Window & WindowGlobals;
  if (w.__EMAIL_POPUP_BOOTED__) return;
  w.__EMAIL_POPUP_BOOTED__ = true;
  if (w.Shopify?.designMode) return;
  if (w.matchMedia?.("(prefers-reduced-data: reduce)").matches) return;
  const shop = w.__EMAIL_POPUP_SHOP__;
  const proxy = w.__EMAIL_POPUP_PROXY__ || "/apps/capture";
  if (!shop) return;
  const start = () => {
    void run(shop, proxy, w);
  };
  const ric = (w as Window & { requestIdleCallback?: (fn: () => void) => number }).requestIdleCallback;
  const idle = (cb: () => void) => (typeof ric === "function" ? ric(cb) : setTimeout(cb, 1));
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => idle(start), { once: true });
  } else {
    idle(start);
  }
}

async function run(shop: string, proxy: string, w: Window & WindowGlobals): Promise<void> {
  try {
    const visitor = loadVisitor();
    const ac = new AbortController();
    const fetchTimeout = setTimeout(() => ac.abort(), 5000);
    const res = await fetch(
      proxy +
        "/campaigns?shop=" +
        encodeURIComponent(shop) +
        "&vid=" +
        encodeURIComponent(visitor.vid),
      {
        headers: { Accept: "application/json" },
        signal: ac.signal,
      },
    );
    clearTimeout(fetchTimeout);
    const data = (await res.json()) as {
      enabled?: boolean;
      timezone?: string;
      shopTimezone?: string;
      appVersion?: string;
      country?: string;
      campaigns?: Array<{
        id?: string;
        targeting?: unknown;
        holdoutPercent?: number;
        frequency?: { reshowAfterCloseDays?: number; suppressIfAnyPopupSeenDays?: number; preloadImages?: boolean };
        config?: { holdoutPercent?: number; frequencyDays?: number };
      }>;
    };
    if (!eligibilityAllowsLaunch(data)) return;
    const tz = data.shopTimezone || data.timezone;
    if (tz) w.__EMAIL_POPUP_TZ__ = tz;
    const campaign = data.campaigns?.[0];
    const campaignId = campaign?.id;
    if (!campaignId) return;
    const page = readPageContext(w);
    let cartTotal = page.cartTotal;
    if (cartTotal == null && targetingNeedsCart(campaign.targeting)) {
      try {
        const ac = new AbortController();
        const tid = setTimeout(() => ac.abort(), 3000);
        const cartRes = await fetch("/cart.js", { signal: ac.signal });
        clearTimeout(tid);
        const cart = (await cartRes.json()) as { total_price?: number };
        cartTotal = Number(cart.total_price || 0) / 100;
      } catch {
        cartTotal = null;
      }
    }
    const ctx = {
      path: page.path,
      pageType: page.pageType,
      referrerDomain: page.referrerDomain,
      search: page.search,
      country: String(data.country || ""),
      cartTotal,
      hour: hourInZone(Date.now(), tz || w.__EMAIL_POPUP_TZ__ || "UTC"),
      loggedIn: page.loggedIn,
    };
    const state = loadVisitor();
    const frequency = parseFrequency(campaign.frequency, campaign.config?.frequencyDays);
    if (
      !shouldDecideHoldout({
        targeting: campaign.targeting,
        ctx,
        now: Date.now(),
        frequency,
        state,
        campaign: state.campaigns[campaignId],
        sessionShown: sessionAlreadyShown(window.sessionStorage, campaignId),
      })
    ) {
      return;
    }
    const decided = decideHoldout({
      vid: state.vid,
      campaignId,
      holdoutPercent: campaign.holdoutPercent ?? campaign.config?.holdoutPercent,
      existing: holdoutFromState(state, campaignId),
      row: state.campaigns[campaignId],
      day: calendarDay(Date.now(), tz || w.__EMAIL_POPUP_TZ__ || "UTC"),
    });
    patchCampaign(campaignId, decided.patch);
    if (decided.event) {
      sendTrackPayload({
        proxy,
        shop,
        vid: state.vid,
        device: window.innerWidth < 768 ? "mobile" : "desktop",
        visitorType: visitorTypeFromState(state),
        pageType: page.pageType,
        search: page.search,
        events: [
          {
            t: Date.now(),
            campaignId,
            event: decided.event,
            payload: page.loggedIn && w.__EMAIL_POPUP_CTX__?.customerId != null
              ? { customerId: w.__EMAIL_POPUP_CTX__.customerId }
              : {},
          },
        ],
      });
    }
    if (decided.inHoldout) return;
    const base = w.__EMAIL_POPUP_APP_SRC__;
    if (!base) return;
    const version = data.appVersion || w.__EMAIL_POPUP_BUILD__ || __EP_BUILD_ID__;
    const script = document.createElement("script");
    script.async = true;
    script.src = base + (base.includes("?") ? "&" : "?") + "v=" + encodeURIComponent(version);
    document.head.appendChild(script);
  } catch {
    /* fail silent */
  }
}
