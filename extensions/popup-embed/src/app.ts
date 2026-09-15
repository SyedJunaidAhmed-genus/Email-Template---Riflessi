/** Stage 2 app (SPEC 6.2). Loaded only if the launcher found a campaign. */
import type { Action, ElementNode, PopupDocument } from "@email-popup/schema";
import { renderPopup } from "@email-popup/renderer";
import { labelForOutcomeKey } from "../../../packages/games/src/outcome-list.ts";
import { createEventBatcher, sendTrackPayload, storefrontGameTrack } from "./events.ts";
import type { WindowGlobals } from "./globals.ts";
import {
  calendarDay,
  decideHoldout,
  holdoutFromState,
} from "./holdout.ts";
import {
  loadVisitor,
  patchCampaign,
  shouldCountUnique,
  visitorTypeFromState,
} from "./identity.ts";
import { frequencyBlocksShow, markSessionShown, parseFrequency, sessionAlreadyShown } from "./frequency.ts";
import { documentForCampaign, type LegacyCampaign } from "./legacy-document.ts";
import {
  armTriggers,
  bumpPageCount,
  campaignTriggers,
  currentDevice,
} from "./triggers.ts";
import { applyAutoDelay, resolveShownDelay } from "./auto-delay.ts";
import {
  hourInZone,
  targetingAllowsShow,
  targetingNeedsCart,
} from "./targeting.ts";
import { readPageContext } from "./page-context.ts";
import { assignVariant } from "./variant.ts";
import {
  announceFormError,
  collectGameId,
  collectPopupAnswers,
  validateCaptureFields,
} from "./capture-answers.ts";
import { mountPopupGames } from "./game-host.ts";
import {
  firstContentStepId,
  nextAfterCapture,
  resolveGoto,
  shouldAdvanceOnAnswer,
} from "./step-flow.ts";

function firstGameConfig(doc: PopupDocument): unknown {
  const walk = (node: ElementNode | undefined): unknown => {
    if (!node) return null;
    if (node.type === "game") return node.props.config ?? {};
    for (const child of node.children || []) {
      const found = walk(child);
      if (found != null) return found;
    }
    return null;
  };
  for (const step of doc.steps) {
    const found = walk(step.content);
    if (found != null) return found;
  }
  return null;
}

const w = window as Window & WindowGlobals;
const shop = w.__EMAIL_POPUP_SHOP__;
const proxy = w.__EMAIL_POPUP_PROXY__ || "/apps/capture";
let shopTz = w.__EMAIL_POPUP_TZ__ || "UTC";
let useShadowDom = false;
let signupHook = "";
let smsConsentText = "";
let emailConsentText = "";
let shopAutoDelay: number | null = null;
const visitor = loadVisitor();

const batcher = createEventBatcher({
  flush(events) {
    sendTrackPayload({
      proxy,
      shop: shop || "",
      vid: visitor.vid,
      device: currentDevice(window.innerWidth),
      visitorType: visitorTypeFromState(visitor),
      pageType: readPageContext(window as Window & WindowGlobals).pageType,
      search: window.location.search,
      events,
    });
  },
});

try {
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") batcher.drain();
  });
} catch {
  /* ignore */
}

try {
  if (shop) void start();
} catch {
  /* never break the storefront */
}

function track(
  campaignId: string,
  event: string,
  extra: { variantId?: string; stepId?: string | null; payload?: Record<string, unknown> } = {},
): void {
  batcher.enqueue({
    campaignId,
    event,
    variantId: extra.variantId,
    stepId: extra.stepId ?? null,
    payload: extra.payload,
  });
}

