/** Stage 2 app (SPEC 6.2). Loaded only if the launcher found a campaign. */
import { renderPopup } from "@email-popup/renderer";
import type { WindowGlobals } from "./globals.ts";
import { STATE_KEY } from "./globals.ts";
import { campaignToDocument, type LegacyCampaign } from "./legacy-document.ts";

const w = window as Window & WindowGlobals;
const shop = w.__EMAIL_POPUP_SHOP__;
const proxy = w.__EMAIL_POPUP_PROXY__ || "/apps/capture";
let shopTz = w.__EMAIL_POPUP_TZ__ || "UTC";

try {
  if (shop) void start();
} catch {
  /* never break the storefront */
}

async function start(): Promise<void> {
  try {
    const res = await fetch(proxy + "/campaigns?shop=" + encodeURIComponent(shop!), {
      headers: { Accept: "application/json" },
    });
    const data = (await res.json()) as {
      enabled?: boolean;
      timezone?: string;
      campaigns?: LegacyCampaign[];
    };
    if (data.enabled !== true) return;
    if (data.timezone) shopTz = data.timezone;
    const campaign = data.campaigns?.[0];
    if (!campaign) return;
    arm(campaign);
  } catch {
    /* fail closed */
  }
}

function arm(campaign: LegacyCampaign): void {
  const config = campaign.config || {};
  if (wasSeen(campaign.id, Number(config.frequencyDays || 7))) return;
  const trigger = config.trigger || { type: "delay", delayMs: 4000 };
  const show = () => {
    if (document.querySelector("[data-ep-overlay]")) return;
    showCampaign(campaign);
  };
  if (trigger.type === "exit") {
    document.addEventListener("mouseout", (ev) => {
      if (ev.clientY <= 0) show();
    }, { once: true });
    return;
  }
  if (trigger.type === "scroll") {
    const pct = Number(trigger.scrollPercent || 40);
    const onScroll = () => {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      if (max > 0 && window.scrollY / max >= pct / 100) {
        window.removeEventListener("scroll", onScroll);
        show();
      }
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return;
  }
  setTimeout(show, Number(trigger.delayMs || 4000));
}

function showCampaign(campaign: LegacyCampaign): void {
  const doc = campaignToDocument(campaign);
  if (!doc) return;
  const rendered = renderPopup(doc, {
    onClose: () => {
      markSeen(campaign.id);
      track(campaign.id, "close");
    },
  });
  if (!rendered) return;
  bindCapture(rendered.root, campaign);
  onPopupPainted(rendered.root, campaign.id);
}

function bindCapture(root: HTMLElement, campaign: LegacyCampaign): void {
  root.addEventListener("submit", (event) => {
    event.preventDefault();
    const form = event.target as HTMLFormElement;
    const smsBox = root.querySelector('[data-ep-consent="sms"]') as HTMLInputElement | null;
    const smsChecked = !!(smsBox && smsBox.checked);
    fetch(proxy + "/capture?shop=" + encodeURIComponent(shop!), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        campaignId: campaign.id,
        email: (form.querySelector('input[type="email"]') as HTMLInputElement | null)?.value,
        phone: (form.querySelector('input[type="tel"]') as HTMLInputElement | null)?.value,
        emailConsent: true,
        smsConsent: smsChecked,
        smsCheckboxChecked: smsChecked,
        smsConsentText: smsBox?.parentElement?.textContent || "",
        pageUrl: location.href,
        referrer: document.referrer || "",
      }),
    })
      .then((res) =>
        res.json().then((json: { error?: string; successMessage?: string; discountCode?: string }) => {
          if (!res.ok) throw new Error(json.error || "Could not subscribe");
          return json;
        }),
      )
      .then((json) => {
        markSeen(campaign.id);
        const ok = document.createElement("p");
        ok.textContent = (json.successMessage || "You are in.") + (json.discountCode ? " Code: " + json.discountCode : "");
        form.replaceWith(ok);
      })
      .catch((error: Error) => {
        const err = document.createElement("p");
        err.textContent = error.message || "Try again";
        form.prepend(err);
      });
  });
}

function onPopupPainted(overlay: HTMLElement, campaignId: string): void {
  let sent = false;
  const fire = () => {
    if (sent) return;
    sent = true;
    try {
      track(campaignId, "impression");
      if (shouldCountUnique(campaignId)) track(campaignId, "unique");
      const state = loadState();
      state.campaigns[campaignId] = { lastSeenAt: Date.now() };
      localStorage.setItem(STATE_KEY, JSON.stringify(state));
    } catch {
      /* fail silent */
    }
  };
  requestAnimationFrame(() => {
    try {
      if (typeof IntersectionObserver === "undefined") {
        fire();
        return;
      }
      const observer = new IntersectionObserver((entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          observer.disconnect();
          fire();
        }
      }, { threshold: 0.01 });
      observer.observe(overlay);
      setTimeout(fire, 1000);
    } catch {
      fire();
    }
  });
}

function shopCalendarDay(ms: number): string {
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone: shopTz, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(ms));
  } catch {
    return new Date(ms).toISOString().slice(0, 10);
  }
}

function loadState(): { campaigns: Record<string, { lastSeenAt?: number }> } {
  try {
    const parsed = JSON.parse(localStorage.getItem(STATE_KEY) || "null") as { campaigns?: Record<string, { lastSeenAt?: number }> } | null;
    if (parsed && typeof parsed === "object") return { campaigns: parsed.campaigns || {} };
  } catch {
    /* private browsing */
  }
  return { campaigns: {} };
}

function shouldCountUnique(campaignId: string): boolean {
  const row = loadState().campaigns[campaignId];
  if (!row?.lastSeenAt) return true;
  return shopCalendarDay(row.lastSeenAt) < shopCalendarDay(Date.now());
}

function seenKey(id: string): string {
  return "email_popup_seen_" + id;
}

function wasSeen(id: string, days: number): boolean {
  try {
    const ts = Number(localStorage.getItem(seenKey(id)));
    return Boolean(ts) && Date.now() - ts < days * 86400000;
  } catch {
    return false;
  }
}

function markSeen(id: string): void {
  try {
    localStorage.setItem(seenKey(id), String(Date.now()));
  } catch {
    /* private browsing */
  }
}

function track(campaignId: string, event: string): void {
  fetch(proxy + "/track?shop=" + encodeURIComponent(shop!), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ campaignId, event }),
    keepalive: true,
  }).catch(() => {});
}
