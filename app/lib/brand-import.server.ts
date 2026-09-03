import { applyBrandToDocument, brandImportFromSettingsData, parseThemeSettingsJson, type BrandColorSet, type BrandImportPreview } from "./brand-import";
import { getOrCreateDefaultVariant, saveVariantRevision } from "./variants.server";
import supabase from "../db.server";
import { bustCampaignsCache } from "./delivery";
import { primaryGameIdFromDocument } from "./primary-game";
import { funnelStepsFromDocument } from "./funnel";
import { questionsFromDocument } from "./answers";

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

export async function loadStorefrontBrand(admin: AdminGraphql): Promise<BrandImportPreview> {
  const empty: BrandImportPreview = { schemes: [], fonts: { display: null, body: null } };
  try {
    const response = await admin.graphql(MAIN_THEME_SETTINGS_QUERY);
    const json = (await response.json()) as {
      data?: {
        themes?: { nodes?: Array<{ files?: { nodes?: Array<{ body?: { content?: string } }> } }> };
      };
    };
    const content = json.data?.themes?.nodes?.[0]?.files?.nodes?.[0]?.body?.content;
    if (typeof content !== "string") return empty;
    const parsed = parseThemeSettingsJson(content);
    if (!parsed) return empty;
    return brandImportFromSettingsData(parsed);
  } catch {
    return empty;
  }
}

export async function applyStorefrontBrandToCampaign(input: {
  shopId: string;
  campaignId: string;
  campaignName: string;
  scheme: BrandColorSet;
  fonts: BrandImportPreview["fonts"];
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
  });
  await saveVariantRevision({
    shopId: input.shopId,
    variantId: variant.id,
    document,
    createdBy: input.actor,
    label: "Import from storefront",
  });
  const { error } = await supabase
    .from("variants")
    .update({
      document,
      primary_game_id: primaryGameIdFromDocument(document),
      funnel_steps: funnelStepsFromDocument(document),
      answer_questions: questionsFromDocument(document),
    })
    .eq("id", variant.id)
    .eq("shop_id", input.shopId);
  if (error) throw new Error(error.message);
  bustCampaignsCache(input.shopId);
}
