import { randomUUID } from "node:crypto";
import supabase from "../db.server";
import { decryptSecret, encryptSecret, isEncryptedSecret } from "./crypto.server";
import {
  EMBED_SEARCH_PARAMS,
} from "./embedded-app.shared";
import {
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
  type KlaviyoTokenSet,
} from "./klaviyo-oauth";
import {
  KLAVIYO_RECONNECT_ERROR,
  KLAVIYO_SIGNUP_EVENT,
  klaviyoMerchantSyncError,
  klaviyoProfileImportAttributes,
  klaviyoProfileProperties,
  klaviyoSubscribeProfile,
  resolveKlaviyoLists,
  shouldQueueKlaviyoRetry,
  shouldSubscribeEmail,
  shouldSubscribeSms,
  signupEventProperties,
} from "./klaviyo-sync";
import { firstVariantForCampaign, getVariant } from "./variants.server";

const KLAVIYO_REVISION = "2025-04-15";
const KLAVIYO_BASE = "https://a.klaviyo.com/api";
const OAUTH_STATE_TTL_MS = 10 * 60 * 1000;
const LIST_PAGE_LIMIT = 50;

export type KlaviyoAuthType = "api_key" | "oauth";

type KlaviyoAccount = {
  shop_id: string;
  auth_type: KlaviyoAuthType;
  api_key_ciphertext: string | null;
  access_token_ciphertext: string | null;
  refresh_token_ciphertext: string | null;
  token_expires_at: string | null;
  list_id: string | null;
  list_name: string | null;
  email_list_id: string | null;
  email_list_name: string | null;
  sms_list_id: string | null;
  sms_list_name: string | null;
  account_name: string | null;
  is_active: boolean;
  last_error: string | null;
};

type KlaviyoRequestAuth = {
  kind: KlaviyoAuthType;
  token: string;
};

type ClaimedSubscriber = {
  id: string;
  email: string | null;
  phone: string | null;
  email_consent: boolean;
  sms_consent: boolean;
  first_name: string | null;
  last_name: string | null;
  campaign_id: string | null;
  variant_id?: string | null;
  answers?: Record<string, unknown> | null;
  extra: Record<string, unknown>;
};

export type KlaviyoList = { id: string; name: string };

export type KlaviyoAccountView = {
  connected: boolean;
  authType: KlaviyoAuthType;
  listId: string | null;
  listName: string | null;
  emailListId: string | null;
  emailListName: string | null;
  smsListId: string | null;
  smsListName: string | null;
  accountName: string | null;
  lastError: string | null;
};

const ACCOUNT_SELECT =
  "shop_id, auth_type, api_key_ciphertext, access_token_ciphertext, refresh_token_ciphertext, token_expires_at, list_id, list_name, email_list_id, email_list_name, sms_list_id, sms_list_name, account_name, is_active, last_error";

function storeSecret(plaintext: string): string {
  return encryptSecret(plaintext);
}

function revealSecret(stored: string): string {
  return isEncryptedSecret(stored) ? decryptSecret(stored) : stored;
}

function asAuthType(value: unknown): KlaviyoAuthType {
  return value === "oauth" ? "oauth" : "api_key";
}

export function isKlaviyoOAuthConfigured(): boolean {
  return Boolean(
    process.env.KLAVIYO_CLIENT_ID?.trim() &&
      process.env.KLAVIYO_CLIENT_SECRET?.trim() &&
      (process.env.KLAVIYO_REDIRECT_URI?.trim() || process.env.SHOPIFY_APP_URL?.trim()),
  );
}

function oauthClientAuthHeader(): string {
  const id = process.env.KLAVIYO_CLIENT_ID?.trim() || "";
  const secret = process.env.KLAVIYO_CLIENT_SECRET?.trim() || "";
  return `Basic ${Buffer.from(`${id}:${secret}`).toString("base64")}`;
}

