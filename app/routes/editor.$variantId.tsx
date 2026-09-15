import type { ActionFunctionArgs, HeadersFunction, LoaderFunctionArgs } from "react-router";
import { useLoaderData, useRouteError } from "react-router";
import { documentCollectsPhone, validatePopupDocument } from "@email-popup/schema";
import { EditorWorkspace } from "../components/editor-workspace";
import { requireEditorSession } from "../lib/editor-auth.server";
import { getCampaign, updateCampaign } from "../lib/campaigns.server";
import { getShopById } from "../lib/shop.server";
import { listRewards } from "../lib/rewards.server";
import { parseLegalSettings, smsPublishBlocked } from "../lib/compliance";
import { campaignTriggers, parseTriggers } from "../lib/triggers";
import { generateStepFromImage, screenshotImportQuota } from "../lib/screenshot-import.server";
import { IMPORT_BANNER, IMPORT_STARTING_POINT } from "../lib/screenshot-import";
import { loadStorefrontBrand } from "../lib/brand-import.server";
import { applyBrandToDocument } from "../lib/brand-import";
import { describeDocumentChange } from "../lib/editor-persist";
import { unauthenticated } from "../shopify.server";
import { themeTextContrastWarnings } from "@email-popup/editor-ui";
import { boundary } from "@shopify/shopify-app-react-router/server";
import {
  editorDocumentForVariant,
  getVariant,
  latestRevisionAt,
  listVariantRevisions,
  publishVariantDocument,
  restoreVariantRevision,
  saveVariantRevision,
} from "../lib/variants.server";

export const loader = async ({ request, params }: LoaderFunctionArgs) => {
  const variantId = String(params.variantId || "");
  const session = await requireEditorSession(request, variantId);
  const variant = await getVariant(session.shopId, variantId);
  if (!variant) throw new Response("Not found", { status: 404 });
  const document = await editorDocumentForVariant(variant.document, variant.id);
  const campaign = await getCampaign(session.shopId, variant.campaign_id);
  const savedAt = await latestRevisionAt(variant.id);
  const revisions = await listVariantRevisions(variant.id);
  const quota = await screenshotImportQuota(session.shopId);
  const rewards = await listRewards(session.shopId);
  return {
    variantId: variant.id,
    name: document.name,
    document,
    savedAt,
    revisions,
    userId: session.userId,
    campaignId: variant.campaign_id,
    triggers: campaign ? campaignTriggers(campaign) : [],
    importRemaining: quota.remaining,
    rewards: rewards.map((reward) => ({ id: reward.id, name: reward.name })),
  };
};

