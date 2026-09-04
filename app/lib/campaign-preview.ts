import type { PopupDocument } from "@email-popup/schema";
import { campaignToDocument } from "../../extensions/popup-embed/src/legacy-document.ts";
import type { CampaignConfig } from "./types";

export function campaignPreviewDocument(input: {
  campaignId: string;
  name: string;
  config: CampaignConfig;
  document?: PopupDocument | null;
}): PopupDocument {
  if (input.document?.version) return input.document;
  const fallback = campaignToDocument({
    id: input.campaignId,
    name: input.name,
    config: input.config,
  });
  if (!fallback) {
    throw new Error("Campaign preview requires a document.");
  }
  return fallback;
}
