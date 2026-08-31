/** Stage 1 launcher (SPEC 6.2). Must stay under 8 KB gzipped. */
import { eligibilityAllowsLaunch } from "./eligibility.ts";
import { sendTrackPayload } from "./events.ts";
import type { WindowGlobals } from "./globals.ts";
import {
  calendarDay,
  assignHoldout,
  holdoutFromState,
  sessionPatch,
  shouldRecordSession,
} from "./holdout.ts";
import { loadVisitor, patchCampaign } from "./identity.ts";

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
    const res = await fetch(
      proxy +
        "/campaigns?shop=" +
        encodeURIComponent(shop) +
        "&vid=" +
        encodeURIComponent(visitor.vid),
      {
        headers: { Accept: "application/json" },
      },
    );
    const data = (await res.json()) as {
      enabled?: boolean;
      timezone?: string;
      appVersion?: string;
      campaigns?: Array<{ id?: string; holdoutPercent?: number; config?: { holdoutPercent?: number } }>;
    };
    if (!eligibilityAllowsLaunch(data)) return;
    if (data.timezone) w.__EMAIL_POPUP_TZ__ = data.timezone;
    const campaign = data.campaigns?.[0];
    const campaignId = campaign?.id;
    if (!campaignId) return;
    const state = loadVisitor();
    const inHoldout = assignHoldout({
      vid: state.vid,
      campaignId,
      holdoutPercent: campaign.holdoutPercent ?? campaign.config?.holdoutPercent,
      existing: holdoutFromState(state, campaignId),
    });
    const day = calendarDay(Date.now(), data.timezone || w.__EMAIL_POPUP_TZ__ || "UTC");
    if (shouldRecordSession({ row: state.campaigns[campaignId], inHoldout, day })) {
      patchCampaign(campaignId, sessionPatch(inHoldout, day));
      sendTrackPayload({
        proxy,
        shop,
        vid: state.vid,
        events: [
          {
            t: Date.now(),
            campaignId,
            event: inHoldout ? "holdout_session" : "exposed_session",
            payload: {},
          },
        ],
      });
    } else {
      patchCampaign(campaignId, { holdout: inHoldout });
    }
    if (inHoldout) return;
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