async function start(): Promise<void> {
  try {
    const res = await fetch(
      proxy +
        "/campaigns?shop=" +
        encodeURIComponent(shop!) +
        "&vid=" +
        encodeURIComponent(visitor.vid),
      {
        headers: { Accept: "application/json" },
      },
    );
    const data = (await res.json()) as {
      enabled?: boolean;
      timezone?: string;
      shopTimezone?: string;
      country?: string;
      useShadowDom?: boolean;
      signupHook?: string;
      autoDelaySeconds?: number | null;
      consent?: { smsText?: string; emailText?: string };
      campaigns?: Array<LegacyCampaign & { holdoutPercent?: number }>;
    };
    if (data.enabled !== true) return;
    if (data.shopTimezone || data.timezone) shopTz = data.shopTimezone || data.timezone || shopTz;
    useShadowDom = data.useShadowDom === true;
    signupHook = String(data.signupHook || "");
    smsConsentText = String(data.consent?.smsText || "");
    emailConsentText = String(data.consent?.emailText || "");
    shopAutoDelay = typeof data.autoDelaySeconds === "number" ? data.autoDelaySeconds : null;
    const campaign = data.campaigns?.[0];
    if (!campaign) return;
    const page = readPageContext(w);
    let cartTotal = page.cartTotal;
    if (cartTotal == null && targetingNeedsCart(campaign.targeting)) {
      try {
        const cartRes = await fetch("/cart.js");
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
      hour: hourInZone(Date.now(), shopTz),
      loggedIn: page.loggedIn,
    };
    if (!targetingAllowsShow(campaign.targeting, ctx)) return;
    if (frequencyBlocksCampaign(campaign)) return;
    const state = loadVisitor();
    const decided = decideHoldout({
      vid: state.vid,
      campaignId: campaign.id,
      holdoutPercent: campaign.holdoutPercent ?? campaign.config?.holdoutPercent,
      existing: holdoutFromState(state, campaign.id),
      row: state.campaigns[campaign.id],
      day: calendarDay(Date.now(), shopTz),
    });
    patchCampaign(campaign.id, decided.patch);
    if (decided.event) track(campaign.id, decided.event);
    if (decided.inHoldout) return;
    let variantId = campaign.id;
    try {
      variantId = assignVariant({
        vid: state.vid,
        campaignId: campaign.id,
        variants: campaign.variants,
        existing: state.campaigns[campaign.id]?.variantId,
      });
      patchCampaign(campaign.id, { variantId });
    } catch {
      /* never throw */
    }
    arm(campaign, variantId);
  } catch {
    /* fail closed */
  }
}

function frequencyBlocksCampaign(campaign: LegacyCampaign): boolean {
  const frequency = parseFrequency(campaign.frequency, campaign.config?.frequencyDays);
  const state = loadVisitor();
  return frequencyBlocksShow({
    now: Date.now(),
    frequency,
    state,
    campaign: state.campaigns[campaign.id],
    sessionShown: sessionAlreadyShown(window.sessionStorage, campaign.id),
  });
}

function arm(campaign: LegacyCampaign, variantId: string): void {
  if (frequencyBlocksCampaign(campaign)) return;
  const fire = () => {
    if (document.querySelector("[data-ep-overlay]")) return;
    if (frequencyBlocksCampaign(campaign)) return;
    showCampaign(campaign, variantId);
  };
  const frequency = parseFrequency(campaign.frequency, campaign.config?.frequencyDays);
  const show = frequency.preloadImages ? () => preloadThenShow(campaign, variantId, fire) : fire;
  try {
    const pageCount = bumpPageCount(window.sessionStorage);
    armTriggers(applyAutoDelay(campaignTriggers(campaign), resolveShownDelay(visitor.vid, shopAutoDelay)), show, {
      device: currentDevice(window.innerWidth),
      document,
      window,
      pageCount,
      fetchCart: async () => {
        try {
          const res = await fetch("/cart.js");
          const cart = (await res.json()) as { total_price?: number };
          return Number(cart.total_price || 0) / 100;
        } catch {
          return null;
        }
      },
    });
  } catch {
    /* never break the storefront */
  }
}

function preloadThenShow(campaign: LegacyCampaign, variantId: string, show: () => void): void {
  const urls: string[] = [];
  const doc = documentForCampaign(campaign, variantId);
  collectHttpUrls(doc?.steps?.[0], urls);
  if (!urls.length) {
    show();
    return;
  }
  let left = urls.length;
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    show();
  };
  window.setTimeout(finish, 4000);
  for (const url of urls) {
    try {
      const img = new Image();
      img.onload = () => {
        left -= 1;
        if (left <= 0) finish();
      };
      img.onerror = () => {
        left -= 1;
        if (left <= 0) finish();
      };
      img.src = url;
    } catch {
      left -= 1;
      if (left <= 0) finish();
    }
  }
}

