import { createHmac, timingSafeEqual } from "node:crypto";

export type RecoveredWebhook = {
  shop: string;
  topic: string;
  payload: Record<string, unknown>;
  webhookId: string;
  session: undefined;
};

export const APP_WEBHOOK_TOPICS = [
  "app/uninstalled",
  "app/scopes_update",
  "app_subscriptions/update",
  "orders/create",
  "orders/paid",
  "customers/data_request",
  "customers/redact",
  "shop/redact",
] as const;

const LIFECYCLE_WEBHOOK_TOPICS = new Set([
  "APP_UNINSTALLED",
  "SHOP_REDACT",
  "CUSTOMERS_REDACT",
  "CUSTOMERS_DATA_REQUEST",
]);

export function normalizeWebhookTopic(topic: string): string {
  return topic.toUpperCase().replace(/\/|\./g, "_");
}

export function isLifecycleWebhook(topic: string): boolean {
  return LIFECYCLE_WEBHOOK_TOPICS.has(normalizeWebhookTopic(topic));
}

export function isHardWebhookAuthFailure(error: unknown): boolean {
  return error instanceof Response && [400, 401, 405].includes(error.status);
}

export function verifyShopifyWebhookHmac(
  rawBody: string,
  hmacHeader: string | null,
  secret: string,
): boolean {
  if (!hmacHeader || !secret) return false;
  const digest = createHmac("sha256", secret).update(rawBody, "utf8").digest("base64");
  const left = Buffer.from(hmacHeader);
  const right = Buffer.from(digest);
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

export function recoverWebhookContext(input: {
  rawBody: string;
  hmacHeader: string | null;
  shop: string | null;
  topic: string | null;
  webhookId: string | null;
  secret: string;
}): RecoveredWebhook | null {
  if (!verifyShopifyWebhookHmac(input.rawBody, input.hmacHeader, input.secret)) {
    return null;
  }
  if (!input.shop || !input.topic || !input.webhookId) return null;
  let payload: Record<string, unknown> = {};
  try {
    payload = input.rawBody ? (JSON.parse(input.rawBody) as Record<string, unknown>) : {};
  } catch {
    payload = {};
  }
  return {
    shop: input.shop,
    topic: normalizeWebhookTopic(input.topic),
    payload,
    webhookId: input.webhookId,
    session: undefined,
  };
}
