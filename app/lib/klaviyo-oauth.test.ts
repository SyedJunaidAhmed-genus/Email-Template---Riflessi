/* eslint-env node */
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  KLAVIYO_AUTHORIZE_URL,
  KLAVIYO_OAUTH_SCOPES,
  KLAVIYO_REVOKE_URL,
  KLAVIYO_TOKEN_URL,
  buildKlaviyoAuthorizeUrl,
  generateKlaviyoPkce,
  isKlaviyoAccessTokenFresh,
  klaviyoOAuthRedirectUri,
  nextKlaviyoApiUrl,
  parseKlaviyoTokenResponse,
  tokenExpiryIso,
} from "./klaviyo-oauth.ts";

test("PKCE verifier and challenge are unique URL-safe strings", () => {
  const first = generateKlaviyoPkce();
  const second = generateKlaviyoPkce();
  assert.notEqual(first.verifier, second.verifier);
  assert.notEqual(first.challenge, second.challenge);
  assert.match(first.verifier, /^[A-Za-z0-9_-]+$/);
  assert.match(first.challenge, /^[A-Za-z0-9_-]+$/);
  assert.ok(first.verifier.length >= 43);
});

test("authorize URL uses authorization code + S256 PKCE", () => {
  const url = new URL(
    buildKlaviyoAuthorizeUrl({
      clientId: "client_123",
      redirectUri: "https://app.example/integrations/klaviyo/callback",
      scopes: KLAVIYO_OAUTH_SCOPES,
      state: "state-1",
      codeChallenge: "challenge-1",
    }),
  );
  assert.equal(url.origin + url.pathname, KLAVIYO_AUTHORIZE_URL);
  assert.equal(url.searchParams.get("response_type"), "code");
  assert.equal(url.searchParams.get("code_challenge_method"), "S256");
  assert.equal(url.searchParams.get("client_id"), "client_123");
  assert.equal(url.searchParams.get("state"), "state-1");
  assert.equal(url.searchParams.get("scope"), KLAVIYO_OAUTH_SCOPES);
  assert.match(KLAVIYO_OAUTH_SCOPES, /accounts:read/);
  assert.match(KLAVIYO_OAUTH_SCOPES, /lists:read/);
  assert.match(KLAVIYO_OAUTH_SCOPES, /subscriptions:write/);
  assert.match(KLAVIYO_OAUTH_SCOPES, /data-privacy:write/);
});

test("access tokens are treated as stale 60 seconds before expiry", () => {
  const now = Date.parse("2026-09-15T12:00:00.000Z");
  assert.equal(isKlaviyoAccessTokenFresh(new Date(now + 59_000).toISOString(), now), false);
  assert.equal(isKlaviyoAccessTokenFresh(new Date(now + 61_000).toISOString(), now), true);
  assert.equal(isKlaviyoAccessTokenFresh(null, now), false);
});

test("token expiry ISO uses expires_in seconds", () => {
  const now = Date.parse("2026-09-15T12:00:00.000Z");
  assert.equal(tokenExpiryIso(3600, now), "2026-09-15T13:00:00.000Z");
});

test("token response requires access, refresh, and expires_in", () => {
  const parsed = parseKlaviyoTokenResponse({
    access_token: "at",
    refresh_token: "rt",
    expires_in: 3600,
    scope: "lists:read",
    token_type: "bearer",
  });
  assert.deepEqual(parsed, {
    accessToken: "at",
    refreshToken: "rt",
    expiresIn: 3600,
    scope: "lists:read",
  });
  assert.throws(() => parseKlaviyoTokenResponse({ access_token: "at" }), /invalid/i);
});

test("pagination next URLs must stay on a.klaviyo.com", () => {
  assert.equal(
    nextKlaviyoApiUrl("https://a.klaviyo.com/api/lists/?page[cursor]=abc"),
    "https://a.klaviyo.com/api/lists/?page[cursor]=abc",
  );
  assert.equal(nextKlaviyoApiUrl("https://evil.example/api/lists"), null);
  assert.equal(nextKlaviyoApiUrl("http://a.klaviyo.com/api/lists"), null);
  assert.equal(nextKlaviyoApiUrl(null), null);
});

test("redirect URI comes from KLAVIYO_REDIRECT_URI or the app URL", () => {
  const previousRedirect = process.env.KLAVIYO_REDIRECT_URI;
  const previousApp = process.env.SHOPIFY_APP_URL;
  process.env.KLAVIYO_REDIRECT_URI = "https://app.example/integrations/klaviyo/callback/";
  assert.equal(klaviyoOAuthRedirectUri(), "https://app.example/integrations/klaviyo/callback");
  delete process.env.KLAVIYO_REDIRECT_URI;
  process.env.SHOPIFY_APP_URL = "https://app.example/";
  assert.equal(klaviyoOAuthRedirectUri(), "https://app.example/integrations/klaviyo/callback");
  if (previousRedirect === undefined) delete process.env.KLAVIYO_REDIRECT_URI;
  else process.env.KLAVIYO_REDIRECT_URI = previousRedirect;
  if (previousApp === undefined) delete process.env.SHOPIFY_APP_URL;
  else process.env.SHOPIFY_APP_URL = previousApp;
});

test("token and revoke endpoints are on a.klaviyo.com", () => {
  assert.equal(KLAVIYO_TOKEN_URL, "https://a.klaviyo.com/oauth/token");
  assert.equal(KLAVIYO_REVOKE_URL, "https://a.klaviyo.com/oauth/revoke");
});