function collectHttpUrls(value: unknown, out: string[]): void {
  if (typeof value === "string" && /^https?:\/\//i.test(value)) out.push(value);
  else if (value && typeof value === "object") {
    for (const child of Object.values(value as Record<string, unknown>)) collectHttpUrls(child, out);
  }
}

function showCampaign(campaign: LegacyCampaign, variantId: string): void {
  const doc = documentForCampaign(campaign, variantId);
  if (!doc) return;
  let currentStepId = firstContentStepId(doc);
  let rendered: ReturnType<typeof renderPopup> = null;
  let goTo = (stepId: string) => {
    currentStepId = stepId;
    try {
      rendered?.setStep(stepId);
    } catch {
      /* fail silent */
    }
  };
  rendered = renderPopup(doc, {
    useShadow: useShadowDom,
    stepId: currentStepId || undefined,
    smsConsentText: smsConsentText || undefined,
    emailConsentText: emailConsentText || undefined,
    fillKnownExpressions: true,
    onClose: () => {
      const now = Date.now();
      patchCampaign(campaign.id, { lastClosedAt: now }, { lastPopupAt: now, lastClosedAt: now });
      track(campaign.id, "close", {
        variantId,
        stepId: currentStepId || null,
        payload: { method: "x", stepId: currentStepId },
      });
    },
    onAction: (action: Action) => {
      try {
        if (action.kind !== "goto_step") return;
        const next = resolveGoto(doc, currentStepId, String(action.stepId));
        if (next) goTo(next);
      } catch {
        /* fail silent */
      }
    },
  });
  if (!rendered) return;
  const innerSet = rendered.setStep.bind(rendered);
  const appSrc = w.__EMAIL_POPUP_APP_SRC__ || "";
  const gameStartedAt = new Map<string, number>();
  let lastGameId = collectGameId(rendered.root) || "";
  let lastOutcomeKey = "";
  let destroyGames = () => {};
  let remountGames = () => {};
  goTo = (stepId: string) => {
    if (!stepId || stepId === currentStepId) return;
    const from = currentStepId;
    if (from) {
      track(campaign.id, "step_advance", {
        variantId,
        stepId: from,
        payload: { fromStepId: from, toStepId: stepId },
      });
    }
    currentStepId = stepId;
    try {
      innerSet(stepId);
    } catch {
      /* fail silent */
    }
    remountGames();
    track(campaign.id, "step_view", {
      variantId,
      stepId,
      payload: { stepId },
    });
  };
  remountGames = () => {
    try {
      destroyGames();
    } catch {
      /* fail silent */
    }
    destroyGames = () => {};
    void mountPopupGames({
      root: rendered!.root,
      theme: doc.theme,
      appSrc,
      isMobile: currentDevice(window.innerWidth) === "mobile",
      prefersReducedMotion: Boolean(
        window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches,
      ),
      onEvent: (gameId, event) => {
        if (event.type === "start") {
          lastGameId = gameId;
          gameStartedAt.set(gameId, Date.now());
          const { event: name, payload } = storefrontGameTrack(gameId, "start");
          track(campaign.id, name, { variantId, payload });
        }
        if (event.type === "complete") {
          lastGameId = gameId;
          lastOutcomeKey = event.outcomeKey || "";
          const started = gameStartedAt.get(gameId);
          const { event: name, payload } = storefrontGameTrack(gameId, "complete", {
            result: event.result,
            score: event.score,
            outcomeKey: event.outcomeKey,
            durationMs: started != null ? Date.now() - started : undefined,
          });
          track(campaign.id, name, { variantId, payload });
          try {
            rendered!.setExpressions({
              prize: labelForOutcomeKey(firstGameConfig(doc), lastOutcomeKey),
            });
          } catch {
            /* fail silent */
          }
          try {
            const next = resolveGoto(doc, currentStepId, "next");
            if (next) goTo(next);
          } catch {
            /* fail silent */
          }
        }
      },
    })
      .then((stop) => {
        destroyGames = stop;
      })
      .catch(() => {
        /* fail silent */
      });
  };
  rendered.setStep = goTo;
  markSessionShown(window.sessionStorage, campaign.id);
  const innerDestroy = rendered.destroy;
  rendered.destroy = () => {
    destroyGames();
    innerDestroy();
  };
  bindCapture({
    root: rendered.root,
    campaign,
    variantId,
    closePopup: () => rendered?.destroy(),
    getStepId: () => currentStepId,
    getGameId: () => lastGameId || collectGameId(rendered!.root) || "",
    getOutcomeKey: () => lastOutcomeKey,
    goTo,
    doc,
  });
  try {
    rendered.root.addEventListener("change", (event) => {
      try {
        const el = event.target as HTMLInputElement | null;
        const key = el?.getAttribute?.("data-question-key")?.trim();
        const value = String(el?.value || "").trim();
        if (!key || !value || !el?.checked) return;
        track(campaign.id, "answer", {
          variantId,
          stepId: currentStepId || null,
          payload: { stepId: currentStepId, questionKey: key, value },
        });
        const step = doc.steps.find((item) => item.id === currentStepId);
        if (shouldAdvanceOnAnswer(step)) {
          const next = resolveGoto(doc, currentStepId, "next");
          if (next) goTo(next);
        }
      } catch {
        /* fail silent */
      }
    });
  } catch {
    /* fail silent */
  }
  onPopupPainted(rendered.root, campaign.id, variantId, () => currentStepId);
  remountGames();
}

function runSignupHook(input: {
  email: string;
  phone: string;
  name: string;
  answers: Record<string, string>;
  campaign: string;
  variant: string;
  game: string;
  code: string;
}): void {
  if (!signupHook) return;
  try {
    const fn = new Function(
      "email",
      "phone",
      "name",
      "answers",
      "campaign",
      "variant",
      "game",
      "code",
      signupHook,
    );
    fn(
      input.email,
      input.phone,
      input.name,
      input.answers,
      input.campaign,
      input.variant,
      input.game,
      input.code,
    );
  } catch {
    /* fail silent */
  }
}

function attachLiveReward(
  host: ParentNode,
  input: {
    pending: boolean;
    successMessage?: string;
    code: string | null;
    applyUrl: string;
    closePopup: () => void;
  },
): HTMLElement {
  host.querySelector("[data-ep-reward-live]")?.remove();
  const wrap = document.createElement("div");
  wrap.setAttribute("data-ep-reward-live", "true");
  const ok = document.createElement("p");
  if (input.pending) ok.textContent = input.successMessage || "Your code is on its way by email";
  else ok.textContent = (input.successMessage || "You are in.") + (input.code ? " Code: " + input.code : "");
  wrap.appendChild(ok);
  if (input.code && input.applyUrl) {
    const copy = document.createElement("button");
    copy.type = "button";
    copy.textContent = "Copy code";
    copy.addEventListener("click", () => {
      try {
        void navigator.clipboard?.writeText(input.code!);
      } catch {
        /* ignore */
      }
    });
    const shopNow = document.createElement("button");
    shopNow.type = "button";
    shopNow.textContent = "Shop now";
    shopNow.addEventListener("click", () => {
      location.href = input.applyUrl;
    });
    const cont = document.createElement("button");
    cont.type = "button";
    cont.textContent = "Continue shopping";
    cont.addEventListener("click", () => {
      try {
        void fetch(input.applyUrl, { credentials: "omit" });
      } catch {
        /* ignore */
      }
      input.closePopup();
    });
    wrap.appendChild(copy);
    wrap.appendChild(shopNow);
    wrap.appendChild(cont);
  }
  host.appendChild(wrap);
  return wrap;
}

function bindCapture(input: {
  root: HTMLElement;
  campaign: LegacyCampaign;
  variantId: string;
  closePopup: () => void;
  getStepId: () => string;
  getGameId: () => string;
  getOutcomeKey: () => string;
  goTo: (stepId: string) => void;
  doc: PopupDocument;
}): void {
  const { root, campaign, variantId, closePopup, getStepId, getGameId, getOutcomeKey, goTo, doc } = input;
  let savedEmail = "";
  let savedPhone = "";
  root.addEventListener("submit", (event) => {
    event.preventDefault();
    const form = event.target as HTMLFormElement;
    try {
      const clientError = validateCaptureFields(form);
      if (clientError) {
        announceFormError(form, clientError);
        return;
      }
    } catch {
      /* fail silent */
    }
    const smsBox = root.querySelector('[data-ep-consent="sms"]') as HTMLInputElement | null;
    const emailBox = root.querySelector('[data-ep-consent="email"]') as HTMLInputElement | null;
    const smsChecked = !!(smsBox && smsBox.checked);
    const emailChecked = emailBox ? emailBox.checked : true;
    const answers = collectPopupAnswers(root);
    const outcomeKey = getOutcomeKey();
    if (outcomeKey && !answers.game_result) answers.game_result = outcomeKey;
    const gameId = getGameId() || collectGameId(root);
    const email =
      (form.querySelector('input[type="email"]') as HTMLInputElement | null)?.value || savedEmail;
    const phone =
      (form.querySelector('input[type="tel"]') as HTMLInputElement | null)?.value || savedPhone;
    savedEmail = email;
    savedPhone = phone;
    const name = (form.querySelector('input[name="name"], input[autocomplete="name"]') as HTMLInputElement | null)?.value || "";
    fetch(proxy + "/capture?shop=" + encodeURIComponent(shop!), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        vid: visitor.vid,
        campaignId: campaign.id,
        variantId,
        stepId: getStepId(),
        email,
        phone,
        emailConsent: emailChecked,
        smsConsent: smsChecked,
        smsCheckboxChecked: smsChecked,
        pageUrl: location.href,
        referrer: document.referrer || "",
        pageType: readPageContext(w).pageType,
        search: location.search,
        ...(Object.keys(answers).length ? { answers } : {}),
        extra: {
          ...(gameId ? { game: gameId } : {}),
        },
        storefrontCountry: String(w.__EMAIL_POPUP_CTX__?.country || ""),
        device: currentDevice(window.innerWidth),
        visitorType: visitorTypeFromState(visitor),
      }),
    })
      .then((res) =>
        res.json().then((json: {
          error?: string;
          successMessage?: string;
          discountCode?: string;
          pendingCode?: boolean;
          reward?: { code?: string | null; applyUrl?: string | null; pendingCode?: boolean };
        }) => {
          if (!res.ok) throw new Error(json.error || "Could not subscribe");
          return json;
        }),
      )
      .then((json) => {
        const now = Date.now();
        patchCampaign(
          campaign.id,
          { converted: true, lastClosedAt: now },
          { lastPopupAt: now, lastClosedAt: now, subscribed: true },
        );
        const pending = json.pendingCode || json.reward?.pendingCode;
        const code = json.discountCode || json.reward?.code || null;
        const applyUrl = json.reward?.applyUrl || "";
        runSignupHook({
          email,
          phone,
          name,
          answers,
          campaign: campaign.id,
          variant: variantId,
          game: gameId || "",
          code: code || "",
        });
        const next = nextAfterCapture(doc, getStepId());
        if (next) {
          goTo(next);
          const nextStep = doc.steps.find((step) => step.id === next);
          if (nextStep?.type === "reward") {
            const slot = root.querySelector("[data-ep-type='placeholder']") || root;
            attachLiveReward(slot, {
              pending: Boolean(pending),
              successMessage: json.successMessage,
              code,
              applyUrl,
              closePopup,
            });
          }
          return;
        }
        attachLiveReward(form.parentNode || form, {
          pending: Boolean(pending),
          successMessage: json.successMessage,
          code,
          applyUrl,
          closePopup,
        });
        try {
          form.remove();
        } catch {
          /* fail silent */
        }
      })
      .catch((error: Error) => {
        try {
          announceFormError(form, error.message || "Try again");
        } catch {
          /* fail silent */
        }
      });
  });
}

function onPopupPainted(
  overlay: HTMLElement,
  campaignId: string,
  variantId: string,
  getStepId: () => string,
): void {
  let sent = false;
  const fire = () => {
    if (sent) return;
    sent = true;
    try {
      track(campaignId, "impression", { variantId });
      if (shouldCountUnique(loadVisitor().campaigns[campaignId]?.lastSeenAt, Date.now(), shopTz)) {
        track(campaignId, "unique", { variantId });
      }
      const stepId = getStepId();
      if (stepId) {
        track(campaignId, "step_view", { variantId, stepId, payload: { stepId } });
      }
      const now = Date.now();
      markSessionShown(window.sessionStorage, campaignId);
      patchCampaign(campaignId, { lastSeenAt: now }, { lastPopupAt: now });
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

