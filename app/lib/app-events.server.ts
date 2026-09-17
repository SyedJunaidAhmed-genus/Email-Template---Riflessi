const TOKEN_URL = "https://api.shopify.com/auth/access_token";
const EVENTS_URL = "https://api.shopify.com/app/2026-10/events";
const TOKEN_REFRESH_SKEW_MS = 60_000;

type TokenCache = {
  token: string;
  expiresAt: number;
};

let tokenCache: TokenCache | null = null;

async function getAppEventsToken(): Promise<string | null> {
  const clientId = process.env.SHOPIFY_API_KEY;
  const clientSecret = process.env.SHOPIFY_API_SECRET;
  if (!clientId || !clientSecret) {
    console.error("App Events: SHOPIFY_API_KEY or SHOPIFY_API_SECRET is missing");
    return null;
  }

  if (tokenCache && tokenCache.expiresAt - TOKEN_REFRESH_SKEW_MS > Date.now()) {
    return tokenCache.token;
  }

  const response = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      client_id: clientId,
      client_secret: clientSecret,
      grant_type: "client_credentials",
    }),
  });

  if (!response.ok) {
    const body = await response.text().catch(() => "");
    console.error("App Events token failed", response.status, body);
    tokenCache = null;
    return null;
  }

  const data = (await response.json()) as {
    access_token?: string;
    expires_in?: number;
  };
  if (!data.access_token) {
    console.error("App Events token response missing access_token");
    return null;
  }

  const expiresInMs = Math.max(30, Number(data.expires_in) || 3599) * 1000;
  tokenCache = {
    token: data.access_token,
    expiresAt: Date.now() + expiresInMs,
  };
  return tokenCache.token;
}

export type AppEventInput = {
  shopId: string;
  eventHandle: string;
  value: number;
  idempotencyKey: string;
  timestamp?: Date;
};

/** Sends one App Events billing event. Returns true when Shopify accepted it (202). */
export async function sendAppEvent(input: AppEventInput): Promise<boolean> {
  if (input.value === 0) return true;

  const token = await getAppEventsToken();
  if (!token) return false;

  const key = input.idempotencyKey.slice(0, 64);
  const response = await fetch(EVENTS_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      shop_id: input.shopId,
      event_handle: input.eventHandle,
      timestamp: (input.timestamp ?? new Date()).toISOString(),
      idempotency_key: key,
      attributes: { value: Number.isInteger(input.value) ? input.value : String(input.value) },
    }),
  });

  if (response.status === 202) return true;

  const body = await response.text().catch(() => "");
  console.error("App Events send failed", input.eventHandle, response.status, body);
  return false;
}
