/** Pure helpers for Section 7 proxy contracts. */

export const PROXY_BODY_MAX_BYTES = 32 * 1024;

export const TRACK_EVENTS = new Set([
  "impression",
  "unique",
  "open",
  "step_view",
  "step_advance",
  "game_start",
  "game_complete",
  "answer",
  "close",
  "holdout_session",
  "exposed_session",
]);

export function contentLengthTooLarge(request: Request, maxBytes = PROXY_BODY_MAX_BYTES): boolean {
  const raw = request.headers.get("content-length");
  if (!raw) return false;
  const n = Number(raw);
  return Number.isFinite(n) && n > maxBytes;
}

export function requestCountry(request: Request): string | undefined {
  const cf = request.headers.get("cf-ipcountry")?.trim();
  if (cf && cf !== "XX" && cf !== "T1") return cf.toUpperCase();
  const shopify = request.headers.get("x-shopify-client-country")?.trim();
  if (shopify) return shopify.toUpperCase();
  return undefined;
}

export function isKnownTrackEvent(event: string): boolean {
  return TRACK_EVENTS.has(event);
}

export function readSmsConsent(body: Record<string, unknown>): {
  claimed: boolean;
  checkboxChecked: boolean;
} {
  const nested =
    body.consent && typeof body.consent === "object"
      ? (body.consent as Record<string, unknown>)
      : {};
  return {
    claimed: Boolean(body.smsConsent ?? nested.sms),
    checkboxChecked: Boolean(body.smsCheckboxChecked ?? nested.smsCheckboxChecked),
  };
}

export function smsConsentWithoutCheckbox(body: Record<string, unknown>): boolean {
  const { claimed, checkboxChecked } = readSmsConsent(body);
  return claimed && !checkboxChecked;
}

export function captureReward(input: {
  shopDomain: string;
  code: string | null;
  pendingCode?: boolean;
}): {
  kind: "code";
  value: null;
  code: string | null;
  expiresAt: null;
  applyUrl: string | null;
  pendingCode: boolean;
} {
  const pending = input.pendingCode === true;
  const code = pending ? null : input.code?.trim() || null;
  return {
    kind: "code",
    value: null,
    code,
    expiresAt: null,
    applyUrl: code ? `https://${input.shopDomain}/discount/${encodeURIComponent(code)}` : null,
    pendingCode: pending,
  };
}

export function shopTimezoneFromPayload(data: {
  shopTimezone?: string;
  timezone?: string;
}): string | undefined {
  const shopTz = data.shopTimezone?.trim();
  if (shopTz) return shopTz;
  const tz = data.timezone?.trim();
  return tz || undefined;
}

/** Capture-only fields must not appear on GET /campaigns. */
export function storefrontCampaignConfig<T extends Record<string, unknown>>(config: T): Omit<T, "discountCode" | "successMessage"> {
  const rest = { ...config };
  delete rest.discountCode;
  delete rest.successMessage;
  return rest as Omit<T, "discountCode" | "successMessage">;
}

export function parseTrackDevice(value: unknown): "all" | "mobile" | "desktop" | "tablet" {
  const raw = String(value || "");
  if (raw === "mobile" || raw === "desktop" || raw === "tablet") return raw;
  return "all";
}

export function parseTrackVisitorType(value: unknown): "all" | "new" | "returning" {
  const raw = String(value || "");
  if (raw === "new" || raw === "returning") return raw;
  return "all";
}

export function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value,
  );
}

export type VariantFactDelta = {
  impressions: number;
  opens: number;
  closes: number;
  gameStarts: number;
  gameCompletes: number;
  stepAdvances: number;
};

const ZERO_VARIANT_FACTS: VariantFactDelta = {
  impressions: 0,
  opens: 0,
  closes: 0,
  gameStarts: 0,
  gameCompletes: 0,
  stepAdvances: 0,
};

/** Map a storefront track event onto bump_variant_facts counters. Unique stays on campaign facts. */
export function trackEventToVariantFacts(event: string): VariantFactDelta | null {
  if (event === "holdout_session" || event === "exposed_session") return null;
  if (event === "impression") return { ...ZERO_VARIANT_FACTS, impressions: 1 };
  if (event === "open") return { ...ZERO_VARIANT_FACTS, opens: 1 };
  if (event === "close") return { ...ZERO_VARIANT_FACTS, closes: 1 };
  if (event === "game_start") return { ...ZERO_VARIANT_FACTS, gameStarts: 1 };
  if (event === "game_complete") return { ...ZERO_VARIANT_FACTS, gameCompletes: 1 };
  if (event === "step_advance") return { ...ZERO_VARIANT_FACTS, stepAdvances: 1 };
  if (event === "unique" || event === "step_view" || event === "answer") {
    return { ...ZERO_VARIANT_FACTS };
  }
  return null;
}