export const action = async ({ request, params }: ActionFunctionArgs) => {
  const variantId = String(params.variantId || "");
  const session = await requireEditorSession(request, variantId);
  const variant = await getVariant(session.shopId, variantId);
  if (!variant) throw new Response("Not found", { status: 404 });
  const contentType = request.headers.get("content-type") || "";
  if (contentType.includes("multipart/form-data")) {
    const form = await request.formData();
    if (String(form.get("intent")) !== "generateFromImage") {
      return { error: "Unknown import intent." };
    }
    const working = await editorDocumentForVariant(variant.document, variant.id);
    const file = form.get("file");
    const hash = String(form.get("hash") || "");
    let hints: { palette?: string[]; notes?: string } | undefined;
    try {
      const raw = String(form.get("hints") || "");
      hints = raw ? (JSON.parse(raw) as { palette?: string[]; notes?: string }) : undefined;
    } catch {
      hints = undefined;
    }
    const result = await generateStepFromImage({
      shopId: session.shopId,
      bytes: file instanceof File ? new Uint8Array(await file.arrayBuffer()) : undefined,
      mime: file instanceof File ? file.type : "image/png",
      filename: file instanceof File ? file.name : "import.png",
      hash: hash || undefined,
      theme: working.theme,
      hints,
      force: String(form.get("force")) === "1",
    });
    if (!result.ok) return { error: result.error, remaining: result.remaining };
    return { ok: true, import: result };
  }
  const body = (await request.json()) as {
    intent?: string;
    document?: unknown;
    name?: string;
    revisionId?: string;
    triggers?: unknown;
    schemeId?: string;
  };
  if (body.intent === "triggers") {
    await updateCampaign(session.shopId, variant.campaign_id, {
      triggers: parseTriggers(body.triggers),
    });
    return { ok: true, triggers: parseTriggers(body.triggers) };
  }
  if (body.intent === "restore" && typeof body.revisionId === "string") {
    const restored = await restoreVariantRevision({
      shopId: session.shopId,
      variantId: variant.id,
      revisionId: body.revisionId,
      createdBy: session.userId,
    });
    return {
      ok: true,
      savedAt: restored.createdAt,
      document: restored.document,
      revisions: await listVariantRevisions(variant.id),
    };
  }
  if (body.intent === "importStorefrontColors" || body.intent === "importStorefrontFonts") {
    const shop = await getShopById(session.shopId);
    if (!shop) return { error: "Shop not found." };
    try {
      const { admin } = await unauthenticated.admin(shop.shop_domain);
      const preview = await loadStorefrontBrand(admin);
      if (body.intent === "importStorefrontColors") {
        if (!preview.schemes.length) return { error: "We could not read colours from the theme." };
        if (preview.schemes.length > 1 && typeof body.schemeId !== "string") {
          return { brandSchemes: preview.schemes };
        }
        const scheme =
          preview.schemes.find((item) => item.id === body.schemeId) || preview.schemes[0];
        const working = await editorDocumentForVariant(variant.document, variant.id);
        const branded = applyBrandToDocument(working, { colors: scheme.colors });
        const saved = await saveVariantRevision({
          shopId: session.shopId,
          variantId: variant.id,
          document: branded,
          createdBy: session.userId,
          label: "Import from storefront",
        });
        return {
          ok: true,
          document: branded,
          savedAt: saved.createdAt,
          revisions: await listVariantRevisions(variant.id),
        };
      }
      if (!preview.fonts.display && !preview.fonts.body) {
        return { error: "We could not read fonts from the theme." };
      }
      const working = await editorDocumentForVariant(variant.document, variant.id);
      const branded = applyBrandToDocument(working, { fonts: preview.fonts });
      const saved = await saveVariantRevision({
        shopId: session.shopId,
        variantId: variant.id,
        document: branded,
        createdBy: session.userId,
        label: "Import from storefront",
      });
      return {
        ok: true,
        document: branded,
        savedAt: saved.createdAt,
        revisions: await listVariantRevisions(variant.id),
      };
    } catch {
      return {
        error:
          body.intent === "importStorefrontFonts"
            ? "We could not read fonts from the theme."
            : "We could not read colours from the theme.",
      };
    }
  }
  const parsed = validatePopupDocument(body.document);
  if (!parsed.ok) return { error: parsed.errors.join("; "), kind: "block" as const };
  const document = {
    ...parsed.document,
    name: typeof body.name === "string" && body.name.trim() ? body.name.trim() : parsed.document.name,
  };
  const isPublish = body.intent === "publish";
  /* intent: "publish" triggers variant publication and cache busting */
  const write = isPublish ? publishVariantDocument : saveVariantRevision;
  if (isPublish) {
    const shop = await getShopById(session.shopId);
    if (shop && documentCollectsPhone(document)) {
      const blocked = smsPublishBlocked(parseLegalSettings(shop.settings));
      if (blocked) return { error: blocked, kind: "block" as const };
    }
  }
  const previous = await editorDocumentForVariant(variant.document, variant.id);
  const saved = await write({
    shopId: session.shopId,
    variantId: variant.id,
    document,
    createdBy: session.userId,
    label: isPublish ? undefined : describeDocumentChange(previous, document),
  });
  return {
    ok: true,
    savedAt: saved.createdAt,
    revisions: await listVariantRevisions(variant.id),
  };
};

const IMPORT_LABELS = {
  generate: "Generate from image",
  regenerate: "Regenerate",
  banner: IMPORT_BANNER,
  startingPoint: IMPORT_STARTING_POINT,
} as const;

export default function EditorShell() {
  const data = useLoaderData<typeof loader>();
  return (
    <EditorWorkspace
      data={data}
      persist
      contrastWarnings={themeTextContrastWarnings}
      importLabels={IMPORT_LABELS}
    />
  );
}

export function ErrorBoundary() {
  return boundary.error(useRouteError());
}

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};
