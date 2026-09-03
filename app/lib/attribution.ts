/** Order attribution waterfall (SPEC 14.1). */

export type AttributionType = "code" | "signup_window" | "holdout_control";

export const ATTRIBUTION_RANK: Record<AttributionType, number> = {
  code: 3,
  signup_window: 2,
  holdout_control: 1,
};

export function parseOrderDiscountCodes(payload: Record<string, unknown>): string[] {
  const codes = new Set<string>();
  const discounts = payload.discount_codes;
  if (Array.isArray(discounts)) {
    for (const item of discounts) {
      const code =
        typeof item === "string"
          ? item
          : item && typeof item === "object"
            ? String((item as { code?: unknown }).code || "")
            : "";
      if (code.trim()) codes.add(code.trim().toUpperCase());
    }
  }
  const applications = payload.discount_applications;
  if (Array.isArray(applications)) {
    for (const item of applications) {
      if (!item || typeof item !== "object") continue;
      const code = String((item as { code?: unknown }).code || "").trim();
      if (code) codes.add(code.toUpperCase());
    }
  }
  return [...codes];
}

export function parseOrderEmail(payload: Record<string, unknown>): string | null {
  const customer = payload.customer && typeof payload.customer === "object"
    ? (payload.customer as { email?: unknown })
    : null;
  const raw =
    (typeof payload.email === "string" && payload.email) ||
    (typeof payload.contact_email === "string" && payload.contact_email) ||
    (typeof customer?.email === "string" && customer.email) ||
    "";
  const email = raw.trim().toLowerCase();
  return email.includes("@") ? email : null;
}

export function parseShopifyCustomerId(payload: Record<string, unknown>): string | null {
  const customer = payload.customer && typeof payload.customer === "object"
    ? (payload.customer as { id?: unknown, admin_graphql_api_id?: unknown })
    : null;
  if (customer?.admin_graphql_api_id) return String(customer.admin_graphql_api_id);
  if (customer?.id != null && String(customer.id).trim()) {
    const id = String(customer.id).replace(/\D/g, "");
    return id ? `gid://shopify/Customer/${id}` : null;
  }
  return null;
}

export function parseShopifyOrderId(payload: Record<string, unknown>): string | null {
  if (payload.admin_graphql_api_id) return String(payload.admin_graphql_api_id);
  if (payload.id != null && String(payload.id).trim()) {
    const id = String(payload.id).replace(/\D/g, "");
    return id ? `gid://shopify/Order/${id}` : null;
  }
  return null;
}

export function parseOrderMoney(payload: Record<string, unknown>): {
  total: number;
  currency: string | null;
  orderedAt: string;
} {
  const total = Number(payload.total_price ?? payload.current_total_price ?? 0);
  const orderedAt =
    (typeof payload.processed_at === "string" && payload.processed_at) ||
    (typeof payload.created_at === "string" && payload.created_at) ||
    new Date().toISOString();
  const currency = typeof payload.currency === "string" ? payload.currency : null;
  return {
    total: Number.isFinite(total) ? total : 0,
    currency,
    orderedAt,
  };
}

export function chooseAttribution(input: {
  issuedCode?: { id: string; campaignId: string | null; subscriberId: string | null; variantId: string | null } | null;
  subscriber?: { id: string; campaignId: string | null; variantId: string | null; createdAt: string } | null;
  holdout?: { campaignId: string } | null;
  now?: Date;
}): {
  type: AttributionType;
  subscriberId: string | null;
  campaignId: string | null;
  variantId: string | null;
  issuedCodeId: string | null;
} | null {
  if (input.issuedCode) {
    return {
      type: "code",
      issuedCodeId: input.issuedCode.id,
      subscriberId: input.issuedCode.subscriberId,
      campaignId: input.issuedCode.campaignId,
      variantId: input.issuedCode.variantId,
    };
  }
  const now = input.now ?? new Date();
  if (input.subscriber) {
    const captured = Date.parse(input.subscriber.createdAt);
    if (Number.isFinite(captured) && now.getTime() - captured <= 30 * 24 * 60 * 60 * 1000) {
      return {
        type: "signup_window",
        issuedCodeId: null,
        subscriberId: input.subscriber.id,
        campaignId: input.subscriber.campaignId,
        variantId: input.subscriber.variantId,
      };
    }
  }
  if (input.holdout) {
    return {
      type: "holdout_control",
      issuedCodeId: null,
      subscriberId: null,
      campaignId: input.holdout.campaignId,
      variantId: null,
    };
  }
  return null;
}

export function shouldReplaceAttribution(
  existing: AttributionType | null,
  next: AttributionType,
): boolean {
  if (!existing) return true;
  return ATTRIBUTION_RANK[next] > ATTRIBUTION_RANK[existing];
}
