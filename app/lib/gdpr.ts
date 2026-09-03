export type GdprCustomerIds = {
  email: string | null;
  phone: string | null;
  shopifyCustomerId: string | null;
};

export type GdprCustomerPackage = {
  email: string | null;
  phone: string | null;
  shopify_customer_id: string | null;
  assembled_at: string;
  due_at: string;
  subscribers: unknown[];
  issued_codes: unknown[];
  attributed_orders: unknown[];
  report_attributed_orders: unknown[];
  answers: unknown[];
  answer_facts: unknown[];
  answer_facts_note: string;
};

export const ANSWER_FACTS_NOTE =
  "answer_facts are shop-level aggregates with no email or phone. Personal quiz answers are listed under answers and on each subscriber row.";

const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

export function parseGdprCustomer(payload: Record<string, unknown>): GdprCustomerIds {
  const customer =
    payload.customer && typeof payload.customer === "object"
      ? (payload.customer as Record<string, unknown>)
      : {};
  const emailRaw =
    (typeof customer.email === "string" && customer.email) ||
    (typeof payload.email === "string" && payload.email) ||
    "";
  const phoneRaw =
    (typeof customer.phone === "string" && customer.phone) ||
    (typeof payload.phone === "string" && payload.phone) ||
    "";
  const idRaw = customer.id ?? payload.customer_id;
  return {
    email: emailRaw.trim() || null,
    phone: phoneRaw.trim() || null,
    shopifyCustomerId: idRaw == null || idRaw === "" ? null : String(idRaw),
  };
}

export function dataRequestDueAt(receivedAt: Date): string {
  return new Date(receivedAt.getTime() + THIRTY_DAYS_MS).toISOString();
}

export function emptyGdprPackage(
  ids: GdprCustomerIds,
  now = new Date(),
): GdprCustomerPackage {
  return {
    email: ids.email,
    phone: ids.phone,
    shopify_customer_id: ids.shopifyCustomerId,
    assembled_at: now.toISOString(),
    due_at: dataRequestDueAt(now),
    subscribers: [],
    issued_codes: [],
    attributed_orders: [],
    report_attributed_orders: [],
    answers: [],
    answer_facts: [],
    answer_facts_note: ANSWER_FACTS_NOTE,
  };
}

export function answersFromSubscribers(subscribers: Array<Record<string, unknown>>): unknown[] {
  return subscribers.map((row) => ({
    subscriber_id: row.id ?? null,
    answers: row.answers && typeof row.answers === "object" ? row.answers : {},
    consent_snapshot: row.consent_snapshot ?? null,
  }));
}