async function postOAuthForm(url: string, body: URLSearchParams): Promise<Response> {
  return fetch(url, {
    method: "POST",
    headers: {
      Authorization: oauthClientAuthHeader(),
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body,
  });
}

function klaviyoUrl(pathOrUrl: string): string {
  if (pathOrUrl.startsWith("https://")) {
    const allowed = nextKlaviyoApiUrl(pathOrUrl);
    if (!allowed) throw new Error("Unexpected Klaviyo URL.");
    return allowed;
  }
  return `${KLAVIYO_BASE}${pathOrUrl}`;
}

async function klaviyoFetch(
  auth: KlaviyoRequestAuth,
  pathOrUrl: string,
  init: RequestInit = {},
): Promise<Response> {
  return fetch(klaviyoUrl(pathOrUrl), {
    ...init,
    headers: {
      Authorization:
        auth.kind === "oauth" ? `Bearer ${auth.token}` : `Klaviyo-API-Key ${auth.token}`,
      revision: KLAVIYO_REVISION,
      accept: "application/vnd.api+json",
      "content-type": "application/vnd.api+json",
      ...(init.headers || {}),
    },
  });
}

async function persistPlaintextApiKey(account: KlaviyoAccount): Promise<void> {
  if (!account.api_key_ciphertext || isEncryptedSecret(account.api_key_ciphertext)) return;
  const encrypted = storeSecret(account.api_key_ciphertext);
  const { error } = await supabase
    .from("klaviyo_accounts")
    .update({ api_key_ciphertext: encrypted })
    .eq("shop_id", account.shop_id);
  if (error) throw new Error(error.message);
  account.api_key_ciphertext = encrypted;
}

async function persistOAuthTokens(
  shopId: string,
  tokens: KlaviyoTokenSet,
  extras: { accountName?: string | null } = {},
) {
  const payload = {
    auth_type: "oauth" as const,
    api_key_ciphertext: null,
    access_token_ciphertext: storeSecret(tokens.accessToken),
    refresh_token_ciphertext: storeSecret(tokens.refreshToken),
    token_expires_at: tokenExpiryIso(tokens.expiresIn),
    is_active: true,
    last_error: null,
    ...(extras.accountName !== undefined ? { account_name: extras.accountName } : {}),
  };
  const { data: existing, error: lookupError } = await supabase
    .from("klaviyo_accounts")
    .select("shop_id")
    .eq("shop_id", shopId)
    .maybeSingle();
  if (lookupError) throw new Error(lookupError.message);
  if (existing) {
    const { error } = await supabase.from("klaviyo_accounts").update(payload).eq("shop_id", shopId);
    if (error) throw new Error(error.message);
    return;
  }
  const { error } = await supabase.from("klaviyo_accounts").insert({ shop_id: shopId, ...payload });
  if (error) throw new Error(error.message);
}

async function markKlaviyoUnauthorized(shopId: string, message: string) {
  await supabase
    .from("klaviyo_accounts")
    .update({ is_active: false, last_error: message })
    .eq("shop_id", shopId);
}

async function refreshOAuthAccount(account: KlaviyoAccount): Promise<KlaviyoRequestAuth | null> {
  if (!account.refresh_token_ciphertext) return null;
  const refreshToken = revealSecret(account.refresh_token_ciphertext);
  const response = await postOAuthForm(
    KLAVIYO_TOKEN_URL,
    new URLSearchParams({
      grant_type: "refresh_token",
      refresh_token: refreshToken,
    }),
  );
  if (response.status === 400) {
    const body = (await response.json().catch(() => null)) as { error?: string } | null;
    if (body?.error === "invalid_grant") {
      await markKlaviyoUnauthorized(account.shop_id, KLAVIYO_RECONNECT_ERROR);
      account.is_active = false;
      return null;
    }
  }
  if (!response.ok) {
    const body = await response.text();
    throw new Error(`Klaviyo token refresh failed (${response.status}): ${body.slice(0, 300)}`);
  }
  const tokens = parseKlaviyoTokenResponse(await response.json());
  await persistOAuthTokens(account.shop_id, tokens);
  account.auth_type = "oauth";
  account.access_token_ciphertext = storeSecret(tokens.accessToken);
  account.refresh_token_ciphertext = storeSecret(tokens.refreshToken);
  account.token_expires_at = tokenExpiryIso(tokens.expiresIn);
  account.is_active = true;
  return { kind: "oauth", token: tokens.accessToken };
}

async function resolveLiveAuth(account: KlaviyoAccount): Promise<KlaviyoRequestAuth | null> {
  if (!account.is_active) return null;
  if (account.auth_type === "oauth" || account.refresh_token_ciphertext) {
    if (
      account.access_token_ciphertext &&
      isKlaviyoAccessTokenFresh(account.token_expires_at)
    ) {
      return { kind: "oauth", token: revealSecret(account.access_token_ciphertext) };
    }
    return refreshOAuthAccount(account);
  }
  if (!account.api_key_ciphertext) return null;
  await persistPlaintextApiKey(account);
  return { kind: "api_key", token: revealSecret(account.api_key_ciphertext) };
}

async function klaviyoAccountFetch(
  account: KlaviyoAccount,
  pathOrUrl: string,
  init: RequestInit = {},
): Promise<Response> {
  let auth = await resolveLiveAuth(account);
  if (!auth) throw new Error("Klaviyo is not connected.");
  let response = await klaviyoFetch(auth, pathOrUrl, init);
  if (response.status === 401 && auth.kind === "oauth") {
    auth = await refreshOAuthAccount(account);
    if (!auth) throw new Error("Klaviyo authorization expired. Reconnect Klaviyo.");
    response = await klaviyoFetch(auth, pathOrUrl, init);
  }
  return response;
}

async function getKlaviyoOrganizationName(auth: KlaviyoRequestAuth): Promise<string | null> {
  const response = await klaviyoFetch(
    auth,
    "/accounts/?fields[account]=contact_information.organization_name",
  );
  if (!response.ok) return null;
  const json = (await response.json()) as {
    data?: Array<{ attributes?: { contact_information?: { organization_name?: string } } }>;
  };
  return json.data?.[0]?.attributes?.contact_information?.organization_name || null;
}

async function listKlaviyoLists(auth: KlaviyoRequestAuth): Promise<KlaviyoList[]> {
  const lists: KlaviyoList[] = [];
  let next: string | null = `${KLAVIYO_BASE}/lists/?fields[list]=name&page[size]=10`;
  for (let page = 0; page < LIST_PAGE_LIMIT && next; page += 1) {
    const response = await klaviyoFetch(auth, next);
    if (!response.ok) {
      const body = await response.text();
      throw new Error(`Klaviyo lists failed (${response.status}): ${body.slice(0, 300)}`);
    }
    const json = (await response.json()) as {
      data?: Array<{ id: string; attributes?: { name?: string } }>;
      links?: { next?: string | null };
    };
    for (const item of json.data ?? []) {
      lists.push({ id: item.id, name: item.attributes?.name || item.id });
    }
    next = nextKlaviyoApiUrl(json.links?.next);
  }
  return lists;
}

function viewFromRow(data: {
  auth_type?: string | null;
  list_id: string | null;
  list_name: string | null;
  email_list_id: string | null;
  email_list_name: string | null;
  sms_list_id: string | null;
  sms_list_name: string | null;
  account_name: string | null;
  is_active: boolean;
  last_error: string | null;
}): KlaviyoAccountView {
  const emailListId = data.email_list_id || data.list_id || null;
  return {
    connected: Boolean(data.is_active),
    authType: asAuthType(data.auth_type),
    listId: emailListId,
    listName: data.email_list_name || data.list_name || null,
    emailListId,
    emailListName: data.email_list_name || data.list_name || null,
    smsListId: data.sms_list_id || null,
    smsListName: data.sms_list_name || null,
    accountName: data.account_name,
    lastError: data.last_error ? klaviyoMerchantSyncError(data.last_error) : null,
  };
}

export async function getKlaviyoAccount(shopId: string): Promise<KlaviyoAccountView | null> {
  const { data } = await supabase
    .from("klaviyo_accounts")
    .select(
      "auth_type, list_id, list_name, email_list_id, email_list_name, sms_list_id, sms_list_name, account_name, is_active, last_error",
    )
    .eq("shop_id", shopId)
    .maybeSingle();
  if (!data) return null;
  return viewFromRow(data as Parameters<typeof viewFromRow>[0]);
}

export async function isKlaviyoConnected(shopId: string): Promise<boolean> {
  const account = await getKlaviyoAccount(shopId);
  return Boolean(account?.connected);
}

export async function listConnectedKlaviyoLists(shopId: string): Promise<KlaviyoList[]> {
  const account = await loadAccount(shopId);
  if (!account) throw new Error("Connect Klaviyo first.");
  const auth = await resolveLiveAuth(account);
  if (!auth) throw new Error("Connect Klaviyo first.");
  return listKlaviyoLists(auth);
}

export function embedQueryFromRequest(request: Request): string {
  const url = new URL(request.url);
  const params = new URLSearchParams();
  for (const key of EMBED_SEARCH_PARAMS) {
    const value = url.searchParams.get(key);
    if (value) params.set(key, value);
  }
  return params.toString();
}

export async function beginKlaviyoOAuth(input: {
  shopId: string;
  shopDomain: string;
  embedQuery: string;
}): Promise<string> {
  if (!isKlaviyoOAuthConfigured()) {
    throw new Error("Klaviyo OAuth is not configured.");
  }
  await supabase.from("klaviyo_oauth_states").delete().lt("expires_at", new Date().toISOString());
  const { verifier, challenge } = generateKlaviyoPkce();
  const state = randomUUID();
  const { error } = await supabase.from("klaviyo_oauth_states").insert({
    shop_id: input.shopId,
    shop_domain: input.shopDomain,
    state,
    code_verifier_ciphertext: storeSecret(verifier),
    embed_query: input.embedQuery,
    expires_at: new Date(Date.now() + OAUTH_STATE_TTL_MS).toISOString(),
  });
  if (error) throw new Error(error.message);
  return buildKlaviyoAuthorizeUrl({
    clientId: process.env.KLAVIYO_CLIENT_ID!.trim(),
    redirectUri: klaviyoOAuthRedirectUri(),
    scopes: KLAVIYO_OAUTH_SCOPES,
    state,
    codeChallenge: challenge,
  });
}

async function revokeOAuthTokens(account: KlaviyoAccount): Promise<void> {
  if (!isKlaviyoOAuthConfigured()) return;
  const tokens = [account.refresh_token_ciphertext, account.access_token_ciphertext].filter(
    (value): value is string => Boolean(value),
  );
  for (const stored of tokens) {
    const token = revealSecret(stored);
    await postOAuthForm(
      KLAVIYO_REVOKE_URL,
      new URLSearchParams({
        token,
        token_type_hint: stored === account.refresh_token_ciphertext ? "refresh_token" : "access_token",
      }),
    ).catch(() => undefined);
  }
}

export class KlaviyoOAuthCallbackError extends Error {
  shopDomain: string;
  embedQuery: string;
  constructor(message: string, shopDomain = "", embedQuery = "") {
    super(message);
    this.shopDomain = shopDomain;
    this.embedQuery = embedQuery;
  }
}

export async function completeKlaviyoOAuth(input: {
  code: string | null;
  state: string | null;
  error: string | null;
}): Promise<{ shopId: string; shopDomain: string; embedQuery: string }> {
  let shopDomain = "";
  let embedQuery = "";
  if (input.state) {
    const { data } = await supabase
      .from("klaviyo_oauth_states")
      .select("shop_id, shop_domain, code_verifier_ciphertext, embed_query, expires_at")
      .eq("state", input.state)
      .maybeSingle();
    if (data) {
      shopDomain = String(data.shop_domain);
      embedQuery = String(data.embed_query || "");
    }
    if (input.error === "access_denied") {
      throw new KlaviyoOAuthCallbackError(
        "Klaviyo access was denied. You can connect again when you are ready.",
        shopDomain,
        embedQuery,
      );
    }
    if (input.error) {
      throw new KlaviyoOAuthCallbackError(
        "Klaviyo authorization failed. Try connecting again.",
        shopDomain,
        embedQuery,
      );
    }
    if (!input.code) {
      throw new KlaviyoOAuthCallbackError(
        "Klaviyo authorization was incomplete. Try connecting again.",
        shopDomain,
        embedQuery,
      );
    }
    if (!data) {
      throw new KlaviyoOAuthCallbackError(
        "Klaviyo authorization session was not found. Try connecting again.",
      );
    }
    if (Date.parse(String(data.expires_at)) <= Date.now()) {
      await supabase.from("klaviyo_oauth_states").delete().eq("state", input.state);
      throw new KlaviyoOAuthCallbackError(
        "Klaviyo authorization expired. Try connecting again.",
        shopDomain,
        embedQuery,
      );
    }

    const existing = await loadAccount(String(data.shop_id));
    const response = await postOAuthForm(
      KLAVIYO_TOKEN_URL,
      new URLSearchParams({
        grant_type: "authorization_code",
        code: input.code,
        code_verifier: revealSecret(String(data.code_verifier_ciphertext)),
        redirect_uri: klaviyoOAuthRedirectUri(),
      }),
    );
    if (!response.ok) {
      const body = await response.text();
      throw new KlaviyoOAuthCallbackError(
        `Klaviyo token exchange failed (${response.status}): ${body.slice(0, 300)}`,
        shopDomain,
        embedQuery,
      );
    }
    const tokens = parseKlaviyoTokenResponse(await response.json());
    if (existing?.refresh_token_ciphertext) {
      await revokeOAuthTokens(existing);
    }
    const accountName = await getKlaviyoOrganizationName({
      kind: "oauth",
      token: tokens.accessToken,
    });
    await persistOAuthTokens(String(data.shop_id), tokens, { accountName });
    await supabase.from("klaviyo_oauth_states").delete().eq("state", input.state);
    return { shopId: String(data.shop_id), shopDomain, embedQuery };
  }

  if (input.error === "access_denied") {
    throw new KlaviyoOAuthCallbackError(
      "Klaviyo access was denied. You can connect again when you are ready.",
    );
  }
  throw new KlaviyoOAuthCallbackError(
    "Klaviyo authorization was incomplete. Try connecting again.",
  );
}

export async function connectKlaviyoWithApiKey(input: {
  shopId: string;
  apiKey: string;
}): Promise<KlaviyoList[]> {
  const apiKey = input.apiKey.trim();
  if (!apiKey) throw new Error("Paste a Klaviyo private API key.");
  const auth: KlaviyoRequestAuth = { kind: "api_key", token: apiKey };
  const lists = await listKlaviyoLists(auth);
  const accountName = await getKlaviyoOrganizationName(auth);
  const existing = await loadAccount(input.shopId);
  if (existing?.refresh_token_ciphertext) {
    await revokeOAuthTokens(existing);
  }
  const payload = {
    auth_type: "api_key" as const,
    api_key_ciphertext: storeSecret(apiKey),
    access_token_ciphertext: null,
    refresh_token_ciphertext: null,
    token_expires_at: null,
    account_name: accountName,
    is_active: true,
    last_error: null,
  };
  if (existing) {
    const { error } = await supabase
      .from("klaviyo_accounts")
      .update(payload)
      .eq("shop_id", input.shopId);
    if (error) throw new Error(error.message);
    return lists;
  }
  const { error } = await supabase.from("klaviyo_accounts").insert({
    shop_id: input.shopId,
    ...payload,
  });
  if (error) throw new Error(error.message);
  return lists;
}

export async function saveKlaviyoListBindings(input: {
  shopId: string;
  emailListId: string;
  smsListId: string;
}): Promise<void> {
  const lists = await listConnectedKlaviyoLists(input.shopId);
  const emailListId = input.emailListId || null;
  const smsListId = input.smsListId || null;
  const { error } = await supabase
    .from("klaviyo_accounts")
    .update({
      list_id: emailListId,
      list_name: lists.find((item) => item.id === emailListId)?.name || null,
      email_list_id: emailListId,
      email_list_name: lists.find((item) => item.id === emailListId)?.name || null,
      sms_list_id: smsListId,
      sms_list_name: lists.find((item) => item.id === smsListId)?.name || null,
      last_error: null,
    })
    .eq("shop_id", input.shopId);
  if (error) throw new Error(error.message);
}

export async function disconnectKlaviyo(shopId: string) {
  const account = await loadAccount(shopId);
  if (account?.refresh_token_ciphertext || account?.access_token_ciphertext) {
    await revokeOAuthTokens(account);
  }
  await supabase.from("klaviyo_accounts").delete().eq("shop_id", shopId);
}

export async function requestKlaviyoProfileDeletion(
  shopId: string,
  input: { email?: string | null; phone?: string | null; profileId?: string | null },
): Promise<{ skipped: boolean }> {
  const account = await loadAccount(shopId);
  if (!account?.is_active) return { skipped: true };
  const profile: { type: "profile"; id?: string; attributes?: Record<string, string> } = {
    type: "profile",
  };
  if (input.profileId) {
    profile.id = input.profileId;
  } else if (input.email) {
    profile.attributes = { email: input.email };
  } else if (input.phone) {
    profile.attributes = { phone_number: input.phone };
  } else {
    return { skipped: true };
  }

  const response = await klaviyoAccountFetch(account, "/data-privacy-deletion-jobs/", {
    method: "POST",
    body: JSON.stringify({
      data: {
        type: "data-privacy-deletion-job",
        attributes: { profile: { data: profile } },
      },
    }),
  });
  if (response.ok || response.status === 404 || response.status === 409) {
    return { skipped: false };
  }
  const body = await response.text();
  throw new Error(`Klaviyo deletion failed (${response.status}): ${body.slice(0, 400)}`);
}

async function loadAccount(shopId: string): Promise<KlaviyoAccount | null> {
  const { data } = await supabase
    .from("klaviyo_accounts")
    .select(ACCOUNT_SELECT)
    .eq("shop_id", shopId)
    .maybeSingle();
  if (!data) return null;
  return {
    ...(data as Omit<KlaviyoAccount, "auth_type">),
    auth_type: asAuthType((data as { auth_type?: string }).auth_type),
  };
}

function extraOf(row: ClaimedSubscriber): Record<string, unknown> {
  return row.extra && typeof row.extra === "object" ? row.extra : {};
}

async function variantOverride(
  shopId: string,
  extra: Record<string, unknown>,
  campaignId: string | null,
): Promise<{ emailListId?: string; smsListId?: string } | null> {
  const extraVariantId = typeof extra.variantId === "string" ? extra.variantId : "";
  try {
    let variant = extraVariantId ? await getVariant(shopId, extraVariantId) : null;
    if (!variant && campaignId) {
      variant = await firstVariantForCampaign(shopId, campaignId);
    }
    const klaviyo = variant?.document.settings.klaviyo;
    if (!klaviyo) return null;
    return {
      ...(klaviyo.emailListId !== undefined ? { emailListId: klaviyo.emailListId } : {}),
      ...(klaviyo.smsListId !== undefined ? { smsListId: klaviyo.smsListId } : {}),
    };
  } catch {
    return null;
  }
}

function answersOf(row: ClaimedSubscriber): Record<string, unknown> {
  const extra = extraOf(row);
  const fromExtra =
    extra.answers && typeof extra.answers === "object" && !Array.isArray(extra.answers)
      ? (extra.answers as Record<string, unknown>)
      : {};
  const fromColumn =
    row.answers && typeof row.answers === "object" && !Array.isArray(row.answers) ? row.answers : {};
  return { ...fromColumn, ...fromExtra };
}

function klaviyoApiError(kind: string, status: number, body: string): Error {
  try {
    const json = JSON.parse(body) as { errors?: Array<{ detail?: string; title?: string }> };
    const detail = json.errors?.[0]?.detail || json.errors?.[0]?.title;
    if (detail) return new Error(`Klaviyo ${kind} failed (${status}): ${detail}`);
  } catch {
    /* ignore non-JSON bodies */
  }
  return new Error(`Klaviyo ${kind} failed (${status}): ${body.slice(0, 200)}`);
}

async function postBulkToList(
  account: KlaviyoAccount,
  listId: string,
  profiles: Array<{ type: "profile"; attributes: Record<string, unknown> }>,
): Promise<Response> {
  return klaviyoAccountFetch(account, "/profile-subscription-bulk-create-jobs/", {
    method: "POST",
    body: JSON.stringify({
      data: {
        type: "profile-subscription-bulk-create-job",
        attributes: { profiles: { data: profiles } },
        relationships: { list: { data: { type: "list", id: listId } } },
      },
    }),
  });
}

async function postProfileImport(
  account: KlaviyoAccount,
  attributes: Record<string, unknown>,
): Promise<Response> {
  return klaviyoAccountFetch(account, "/profile-import", {
    method: "POST",
    body: JSON.stringify({
      data: {
        type: "profile",
        attributes,
      },
    }),
  });
}

async function postSignupEvent(
  account: KlaviyoAccount,
  row: ClaimedSubscriber,
  properties: Record<string, string | null>,
): Promise<void> {
  if (!row.email && !row.phone) return;
  await klaviyoAccountFetch(account, "/events/", {
    method: "POST",
    body: JSON.stringify({
      data: {
        type: "event",
        attributes: {
          metric: { data: { type: "metric", attributes: { name: KLAVIYO_SIGNUP_EVENT } } },
          profile: {
            data: {
              type: "profile",
              attributes: {
                ...(row.email ? { email: row.email } : {}),
                ...(row.phone ? { phone_number: row.phone } : {}),
              },
            },
          },
          properties,
        },
      },
    }),
  });
}

export async function queueKlaviyoRetryIfNeeded(shop: { id: string; shopDomain: string }) {
  const account = await loadAccount(shop.id);
  if (!account?.is_active) return;

  const { count, error: countError } = await supabase
    .from("subscribers")
    .select("id", { count: "exact", head: true })
    .eq("shop_id", shop.id)
    .eq("klaviyo_status", "error");
  if (countError) return;

  const { data: jobs, error: jobError } = await supabase
    .from("sync_jobs")
    .select("status, finished_at")
    .eq("shop_id", shop.id)
    .eq("type", "klaviyo_flush")
    .order("created_at", { ascending: false })
    .limit(5);
  if (jobError) return;

  const flushQueued = (jobs ?? []).some(
    (job) => job.status === "queued" || job.status === "running",
  );
  const lastFlushFinishedAt =
    (jobs ?? []).find((job) => typeof job.finished_at === "string" && job.finished_at)?.finished_at ??
    null;
  if (
    !shouldQueueKlaviyoRetry({
      connected: true,
      lastError: account.last_error,
      errorSubscribers: count ?? 0,
      flushQueued,
      lastFlushFinishedAt,
    })
  ) {
    return;
  }

  const { enqueueJob } = await import("./jobs.server");
  await enqueueJob({
    shopId: shop.id,
    shopDomain: shop.shopDomain,
    type: "klaviyo_flush",
  });
}

export async function flushKlaviyoForShop(shopId: string) {
  const account = await loadAccount(shopId);
  if (!account) return;
  const auth = await resolveLiveAuth(account);
  if (!auth) return;

  await supabase
    .from("subscribers")
    .update({ klaviyo_status: "pending" })
    .eq("shop_id", shopId)
    .eq("klaviyo_status", "syncing")
    .lt("updated_at", new Date(Date.now() - 10 * 60 * 1000).toISOString());

  await supabase
    .from("subscribers")
    .update({ klaviyo_status: "pending", klaviyo_error: null })
    .eq("shop_id", shopId)
    .eq("klaviyo_status", "error");

  const { data, error } = await supabase.rpc("claim_klaviyo_subscribers", {
    p_shop_id: shopId,
    max_n: 100,
  });
  if (error) throw new Error(error.message);
  const subscribers = (data ?? []) as ClaimedSubscriber[];
  if (subscribers.length === 0) {
    if (account.last_error) {
      await supabase.from("klaviyo_accounts").update({ last_error: null }).eq("shop_id", shopId);
    }
    return;
  }

  const ids = subscribers.map((row) => row.id);
  const emailJobs = new Map<string, Array<{ type: "profile"; attributes: Record<string, unknown> }>>();
  const smsJobs = new Map<string, Array<{ type: "profile"; attributes: Record<string, unknown> }>>();
  const profileImports: Record<string, unknown>[] = [];
  const shopLists = {
    emailListId: account.email_list_id || account.list_id,
    smsListId: account.sms_list_id,
    listId: account.list_id,
  };

  try {
    for (const row of subscribers) {
      const extra = extraOf(row);
      const lists = resolveKlaviyoLists({
        variant: await variantOverride(shopId, extra, row.campaign_id),
        shop: shopLists,
      });
      const answers = answersOf(row);
      const properties = klaviyoProfileProperties({
        campaign: row.campaign_id,
        variant:
          typeof extra.variantId === "string"
            ? extra.variantId
            : typeof row.variant_id === "string"
              ? row.variant_id
              : null,
        game: typeof extra.game === "string" ? extra.game : null,
        rewardCode: typeof extra.rewardCode === "string" ? extra.rewardCode : null,
        answers,
      });
      const importAttributes = klaviyoProfileImportAttributes({
        email: row.email,
        phone: row.phone,
        firstName: row.first_name,
        lastName: row.last_name,
        properties,
      });
      if (importAttributes) profileImports.push(importAttributes);
      if (
        shouldSubscribeEmail({
          email: row.email,
          emailConsent: row.email_consent,
          emailListId: lists.emailListId,
        }) &&
        lists.emailListId
      ) {
        const bucket = emailJobs.get(lists.emailListId) || [];
        bucket.push(
          klaviyoSubscribeProfile({
            email: row.email,
            phone: row.phone,
            subscriptions: { email: { marketing: { consent: "SUBSCRIBED" } } },
          }),
        );
        emailJobs.set(lists.emailListId, bucket);
      }
      if (
        shouldSubscribeSms({
          phone: row.phone,
          smsConsent: row.sms_consent,
          smsListId: lists.smsListId,
        }) &&
        lists.smsListId
      ) {
        const bucket = smsJobs.get(lists.smsListId) || [];
        bucket.push(
          klaviyoSubscribeProfile({
            email: row.email,
            phone: row.phone,
            subscriptions: { sms: { marketing: { consent: "SUBSCRIBED" } } },
          }),
        );
        smsJobs.set(lists.smsListId, bucket);
      }
    }

    for (const attributes of profileImports) {
      const response = await postProfileImport(account, attributes);
      if (!response.ok) {
        const body = await response.text();
        throw klaviyoApiError("profile sync", response.status, body);
      }
    }

    for (const [listId, profiles] of emailJobs) {
      const response = await postBulkToList(account, listId, profiles);
      if (!response.ok) {
        const body = await response.text();
        throw klaviyoApiError("email sync", response.status, body);
      }
    }
    for (const [listId, profiles] of smsJobs) {
      const response = await postBulkToList(account, listId, profiles);
      if (!response.ok) {
        const body = await response.text();
        throw klaviyoApiError("SMS sync", response.status, body);
      }
    }

    for (const row of subscribers) {
      const extra = extraOf(row);
      await postSignupEvent(
        account,
        row,
        signupEventProperties({
          campaign: row.campaign_id,
          variant:
            typeof extra.variantId === "string"
              ? extra.variantId
              : typeof row.variant_id === "string"
                ? row.variant_id
                : null,
          game: typeof extra.game === "string" ? extra.game : null,
          reward: typeof extra.rewardCode === "string" ? extra.rewardCode : null,
        }),
      );
    }
  } catch (caught) {
    const message = caught instanceof Error ? caught.message : String(caught);
    await supabase
      .from("subscribers")
      .update({ klaviyo_status: "error", klaviyo_error: message })
      .in("id", ids);
    await supabase
      .from("klaviyo_accounts")
      .update({ last_error: klaviyoMerchantSyncError(message) })
      .eq("shop_id", shopId);
    throw caught instanceof Error ? caught : new Error(message);
  }

  await supabase
    .from("subscribers")
    .update({
      klaviyo_status: "synced",
      klaviyo_synced_at: new Date().toISOString(),
      klaviyo_error: null,
    })
    .in("id", ids);
  await supabase
    .from("klaviyo_accounts")
    .update({ last_sync_at: new Date().toISOString(), last_error: null })
    .eq("shop_id", shopId);
}
