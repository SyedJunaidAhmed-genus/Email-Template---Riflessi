import { createHash, randomBytes } from "node:crypto";

export const KLAVIYO_AUTHORIZE_URL = "https://www.klaviyo.com/oauth/authorize";
export const KLAVIYO_TOKEN_URL = "https://a.klaviyo.com/oauth/token";
export const KLAVIYO_REVOKE_URL = "https://a.klaviyo.com/oauth/revoke";
export const KLAVIYO_API_HOST = "a.klaviyo.com";

/** Least-privilege scopes for list sync, signup events, and GDPR deletion. */
export const KLAVIYO_OAUTH_SCOPES = [
  "accounts:read",
  "lists:read",
  "lists:write",
  "profiles:write",
  "subscriptions:write",
  "events:write",
  "data-privacy:write",
].join(" ");

export type KlaviyoTokenSet = {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  scope: string;
};

function base64Url(buffer: Buffer): string {
  return buffer.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=/g, "");
}

export function generateKlaviyoPkce(): { verifier: string; challenge: string } {
  const verifier = base64Url(randomBytes(32));
  const challenge = base64Url(createHash("sha256").update(verifier).digest());
  return { verifier, challenge };
}

export function klaviyoOAuthRedirectUri(): string {
  const explicit = process.env.KLAVIYO_REDIRECT_URI?.trim();
  if (explicit) return explicit.replace(/\/$/, "");
  const appUrl = (process.env.SHOPIFY_APP_URL || "").trim().replace(/\/$/, "");
  if (!appUrl) {
    throw new Error("Missing KLAVIYO_REDIRECT_URI or SHOPIFY_APP_URL.");
  }
  return `${appUrl}/integrations/klaviyo/callback`;
}

export function buildKlaviyoAuthorizeUrl(input: {
  clientId: string;
  redirectUri: string;
  scopes: string;
  state: string;
  codeChallenge: string;
}): string {
  const url = new URL(KLAVIYO_AUTHORIZE_URL);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("client_id", input.clientId);
  url.searchParams.set("redirect_uri", input.redirectUri);
  url.searchParams.set("scope", input.scopes);
  url.searchParams.set("state", input.state);
  url.searchParams.set("code_challenge_method", "S256");
  url.searchParams.set("code_challenge", input.codeChallenge);
  return url.toString();
}

export function isKlaviyoAccessTokenFresh(
  expiresAt: string | null | undefined,
  now = Date.now(),
): boolean {
  if (!expiresAt) return false;
  const expires = Date.parse(expiresAt);
  if (Number.isNaN(expires)) return false;
  return expires - 60_000 > now;
}

export function tokenExpiryIso(expiresInSeconds: number, now = Date.now()): string {
  return new Date(now + expiresInSeconds * 1000).toISOString();
}

export function parseKlaviyoTokenResponse(json: unknown): KlaviyoTokenSet {
  if (!json || typeof json !== "object") {
    throw new Error("Klaviyo token response was empty.");
  }
  const row = json as Record<string, unknown>;
  const accessToken = String(row.access_token || "");
  const refreshToken = String(row.refresh_token || "");
  const expiresIn = Number(row.expires_in);
  if (!accessToken || !refreshToken || !Number.isFinite(expiresIn) || expiresIn <= 0) {
    throw new Error("Klaviyo token response was invalid.");
  }
  return {
    accessToken,
    refreshToken,
    expiresIn,
    scope: String(row.scope || ""),
  };
}

export function nextKlaviyoApiUrl(next: string | null | undefined): string | null {
  if (!next) return null;
  try {
    const url = new URL(next);
    if (url.protocol !== "https:" || url.hostname !== KLAVIYO_API_HOST) return null;
    return url.toString();
  } catch {
    return null;
  }
}
