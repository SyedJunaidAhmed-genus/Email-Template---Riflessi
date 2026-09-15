/* eslint-env node */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const klaviyo = readFileSync(new URL("./klaviyo.server.ts", import.meta.url), "utf8");
const integrations = readFileSync(
  new URL("../routes/app.integrations.tsx", import.meta.url),
  "utf8",
);
const callback = readFileSync(
  new URL("../routes/integrations.klaviyo.callback.tsx", import.meta.url),
  "utf8",
);

test("Klaviyo secrets are encrypted and never selected for the admin UI", () => {
  assert.match(klaviyo, /encryptSecret/);
  assert.match(klaviyo, /decryptSecret/);
  assert.match(klaviyo, /Bearer /);
  assert.match(klaviyo, /Klaviyo-API-Key/);
  assert.match(klaviyo, /profile-import/);
  assert.match(klaviyo, /klaviyoSubscribeProfile/);
  assert.match(klaviyo, /klaviyoProfileImportAttributes/);
  assert.match(klaviyo, /grant_type: "refresh_token"/);
  const getAccount = klaviyo.slice(
    klaviyo.indexOf("export async function getKlaviyoAccount"),
    klaviyo.indexOf("export async function isKlaviyoConnected"),
  );
  assert.doesNotMatch(getAccount, /api_key_ciphertext/);
  assert.doesNotMatch(getAccount, /access_token_ciphertext/);
  assert.doesNotMatch(getAccount, /refresh_token_ciphertext/);
});

test("integrations never echo an API key back to the browser", () => {
  assert.doesNotMatch(integrations, /actionData\?\.apiKey/);
  assert.doesNotMatch(integrations, /value=\{actionData\?\.apiKey/);
  assert.match(integrations, /Connect with Klaviyo/);
  assert.match(integrations, /Connect with API key/);
  assert.match(integrations, />Connected</);
  assert.match(integrations, /Disconnect/);
  assert.match(integrations, /intent" value="loadLists"/);
  assert.match(integrations, /ErrorBoundary/);
  assert.match(integrations, /Klaviyo could not connect/);
  assert.match(integrations, /klaviyoOauthReturnCopy/);
});

test("OAuth callback returns into Shopify admin and has a standalone fallback", () => {
  assert.match(callback, /completeKlaviyoOAuth/);
  assert.match(callback, /klaviyo_flush/);
  assert.match(callback, /klaviyoIntegrationsReturnUrl/);
  assert.match(callback, /klaviyoOauthFallbackHtml/);
  assert.doesNotMatch(callback, /authenticate\.admin/);
});
