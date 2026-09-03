import supabase from "../db.server";
import { getCampaign } from "./campaigns.server";
import {
  customerSignupTags,
  parseShopifyTagSettings,
  resolveCountryTag,
} from "./shopify-tags";

type AdminGraphql = {
  graphql: (query: string, options?: { variables?: Record<string, unknown> }) => Promise<Response>;
};

const CUSTOMER_SEARCH = `#graphql
  query EmailPopupCustomerByEmail($query: String!) {
    customers(first: 1, query: $query) {
      edges { node { id } }
    }
  }
`;

const CUSTOMER_CREATE = `#graphql
  mutation EmailPopupCustomerCreate($input: CustomerInput!) {
    customerCreate(input: $input) {
      customer { id }
      userErrors { field message }
    }
  }
`;

const TAGS_ADD = `#graphql
  mutation EmailPopupTagsAdd($id: ID!, $tags: [String!]!) {
    tagsAdd(id: $id, tags: $tags) {
      userErrors { field message }
    }
  }
`;

async function adminJson(
  admin: AdminGraphql,
  query: string,
  variables?: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const response = await admin.graphql(query, variables ? { variables } : undefined);
  return (await response.json()) as Record<string, unknown>;
}

function userErrors(body: Record<string, unknown>, path: string[]): string | null {
  let cursor: unknown = body;
  for (const key of ["data", ...path]) {
    if (!cursor || typeof cursor !== "object") return "Shopify tagging failed";
    cursor = (cursor as Record<string, unknown>)[key];
  }
  const errors = (cursor as { userErrors?: Array<{ message?: string }> })?.userErrors;
  if (Array.isArray(errors) && errors.length) {
    return errors.map((item) => item.message).filter(Boolean).join("; ") || "Shopify tagging failed";
  }
  return null;
}

async function findOrCreateCustomer(
  admin: AdminGraphql,
  email: string,
  tags: string[],
): Promise<string | null> {
  const found = await adminJson(admin, CUSTOMER_SEARCH, { query: `email:${email}` });
  const existing = (
    found as {
      data?: { customers?: { edges?: Array<{ node?: { id?: string } }> } };
    }
  ).data?.customers?.edges?.[0]?.node?.id;
  if (existing) return existing;

  const created = await adminJson(admin, CUSTOMER_CREATE, {
    input: { email, tags },
  });
  const err = userErrors(created, ["customerCreate"]);
  if (err) throw new Error(err);
  return (
    (created as { data?: { customerCreate?: { customer?: { id?: string } } } }).data?.customerCreate
      ?.customer?.id ?? null
  );
}

export async function addShopifyTags(
  admin: AdminGraphql,
  resourceId: string,
  tags: string[],
): Promise<void> {
  if (!tags.length) return;
  const body = await adminJson(admin, TAGS_ADD, { id: resourceId, tags });
  const err = userErrors(body, ["tagsAdd"]);
  if (err) throw new Error(err);
}

export async function tagSubscriberInShopify(input: {
  shopId: string;
  shopDomain: string;
  subscriberId: string;
}): Promise<void> {
  const { data: shopRow } = await supabase
    .from("shops")
    .select("settings")
    .eq("id", input.shopId)
    .maybeSingle();
  const settings = parseShopifyTagSettings(shopRow?.settings);
  const { data: subscriber } = await supabase
    .from("subscribers")
    .select("id, email, campaign_id, extra, shopify_tag_status")
    .eq("id", input.subscriberId)
    .eq("shop_id", input.shopId)
    .maybeSingle();
  if (!subscriber) return;

  if (!settings.tagCustomers || !subscriber.email) {
    await supabase
      .from("subscribers")
      .update({ shopify_tag_status: "skipped" })
      .eq("id", subscriber.id);
    return;
  }

  const extra =
    subscriber.extra && typeof subscriber.extra === "object"
      ? (subscriber.extra as Record<string, unknown>)
      : {};
  const campaign = subscriber.campaign_id
    ? await getCampaign(input.shopId, String(subscriber.campaign_id))
    : null;
  const country = resolveCountryTag({
    mode: settings.tagCountry,
    geo: typeof extra.countryGeo === "string" ? extra.countryGeo : null,
    storefront: typeof extra.countryStorefront === "string" ? extra.countryStorefront : null,
  });
  const tags = customerSignupTags({
    campaignName: campaign?.name,
    gameId: typeof extra.game === "string" ? extra.game : null,
    country,
  });

  const { unauthenticated } = await import("../shopify.server");
  const { admin } = await unauthenticated.admin(input.shopDomain);
  const customerId = await findOrCreateCustomer(admin, String(subscriber.email), tags);
  if (!customerId) throw new Error("Could not create Shopify customer");
  await addShopifyTags(admin, customerId, tags);
  await supabase
    .from("subscribers")
    .update({ shopify_tag_status: "synced" })
    .eq("id", subscriber.id);
}
