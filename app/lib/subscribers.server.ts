import supabase from "../db.server";
import { shopDate } from "./dates";
import { enqueueJob } from "./jobs.server";
import { bumpFacts } from "./analytics.server";
import { appendConsentSnapshot, repeatCapturePatch, type ConsentSnapshot } from "./compliance";
import type { SubscriberRecord } from "./types";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeEmail(email: string | null | undefined): string | null {
  if (!email) return null;
  const value = email.trim().toLowerCase();
  if (!EMAIL_RE.test(value) || value.length > 254) return null;
  return value;
}

export function normalizePhone(phone: string | null | undefined): string | null {
  if (!phone) return null;
  const digits = phone.replace(/[^\d+]/g, "");
  if (digits.replace(/\D/g, "").length < 8) return null;
  return digits;
}

function toSubscriber(row: Record<string, unknown>): SubscriberRecord {
  return {
    id: String(row.id),
    shop_id: String(row.shop_id),
    campaign_id: (row.campaign_id as string) ?? null,
    email: (row.email as string) ?? null,
    phone: (row.phone as string) ?? null,
    email_consent: Boolean(row.email_consent),
    sms_consent: Boolean(row.sms_consent),
    klaviyo_status: String(row.klaviyo_status || "pending"),
    consent_snapshot: row.consent_snapshot ?? { versions: [] },
    created_at: String(row.created_at),
  };
}

export async function captureSubscriber(input: {
  shopId: string;
  shopDomain: string;
  timezone: string;
  campaignId: string;
  email?: string | null;
  phone?: string | null;
  emailConsent?: boolean;
  smsConsent?: boolean;
  pageUrl?: string | null;
  referrer?: string | null;
  userAgent?: string | null;
  extra?: Record<string, unknown>;
  variantId?: string | null;
  answers?: Record<string, unknown>;
  shopifyTag?: boolean;
  consentEvent?: ConsentSnapshot;
  klaviyoConnected: boolean;
}): Promise<{ subscriber: SubscriberRecord; created: boolean }> {
  const emailNormalized = normalizeEmail(input.email);
  const phoneNormalized = normalizePhone(input.phone);
  if (!emailNormalized && !phoneNormalized) {
    throw new Error("Enter a valid email or phone number.");
  }

  const existing = await findExistingSubscriber(input.shopId, emailNormalized, phoneNormalized);
  if (existing) {
    const row = await persistConsentEvent(existing, input);
    return { subscriber: toSubscriber(row), created: false };
  }

  const { data, error } = await supabase
    .from("subscribers")
    .insert({
      shop_id: input.shopId,
      campaign_id: input.campaignId,
      email: input.email?.trim() || null,
      email_normalized: emailNormalized,
      phone: input.phone?.trim() || null,
      phone_normalized: phoneNormalized,
      source: "popup",
      page_url: input.pageUrl ?? null,
      referrer: input.referrer ?? null,
      user_agent: input.userAgent ?? null,
      extra: input.extra ?? {},
      ...(input.variantId ? { variant_id: input.variantId } : {}),
      answers: input.answers && typeof input.answers === "object" ? input.answers : {},
      shopify_tag_status: input.shopifyTag ? "pending" : "skipped",
      consent_snapshot: input.consentEvent
        ? appendConsentSnapshot({}, input.consentEvent)
        : { versions: [] },
      email_consent: Boolean(emailNormalized) && input.emailConsent !== false,
      sms_consent: Boolean(phoneNormalized) && Boolean(input.smsConsent),
      klaviyo_status: input.klaviyoConnected ? "pending" : "skipped",
    })
    .select("*")
    .single();

  if (error) {
    if (error.code === "23505") {
      const raced = await findExistingSubscriber(input.shopId, emailNormalized, phoneNormalized);
      if (raced) {
        const row = await persistConsentEvent(raced, input);
        return { subscriber: toSubscriber(row), created: false };
      }
    }
    throw new Error(error.message);
  }

  const reportDate = shopDate(new Date(), input.timezone) ?? new Date().toISOString().slice(0, 10);
  await bumpFacts({
    shopId: input.shopId,
    campaignId: input.campaignId,
    reportDate,
    submits: 1,
    emails: emailNormalized ? 1 : 0,
    sms: phoneNormalized ? 1 : 0,
  });

  if (input.klaviyoConnected) {
    await enqueueJob({
      shopId: input.shopId,
      shopDomain: input.shopDomain,
      type: "klaviyo_flush",
    }).catch((jobError) => console.error("enqueue klaviyo_flush", jobError));
  }

  return { subscriber: toSubscriber(data as Record<string, unknown>), created: true };
}

