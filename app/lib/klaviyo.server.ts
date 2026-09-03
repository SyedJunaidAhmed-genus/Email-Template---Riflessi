import supabase from "../db.server";
import { decryptSecret, encryptSecret, isEncryptedSecret } from "./crypto.server";

const KLAVIYO_REVISION = "2025-04-15";
const KLAVIYO_BASE = "https://a.klaviyo.com/api";

type KlaviyoAccount = {
  shop_id: string;
  api_key_ciphertext: string;
  list_id: string | null;
  list_name: string | null;
  account_name: string | null;
  is_active: boolean;
  last_error: string | null;
};

export type KlaviyoList = { id: string; name: string };

function plaintextApiKey(stored: string): string {
  return isEncryptedSecret(stored) ? decryptSecret(stored) : stored;
}

async function klaviyoFetch(
  apiKey: string,
  path: string,
  init: RequestInit = {},
): Promise<Response> {
  return fetch(`${KLAVIYO_BASE}${path}`, {
    ...init,
    headers: {
      Authorization: `Klaviyo-API-Key ${apiKey}`,
      revision: KLAVIYO_REVISION,
      accept: "application/vnd.api+json",
      "content-type": "application/vnd.api+json",
      ...(init.headers || {}),
    },
  });
}

export async function getKlaviyoAccount(shopId: string): Promise<{
  connected: boolean;
  listId: string | null;
  listName: string | null;
  accountName: string | null;
  lastError: string | null;
} | null> {
  const { data } = await supabase
    .from("klaviyo_accounts")
    .select("list_id, list_name, account_name, is_active, last_error")
    .eq("shop_id", shopId)
    .maybeSingle();
  if (!data || !data.is_active) return null;
  return {
    connected: true,
    listId: data.list_id,
    listName: data.list_name,
    accountName: data.account_name,
    lastError: data.last_error,
  };
}

export async function isKlaviyoConnected(shopId: string): Promise<boolean> {
  const account = await getKlaviyoAccount(shopId);
  return Boolean(account?.connected && account.listId);
}

export async function listKlaviyoLists(apiKey: string): Promise<KlaviyoList[]> {
  const response = await klaviyoFetch(apiKey, "/lists/?fields[list]=name");
  if (!response.ok) {
    const body = await response.text();
    throw new Error(`Klaviyo lists failed (${response.status}): ${body.slice(0, 300)}`);
  }
  const json = (await response.json()) as {
    data?: Array<{ id: string; attributes?: { name?: string } }>;
  };
  return (json.data ?? []).map((item) => ({
    id: item.id,
    name: item.attributes?.name || item.id,
  }));
}

export async function saveKlaviyoAccount(input: {
  shopId: string;
  apiKey: string;
  listId: string;
  listName?: string;
}) {
  const lists = await listKlaviyoLists(input.apiKey);
  const list = lists.find((item) => item.id === input.listId);
  if (!list && lists.length > 0 && !input.listId) {
    throw new Error("Select a Klaviyo list.");
  }

  const { error } = await supabase.from("klaviyo_accounts").upsert(
    {
      shop_id: input.shopId,
      api_key_ciphertext: encryptSecret(input.apiKey.trim()),
      list_id: input.listId,
      list_name: input.listName || list?.name || null,
      is_active: true,
      last_error: null,
    },
    { onConflict: "shop_id" },
  );
  if (error) throw new Error(error.message);
}

export async function disconnectKlaviyo(shopId: string) {
  await supabase.from("klaviyo_accounts").delete().eq("shop_id", shopId);
}

async function loadAccount(shopId: string): Promise<KlaviyoAccount | null> {
  const { data } = await supabase
    .from("klaviyo_accounts")
    .select("shop_id, api_key_ciphertext, list_id, list_name, account_name, is_active, last_error")
    .eq("shop_id", shopId)
    .maybeSingle();
  return (data as KlaviyoAccount | null) ?? null;
}

export async function flushKlaviyoForShop(shopId: string) {
  const account = await loadAccount(shopId);
  if (!account?.is_active || !account.list_id || !account.api_key_ciphertext) return;

  await supabase
    .from("subscribers")
    .update({ klaviyo_status: "pending" })
    .eq("shop_id", shopId)
    .eq("klaviyo_status", "syncing")
    .lt("updated_at", new Date(Date.now() - 10 * 60 * 1000).toISOString());

  const { data, error } = await supabase.rpc("claim_klaviyo_subscribers", {
    p_shop_id: shopId,
    max_n: 100,
  });
  if (error) throw new Error(error.message);
  const subscribers = (data ?? []) as Array<{
    id: string;
    email: string | null;
    phone: string | null;
    email_consent: boolean;
    sms_consent: boolean;
    first_name: string | null;
    last_name: string | null;
  }>;
  if (subscribers.length === 0) return;

  const profiles = subscribers
    .filter((row) => row.email || row.phone)
    .map((row) => {
      const subscriptions: Record<string, unknown> = {};
      if (row.email && row.email_consent) {
        subscriptions.email = { marketing: { consent: "SUBSCRIBED" } };
      }
      if (row.phone && row.sms_consent) {
        subscriptions.sms = { marketing: { consent: "SUBSCRIBED" } };
      }
      return {
        type: "profile",
        attributes: {
          ...(row.email ? { email: row.email } : {}),
          ...(row.phone ? { phone_number: row.phone } : {}),
          ...(row.first_name ? { first_name: row.first_name } : {}),
          ...(row.last_name ? { last_name: row.last_name } : {}),
          subscriptions,
        },
      };
    });

  if (profiles.length === 0) {
    await supabase
      .from("subscribers")
      .update({ klaviyo_status: "skipped" })
      .in(
        "id",
        subscribers.map((row) => row.id),
      );
    return;
  }

  const response = await klaviyoFetch(
    plaintextApiKey(account.api_key_ciphertext),
    "/profile-subscription-bulk-create-jobs/",
    {
      method: "POST",
      body: JSON.stringify({
        data: {
          type: "profile-subscription-bulk-create-job",
          attributes: {
            profiles: { data: profiles },
          },
          relationships: {
            list: { data: { type: "list", id: account.list_id } },
          },
        },
      }),
    },
  );

  const ids = subscribers.map((row) => row.id);
  if (!response.ok) {
    const body = await response.text();
    const message = `Klaviyo sync failed (${response.status}): ${body.slice(0, 400)}`;
    await supabase
      .from("subscribers")
      .update({ klaviyo_status: "error", klaviyo_error: message })
      .in("id", ids);
    await supabase
      .from("klaviyo_accounts")
      .update({ last_error: message })
      .eq("shop_id", shopId);
    throw new Error(message);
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
