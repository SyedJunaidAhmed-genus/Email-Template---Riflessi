import {
  applyBrandToDocument,
  brandImportFromSettingsData,
  logoRefFromSettingsData,
  parseThemeSettingsJson,
  resolveShopLogoUrl,
  EMPTY_BRAND_IMPORT,
  type BrandColorSet,
  type BrandImportPreview,
} from "./brand-import";
import { getOrCreateDefaultVariant, saveVariantDocument } from "./variants.server";
import supabase from "../db.server";
import { validatePopupDocument } from "@email-popup/schema";
import { libraryImagesFromDocuments, type SetupLibraryImage } from "./setup-document";
import { parseShopExtraSettings } from "./shop-settings";

type AdminGraphql = {
  graphql: (query: string, options?: { variables?: Record<string, unknown> }) => Promise<Response>;
};

const MAIN_THEME_SETTINGS_QUERY = `#graphql
  query MainThemeBrandSettings {
    themes(first: 1, roles: [MAIN]) {
      nodes {
        files(filenames: ["config/settings_data.json"], first: 1) {
          nodes {
            body {
              ... on OnlineStoreThemeFileBodyText {
                content
              }
            }
          }
        }
      }
    }
  }
`;

const SHOP_BRAND_LOGO_QUERY = `#graphql
  query ShopBrandLogo {
    shop {
      myshopifyDomain
      brand {
        logo {
          image {
            url
          }
        }
        squareLogo {
          image {
            url
          }
        }
      }
    }
  }
`;

const THEME_LOGO_FILES_QUERY = `#graphql
  query ThemeLogoFiles {
    shop {
      myshopifyDomain
    }
    themes(first: 1, roles: [MAIN]) {
      nodes {
        files(
          filenames: [
            "config/settings_data.json"
            "assets/logo.png"
            "assets/logo.jpg"
            "assets/logo.svg"
            "assets/logo.webp"
          ]
          first: 5
        ) {
          nodes {
            filename
            body {
              ... on OnlineStoreThemeFileBodyText {
                content
              }
              ... on OnlineStoreThemeFileBodyUrl {
                url
              }
            }
          }
        }
      }
    }
  }
`;

export async function loadStorefrontBrand(admin: AdminGraphql): Promise<BrandImportPreview> {
  try {
    const response = await admin.graphql(MAIN_THEME_SETTINGS_QUERY);
    const json = (await response.json()) as {
      data?: {
        themes?: { nodes?: Array<{ files?: { nodes?: Array<{ body?: { content?: string } }> } }> };
      };
    };
    const content = json.data?.themes?.nodes?.[0]?.files?.nodes?.[0]?.body?.content;
    if (typeof content !== "string") return EMPTY_BRAND_IMPORT;
    const parsed = parseThemeSettingsJson(content);
    if (!parsed) return EMPTY_BRAND_IMPORT;
    return brandImportFromSettingsData(parsed);
  } catch {
    return EMPTY_BRAND_IMPORT;
  }
}

async function loadBrandKitLogo(admin: AdminGraphql): Promise<string> {
  try {
    const response = await admin.graphql(SHOP_BRAND_LOGO_QUERY);
    const json = (await response.json()) as {
      data?: {
        shop?: {
          brand?: {
            logo?: { image?: { url?: string } | null } | null;
            squareLogo?: { image?: { url?: string } | null } | null;
          } | null;
        };
      };
    };
    const brand = json.data?.shop?.brand;
    return String(brand?.logo?.image?.url || brand?.squareLogo?.image?.url || "").trim();
  } catch {
    return "";
  }
}

async function loadThemeSettingsLogo(admin: AdminGraphql): Promise<string> {
  try {
    const response = await admin.graphql(THEME_LOGO_FILES_QUERY);
    const json = (await response.json()) as {
      data?: {
        shop?: { myshopifyDomain?: string };
        themes?: {
          nodes?: Array<{
            files?: {
              nodes?: Array<{
                filename?: string;
                body?: { content?: string; url?: string };
              }>;
            };
          }>;
        };
      };
    };
    const shopDomain = String(json.data?.shop?.myshopifyDomain || "");
    const files = json.data?.themes?.nodes?.[0]?.files?.nodes ?? [];
    const settings = files.find((file) => file.filename === "config/settings_data.json");
    if (typeof settings?.body?.content === "string") {
      const parsed = parseThemeSettingsJson(settings.body.content);
      if (parsed) {
        const resolved = resolveShopLogoUrl(logoRefFromSettingsData(parsed), shopDomain);
        if (resolved) return resolved;
      }
    }
    const asset = files.find((file) => typeof file.body?.url === "string" && file.body.url);
    return String(asset?.body?.url || "").trim();
  } catch {
    return "";
  }
}

export async function loadShopBrandLogo(admin: AdminGraphql): Promise<string> {
  const fromBrand = await loadBrandKitLogo(admin);
  if (fromBrand) return fromBrand;
  return loadThemeSettingsLogo(admin);
}

export async function listShopImageLibrary(shopId: string, extra: string[] = []): Promise<SetupLibraryImage[]> {
  const [{ data }, shopRow] = await Promise.all([
    supabase.from("variants").select("document").eq("shop_id", shopId).limit(80),
    supabase.from("shops").select("settings").eq("id", shopId).maybeSingle(),
  ]);
  const defaultLogo = parseShopExtraSettings(shopRow?.data?.settings).defaultLogoUrl;
  const documents = (data ?? []).flatMap((row) => {
    const checked = validatePopupDocument(row.document);
    return checked.ok ? [checked.document] : [];
  });
  return libraryImagesFromDocuments(documents, [...extra, defaultLogo]);
}

export async function applyStorefrontBrandToCampaign(input: {
  shopId: string;
  campaignId: string;
  campaignName: string;
  scheme: BrandColorSet;
  fonts: BrandImportPreview["fonts"];
  radius?: number | null;
  actor: string;
}): Promise<void> {
  const variant = await getOrCreateDefaultVariant({
    shopId: input.shopId,
    campaignId: input.campaignId,
    name: input.campaignName,
  });
  const document = applyBrandToDocument(variant.document, {
    colors: input.scheme.colors,
    fonts: input.fonts,
    radius: input.radius,
  });
  await saveVariantDocument({
    shopId: input.shopId,
    variantId: variant.id,
    document,
    createdBy: input.actor,
    label: "Import from storefront",
  });
}