async function findExistingSubscriber(
  shopId: string,
  emailNormalized: string | null,
  phoneNormalized: string | null,
): Promise<Record<string, unknown> | null> {
  if (emailNormalized) {
    const { data } = await supabase
      .from("subscribers")
      .select("*")
      .eq("shop_id", shopId)
      .eq("email_normalized", emailNormalized)
      .maybeSingle();
    if (data) return data as Record<string, unknown>;
  }
  if (phoneNormalized) {
    const { data } = await supabase
      .from("subscribers")
      .select("*")
      .eq("shop_id", shopId)
      .eq("phone_normalized", phoneNormalized)
      .is("email_normalized", null)
      .maybeSingle();
    if (data) return data as Record<string, unknown>;
  }
  return null;
}

async function persistConsentEvent(
  existing: Record<string, unknown>,
  input: {
    email?: string | null;
    phone?: string | null;
    emailConsent?: boolean;
    smsConsent?: boolean;
    consentEvent?: ConsentSnapshot;
  },
): Promise<Record<string, unknown>> {
  const patch = repeatCapturePatch(existing, {
    emailNormalized: normalizeEmail(input.email),
    phoneNormalized: normalizePhone(input.phone),
    email: input.email,
    phone: input.phone,
    emailConsent: input.emailConsent,
    smsConsent: input.smsConsent,
    consentEvent: input.consentEvent,
  });
  if (Object.keys(patch).length === 0) return existing;
  const { error } = await supabase.from("subscribers").update(patch).eq("id", existing.id);
  if (error) throw new Error(error.message);
  return { ...existing, ...patch };
}

export async function mergeSubscriberExtra(
  subscriberId: string,
  patch: Record<string, unknown>,
): Promise<void> {
  const { data } = await supabase.from("subscribers").select("extra").eq("id", subscriberId).maybeSingle();
  const extra =
    data?.extra && typeof data.extra === "object" ? (data.extra as Record<string, unknown>) : {};
  await supabase.from("subscribers").update({ extra: { ...extra, ...patch } }).eq("id", subscriberId);
}

export async function listSubscribers(input: {
  shopId: string;
  campaignId?: string | null;
  query?: string | null;
  limit?: number;
  offset?: number;
}): Promise<{ rows: SubscriberRecord[]; total: number }> {
  const limit = Math.min(input.limit ?? 50, 100);
  const offset = input.offset ?? 0;

  let countQuery = supabase
    .from("subscribers")
    .select("id", { count: "exact", head: true })
    .eq("shop_id", input.shopId);
  let listQuery = supabase
    .from("subscribers")
    .select("id, shop_id, campaign_id, email, phone, email_consent, sms_consent, klaviyo_status, consent_snapshot, created_at")
    .eq("shop_id", input.shopId)
    .order("created_at", { ascending: false })
    .range(offset, offset + limit - 1);

  if (input.campaignId) {
    countQuery = countQuery.eq("campaign_id", input.campaignId);
    listQuery = listQuery.eq("campaign_id", input.campaignId);
  }
  if (input.query) {
    const q = `%${input.query.trim()}%`;
    countQuery = countQuery.or(`email.ilike.${q},phone.ilike.${q}`);
    listQuery = listQuery.or(`email.ilike.${q},phone.ilike.${q}`);
  }

  const [{ count, error: countError }, { data, error }] = await Promise.all([
    countQuery,
    listQuery,
  ]);
  if (countError) throw new Error(countError.message);
  if (error) throw new Error(error.message);

  return {
    rows: (data ?? []).map((row) => toSubscriber(row as Record<string, unknown>)),
    total: count ?? 0,
  };
}

export async function redactSubscriberByEmail(shopId: string, email: string) {
  const normalized = normalizeEmail(email);
  if (!normalized) return;
  await supabase
    .from("subscribers")
    .delete()
    .eq("shop_id", shopId)
    .eq("email_normalized", normalized);
}

export async function exportSubscriberByEmail(shopId: string, email: string) {
  const normalized = normalizeEmail(email);
  if (!normalized) return [];
  const { data } = await supabase
    .from("subscribers")
    .select("id, email, phone, created_at, source, campaign_id, klaviyo_status")
    .eq("shop_id", shopId)
    .eq("email_normalized", normalized);
  return data ?? [];
}
