import supabase from "../db.server";
import { decryptSecret, encryptSecret, isEncryptedSecret } from "./crypto.server";
import { firstVariantForCampaign, getVariant } from "./variants.server";
import {
  KLAVIYO_SIGNUP_EVENT,
  klaviyoProfileProperties,
  resolveKlaviyoLists,
  shouldSubscribeEmail,
  shouldSubscribeSms,
  signupEventProperties,
} from "./klaviyo-sync";

const KLAVIYO_REVISION = "2025-04-15";
const KLAVIYO_BASE = "https://a.klaviyo.com/api";

type KlaviyoAccount = {
  shop_id: string;
  api_key_ciphertext: string;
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
  emailListId: string | null;
  emailListName: string | null;
  smsListId: string | null;
  smsListName: string | null;
  accountName: string | null;
  lastError: string | null;
} | null> {
  const { data } = await supabase
    .from("klaviyo_accounts")
    .select(
      "list_id, list_name, email_list_id, email_list_name, sms_list_id, sms_list_name, account_name, is_active, last_error",
    )
    .eq("shop_id", shopId)
    .maybeSingle();
  if (!data || !data.is_active) return null;
  const emailListId = (data.email_list_id as string) || (data.list_id as string) || null;
  const smsListId = (data.sms_list_id as string) || null;
  return {
    connected: true,
    listId: emailListId,
    listName: (data.email_list_name as string) || (data.list_name as string) || null,
    emailListId,
    emailListName: (data.email_list_name as string) || (data.list_name as string) || null,
    smsListId,
    smsListName: (data.sms_list_name as string) || null,
    accountName: data.account_name,
    lastError: data.last_error,
  };
}

export async function isKlaviyoConnected(shopId: string): Promise<boolean> {
  const account = await getKlaviyoAccount(shopId);
  return Boolean(account?.connected);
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
  emailListId: string;
  emailListName?: string;
  smsListId: string;
  smsListName?: string;
}) {
  const lists = await listKlaviyoLists(input.apiKey);
  const emailList = lists.find((item) => item.id === input.emailListId);
  const smsList = lists.find((item) => item.id === input.smsListId);
  const emailListId = input.emailListId || null;
  const smsListId = input.smsListId || null;

  const { error } = await supabase.from("klaviyo_accounts").upsert(
    {
      shop_id: input.shopId,
      api_key_ciphertext: encryptSecret(input.apiKey.trim()),
      list_id: emailListId,
      list_name: input.emailListName || emailList?.name || null,
      email_list_id: emailListId,
      email_list_name: input.emailListName || emailList?.name || null,
      sms_list_id: smsListId,
      sms_list_name: input.smsListName || smsList?.name || null,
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

export async function requestKlaviyoProfileDeletion(
  shopId: string,
  input: { email?: string | null; phone?: string | null; profileId?: string | null },
): Promise<{ skipped: boolean }> {
  const account = await loadAccount(shopId);
  if (!account?.is_active || !account.api_key_ciphertext) return { skipped: true };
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

  const apiKey = plaintextApiKey(account.api_key_ciphertext);
  const response = await klaviyoFetch(apiKey, "/data-privacy-deletion-jobs/", {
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
    .select(
      "shop_id, api_key_ciphertext, list_id, list_name, email_list_id, email_list_name, sms_list_id, sms_list_name, account_name, is_active, last_error",
    )
    .eq("shop_id", shopId)
    .maybeSingle();
  return (data as KlaviyoAccount | null) ?? null;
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

async function postBulkToList(
  apiKey: string,
  listId: string,
  profiles: Array<{ type: "profile"; attributes: Record<string, unknown> }>,
): Promise<Response> {
  return klaviyoFetch(apiKey, "/profile-subscription-bulk-create-jobs/", {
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

async function postSignupEvent(
  apiKey: string,
  row: ClaimedSubscriber,
  properties: Record<string, string | null>,
): Promise<void> {
  if (!row.email && !row.phone) return;
  await klaviyoFetch(apiKey, "/events/", {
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

export async function flushKlaviyoForShop(shopId: string) {
  const account = await loadAccount(shopId);
  if (!account?.is_active || !account.api_key_ciphertext) return;
  const apiKey = plaintextApiKey(account.api_key_ciphertext);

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
  const subscribers = (data ?? []) as ClaimedSubscriber[];
  if (subscribers.length === 0) return;

  const ids = subscribers.map((row) => row.id);
  const emailJobs = new Map<string, Array<{ type: "profile"; attributes: Record<string, unknown> }>>();
  const smsJobs = new Map<string, Array<{ type: "profile"; attributes: Record<string, unknown> }>>();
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
      const base = {
        type: "profile" as const,
        attributes: {
          ...(row.email ? { email: row.email } : {}),
          ...(row.phone ? { phone_number: row.phone } : {}),
          ...(row.first_name ? { first_name: row.first_name } : {}),
          ...(row.last_name ? { last_name: row.last_name } : {}),
          properties,
        },
      };
      if (
        shouldSubscribeEmail({
          email: row.email,
          emailConsent: row.email_consent,
          emailListId: lists.emailListId,
        }) &&
        lists.emailListId
      ) {
        const bucket = emailJobs.get(lists.emailListId) || [];
        bucket.push({
          ...base,
          attributes: {
            ...base.attributes,
            subscriptions: { email: { marketing: { consent: "SUBSCRIBED" } } },
          },
        });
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
        bucket.push({
          ...base,
          attributes: {
            ...base.attributes,
            subscriptions: { sms: { marketing: { consent: "SUBSCRIBED" } } },
          },
        });
        smsJobs.set(lists.smsListId, bucket);
      }
    }

    for (const [listId, profiles] of emailJobs) {
      const response = await postBulkToList(apiKey, listId, profiles);
      if (!response.ok) {
        const body = await response.text();
        throw new Error(`Klaviyo email sync failed (${response.status}): ${body.slice(0, 400)}`);
      }
    }
    for (const [listId, profiles] of smsJobs) {
      const response = await postBulkToList(apiKey, listId, profiles);
      if (!response.ok) {
        const body = await response.text();
        throw new Error(`Klaviyo SMS sync failed (${response.status}): ${body.slice(0, 400)}`);
      }
    }

    for (const row of subscribers) {
      const extra = extraOf(row);
      await postSignupEvent(
        apiKey,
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
    await supabase.from("klaviyo_accounts").update({ last_error: message }).eq("shop_id", shopId);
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
