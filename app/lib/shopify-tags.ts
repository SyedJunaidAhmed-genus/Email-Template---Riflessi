/** Shopify customer/order tagging (SPEC 14.1). */

export const TAG_CUSTOMERS_LABEL = "Tag customers";
export const TAG_ORDERS_LABEL = "Tag driven orders";
export const TAG_COUNTRY_LABEL = "Tag customer country";

export const COUNTRY_TAG_OPTIONS = [
  { value: "dont_tag", label: "Don't tag" },
  { value: "geo_ip", label: "Geographic country (from IP address)" },
  { value: "storefront", label: "Storefront country (from Shopify)" },
] as const;

export type CountryTagMode = (typeof COUNTRY_TAG_OPTIONS)[number]["value"];

export type ShopifyTagSettings = {
  tagCustomers: boolean;
  tagDrivenOrders: boolean;
  tagCountry: CountryTagMode;
};

export const DEFAULT_SHOPIFY_TAG_SETTINGS: ShopifyTagSettings = {
  tagCustomers: true,
  tagDrivenOrders: true,
  tagCountry: "dont_tag",
};

export function parseCountryTagMode(value: unknown): CountryTagMode {
  if (value === "geo_ip" || value === "storefront" || value === "dont_tag") return value;
  return DEFAULT_SHOPIFY_TAG_SETTINGS.tagCountry;
}

export function parseShopifyTagSettings(raw: unknown): ShopifyTagSettings {
  const value = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  return {
    tagCustomers:
      value.tag_customers === undefined && value.tagCustomers === undefined
        ? DEFAULT_SHOPIFY_TAG_SETTINGS.tagCustomers
        : Boolean(value.tag_customers ?? value.tagCustomers),
    tagDrivenOrders:
      value.tag_driven_orders === undefined && value.tagDrivenOrders === undefined
        ? DEFAULT_SHOPIFY_TAG_SETTINGS.tagDrivenOrders
        : Boolean(value.tag_driven_orders ?? value.tagDrivenOrders),
    tagCountry: parseCountryTagMode(value.tag_country ?? value.tagCountry),
  };
}

export function shopifyTagSettingsPatch(settings: ShopifyTagSettings): {
  tag_customers: boolean;
  tag_driven_orders: boolean;
  tag_country: CountryTagMode;
} {
  return {
    tag_customers: settings.tagCustomers,
    tag_driven_orders: settings.tagDrivenOrders,
    tag_country: settings.tagCountry,
  };
}

export function campaignSlug(name: string): string {
  const slug = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  return slug || "campaign";
}

export function countryTag(code: string | null | undefined): string | null {
  const value = String(code || "")
    .trim()
    .toUpperCase();
  if (!/^[A-Z]{2}$/.test(value)) return null;
  return value;
}

export function resolveCountryTag(input: {
  mode: CountryTagMode;
  geo?: string | null;
  storefront?: string | null;
}): string | null {
  if (input.mode === "geo_ip") return countryTag(input.geo);
  if (input.mode === "storefront") return countryTag(input.storefront);
  return null;
}

export function customerSignupTags(input: {
  campaignName?: string | null;
  gameId?: string | null;
  country?: string | null;
}): string[] {
  const tags = ["email-popup"];
  if (input.campaignName) tags.push(`email-popup:${campaignSlug(input.campaignName)}`);
  const game = String(input.gameId || "").trim();
  if (game) tags.push(`email-popup:game:${game.slice(0, 40)}`);
  const country = countryTag(input.country);
  if (country) tags.push(country);
  return tags;
}

export function orderSignupTags(input: { campaignName?: string | null; gameId?: string | null }): string[] {
  return customerSignupTags({ campaignName: input.campaignName, gameId: input.gameId });
}

export function disabledShopifyTagSettings(): ShopifyTagSettings {
  return {
    tagCustomers: false,
    tagDrivenOrders: false,
    tagCountry: "dont_tag",
  };
}
