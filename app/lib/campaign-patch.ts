import type { CampaignConfig, CampaignStatus } from "./types";
import type { Trigger } from "./triggers";
import type { Targeting } from "./targeting";
import type { Frequency } from "./frequency";

export type CampaignPatch = {
  name?: string;
  config?: CampaignConfig;
  status?: CampaignStatus;
  triggers?: Trigger[];
  targeting?: Targeting;
  frequency?: Frequency;
};

export function campaignUpdateFields(patch: CampaignPatch): Record<string, unknown> {
  const next: Record<string, unknown> = {};
  if (patch.name) next.name = patch.name;
  if (patch.config) next.config = patch.config;
  if (patch.triggers !== undefined) next.triggers = patch.triggers;
  if (patch.targeting !== undefined) next.targeting = patch.targeting;
  if (patch.frequency !== undefined) next.frequency = patch.frequency;
  if (patch.status) {
    next.status = patch.status;
    if (patch.status === "published") next.published_at = new Date().toISOString();
    if (patch.status === "paused") next.paused_at = new Date().toISOString();
  }
  return next;
}
