/* eslint-env node */
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  APP_WEBHOOK_TOPICS,
  isHardWebhookAuthFailure,
  isLifecycleWebhook,
  normalizeWebhookTopic,
  recoverWebhookContext,
  verifyShopifyWebhookHmac,
} from "./webhooks.ts";

const SECRET = "shopify-webhook-secret";

function sign(body: string, secret = SECRET) {
  return createHmac("sha256", secret).update(body, "utf8").digest("base64");
}

test("Shopify topic headers normalize the way authenticate.webhook does", () => {
  assert.equal(normalizeWebhookTopic("app/uninstalled"), "APP_UNINSTALLED");
  assert.equal(normalizeWebhookTopic("shop/redact"), "SHOP_REDACT");
  assert.equal(normalizeWebhookTopic("customers/redact"), "CUSTOMERS_REDACT");
  assert.equal(normalizeWebhookTopic("app_subscriptions/update"), "APP_SUBSCRIPTIONS_UPDATE");
});

test("uninstall and GDPR topics are lifecycle webhooks", () => {
  assert.equal(isLifecycleWebhook("app/uninstalled"), true);
  assert.equal(isLifecycleWebhook("APP_UNINSTALLED"), true);
  assert.equal(isLifecycleWebhook("shop/redact"), true);
  assert.equal(isLifecycleWebhook("customers/data_request"), true);
  assert.equal(isLifecycleWebhook("orders/create"), false);
});

test("HMAC matches Shopify's base64 SHA-256 header", () => {
  const body = '{"id":1}';
  assert.equal(verifyShopifyWebhookHmac(body, sign(body), SECRET), true);
  assert.equal(verifyShopifyWebhookHmac(body, sign(body, "other"), SECRET), false);
  assert.equal(verifyShopifyWebhookHmac(body, null, SECRET), false);
});

test("recoverWebhookContext keeps a valid HMAC webhook without a session", () => {
  const rawBody = '{"shop_id":84356989157}';
  const recovered = recoverWebhookContext({
    rawBody,
    hmacHeader: sign(rawBody),
    shop: "app-review.myshopify.com",
    topic: "app/uninstalled",
    webhookId: "0188271e-985b-55a4-8df5-16dc24382bd4",
    secret: SECRET,
  });
  assert.ok(recovered);
  assert.equal(recovered.shop, "app-review.myshopify.com");
  assert.equal(recovered.topic, "APP_UNINSTALLED");
  assert.equal(recovered.webhookId, "0188271e-985b-55a4-8df5-16dc24382bd4");
  assert.equal(recovered.session, undefined);
  assert.equal(recovered.payload.shop_id, 84356989157);
});

test("recoverWebhookContext rejects a tampered HMAC", () => {
  const recovered = recoverWebhookContext({
    rawBody: "{}",
    hmacHeader: sign("{}", "nope"),
    shop: "app-review.myshopify.com",
    topic: "shop/redact",
    webhookId: "wh_1",
    secret: SECRET,
  });
  assert.equal(recovered, null);
});

test("401 400 and 405 stay auth failures; token-refresh 500s do not", () => {
  assert.equal(isHardWebhookAuthFailure(new Response(null, { status: 401 })), true);
  assert.equal(isHardWebhookAuthFailure(new Response(null, { status: 400 })), true);
  assert.equal(isHardWebhookAuthFailure(new Response(null, { status: 405 })), true);
  assert.equal(isHardWebhookAuthFailure(new Response(null, { status: 500 })), false);
  assert.equal(isHardWebhookAuthFailure(new Error("invalid_subject_token")), false);
});

test("webhook handler recovers when Shopify session refresh fails after HMAC", () => {
  const source = readFileSync(new URL("./webhooks.server.ts", import.meta.url), "utf8");
  assert.match(source, /request\.clone\(\)/);
  assert.match(source, /isHardWebhookAuthFailure/);
  assert.match(source, /recoverWebhookContext/);
  assert.match(source, /continuing without session/);
  assert.match(source, /webhookAlreadyProcessed/);
  assert.match(source, /markWebhookProcessed/);
  assert.match(source, /webhook handler failed[\s\S]*return new Response\(\)/);
});

test("every subscribed webhook has a route that acks POST and rejects GET", () => {
  const toml = readFileSync(new URL("../../shopify.app.toml", import.meta.url), "utf8");
  const routes: Record<(typeof APP_WEBHOOK_TOPICS)[number], string> = {
    "app/uninstalled": "webhooks.app.uninstalled.tsx",
    "app/scopes_update": "webhooks.app.scopes_update.tsx",
    "app_subscriptions/update": "webhooks.app.subscriptions_update.tsx",
    "orders/create": "webhooks.orders.create.tsx",
    "orders/paid": "webhooks.orders.paid.tsx",
    "customers/data_request": "webhooks.customers.data_request.tsx",
    "customers/redact": "webhooks.customers.redact.tsx",
    "shop/redact": "webhooks.shop.redact.tsx",
  };
  for (const topic of APP_WEBHOOK_TOPICS) {
    assert.match(toml, new RegExp(`["']${topic}["']`));
    const route = readFileSync(new URL(`../routes/${routes[topic]}`, import.meta.url), "utf8");
    assert.match(route, /handleWebhook/);
    assert.match(route, /export const loader/);
    assert.match(route, /status: 405/);
  }
});
