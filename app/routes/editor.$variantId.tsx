import type { ActionFunctionArgs, HeadersFunction, LoaderFunctionArgs } from "react-router";
import { useLoaderData, useRouteError } from "react-router";
import { documentCollectsPhone, validatePopupDocument } from "@email-popup/schema";
import { EditorWorkspace } from "../components/editor-workspace";
import { requireEditorSession } from "../lib/editor-auth.server";
import { getCampaign, updateCampaign } from "../lib/campaigns.server";
import { getShopById } from "../lib/shop.server";
import { parseLegalSettings, smsPublishBlocked } from "../lib/compliance";
import { campaignTriggers, parseTriggers } from "../lib/triggers";
import { generateStepFromImage, screenshotImportQuota } from "../lib/screenshot-import.server";
import { IMPORT_BANNER, IMPORT_STARTING_POINT } from "../lib/screenshot-import";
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
  const saved = await write({
    shopId: session.shopId,
    variantId: variant.id,
    document,
    createdBy: session.userId,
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
