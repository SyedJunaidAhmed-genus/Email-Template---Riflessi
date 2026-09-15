import supabase from "../db.server";
import { answersFromSubscribers, emptyGdprPackage, parseGdprCustomer, type GdprCustomerPackage } from "./gdpr";
import { requestKlaviyoProfileDeletion } from "./klaviyo.server";
import { normalizeEmail, normalizePhone } from "./subscribers.server";

export async function assembleCustomerData(
  shopId: string,
  payload: Record<string, unknown>,
): Promise<GdprCustomerPackage> {
  const ids = parseGdprCustomer(payload);
  const pkg = emptyGdprPackage(ids);
  const emailNormalized = normalizeEmail(ids.email);
  const phoneNormalized = normalizePhone(ids.phone);

  let subscriberQuery = supabase.from("subscribers").select("*").eq("shop_id", shopId);
  if (emailNormalized) {
    subscriberQuery = subscriberQuery.eq("email_normalized", emailNormalized);
  } else if (phoneNormalized) {
    subscriberQuery = subscriberQuery.eq("phone_normalized", phoneNormalized);
  } else {
    return pkg;
  }

  const { data: subscribers, error: subscriberError } = await subscriberQuery;
  if (subscriberError) throw new Error(subscriberError.message);
  const subscriberRows = (subscribers ?? []) as Record<string, unknown>[];
  pkg.subscribers = subscriberRows;
  pkg.answers = answersFromSubscribers(subscriberRows);

  const subscriberIds = subscriberRows.map((row) => String(row.id));
  if (subscriberIds.length) {
    const { data: codes, error: codeError } = await supabase
      .from("issued_codes")
      .select("*")
      .eq("shop_id", shopId)
      .in("subscriber_id", subscriberIds);
    if (codeError) throw new Error(codeError.message);
    pkg.issued_codes = codes ?? [];

    const { data: orders, error: orderError } = await supabase
      .from("attributed_orders")
      .select("*")
      .eq("shop_id", shopId)
      .in("subscriber_id", subscriberIds);
    if (orderError) throw new Error(orderError.message);
    pkg.attributed_orders = orders ?? [];
  }

  if (emailNormalized) {
    const { data: reportOrders, error: reportError } = await supabase
      .from("report_attributed_orders")
      .select("*")
      .eq("shop_id", shopId)
      .ilike("subscriber_email", emailNormalized);
    if (reportError) throw new Error(reportError.message);
    pkg.report_attributed_orders = reportOrders ?? [];
  }

  return pkg;
}

export async function persistDataRequest(input: {
  shopId: string | null;
  shopDomain: string;
  payload: Record<string, unknown>;
  assembled: GdprCustomerPackage;
}): Promise<void> {
  const ids = parseGdprCustomer(input.payload);
  const { error } = await supabase.from("gdpr_requests").insert({
    shop_id: input.shopId,
    shop_domain: input.shopDomain,
    topic: "customers/data_request",
    payload: input.payload,
    customer_email: ids.email,
    assembled: input.assembled,
    status: "assembled",
    due_at: input.assembled.due_at,
  });
  if (error) throw new Error(error.message);
}

export async function redactCustomerByPayload(
  shopId: string,
  payload: Record<string, unknown>,
): Promise<void> {
  const ids = parseGdprCustomer(payload);
  const emailNormalized = normalizeEmail(ids.email);
  const phoneNormalized = normalizePhone(ids.phone);

  let query = supabase.from("subscribers").select("id, email, phone, klaviyo_profile_id").eq("shop_id", shopId);
  if (emailNormalized) query = query.eq("email_normalized", emailNormalized);
  else if (phoneNormalized) query = query.eq("phone_normalized", phoneNormalized);
  else if (!ids.shopifyCustomerId) return;
  else query = query.eq("shopify_customer_id", ids.shopifyCustomerId);

  const { data: rows, error } = await query;
  if (error) throw new Error(error.message);
  const subscribers = rows ?? [];

  const emails = new Set<string>();
  if (ids.email) emails.add(ids.email);
  for (const row of subscribers) {
    await requestKlaviyoProfileDeletion(shopId, {
      email: row.email,
      phone: row.phone,
      profileId: row.klaviyo_profile_id,
    }).catch((error) => console.error("klaviyo redact", error));
    if (row.email) emails.add(String(row.email));
  }
  if (ids.email && subscribers.length === 0) {
    await requestKlaviyoProfileDeletion(shopId, {
      email: ids.email,
      phone: ids.phone,
      profileId: null,
    }).catch((error) => console.error("klaviyo redact", error));
  }

  const subscriberIds = subscribers.map((row) => String(row.id));
  if (subscriberIds.length) {
    await supabase.from("issued_codes").update({ subscriber_id: null }).eq("shop_id", shopId).in("subscriber_id", subscriberIds);
    await supabase
      .from("attributed_orders")
      .update({ subscriber_id: null })
      .eq("shop_id", shopId)
      .in("subscriber_id", subscriberIds);
    await supabase.from("subscribers").delete().eq("shop_id", shopId).in("id", subscriberIds);
  }

  for (const email of emails) {
    await clearReportEmail(shopId, email);
  }

  if (ids.shopifyCustomerId) {
    await supabase
      .from("holdout_visitors")
      .update({ shopify_customer_id: null })
      .eq("shop_id", shopId)
      .eq("shopify_customer_id", ids.shopifyCustomerId);
  }
}

export async function clearReportEmail(shopId: string, email: string): Promise<void> {
  const normalized = normalizeEmail(email);
  if (!normalized) return;
  const { error } = await supabase
    .from("report_attributed_orders")
    .update({ subscriber_email: null })
    .eq("shop_id", shopId)
    .ilike("subscriber_email", normalized);
  if (error) throw new Error(error.message);
}

export async function clearAllReportEmails(shopId: string): Promise<void> {
  const { error } = await supabase
    .from("report_attributed_orders")
    .update({ subscriber_email: null })
    .eq("shop_id", shopId)
    .not("subscriber_email", "is", null);
  if (error) throw new Error(error.message);
}
