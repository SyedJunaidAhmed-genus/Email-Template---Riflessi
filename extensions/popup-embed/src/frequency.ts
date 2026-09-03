import type { EpCampaignState, EpState } from "./identity.ts";

export type Frequency = {
  reshowAfterCloseDays: number;
  suppressIfAnyPopupSeenDays: number;
  preloadImages: boolean;
};

export const DEFAULT_FREQUENCY: Frequency = {
  reshowAfterCloseDays: 5,
  suppressIfAnyPopupSeenDays: 1,
  preloadImages: false,
};

export function parseFrequency(raw: unknown, legacyDays?: number): Frequency {
  const row = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const reshow = Number(row.reshowAfterCloseDays);
  const suppress = Number(row.suppressIfAnyPopupSeenDays);
  return {
    reshowAfterCloseDays: Number.isFinite(reshow)
      ? Math.max(0, reshow)
      : Number.isFinite(Number(legacyDays))
        ? Math.max(0, Number(legacyDays))
        : DEFAULT_FREQUENCY.reshowAfterCloseDays,
    suppressIfAnyPopupSeenDays: Number.isFinite(suppress)
      ? Math.max(0, suppress)
      : DEFAULT_FREQUENCY.suppressIfAnyPopupSeenDays,
    preloadImages: row.preloadImages === true,
  };
}

const DAY_MS = 86400000;
const CLOSE_GAP_MS = 2000;

export function frequencyBlocksShow(input: {
  now: number;
  frequency: Frequency;
  state: Pick<EpState, "sessionStart" | "lastPopupAt" | "lastClosedAt">;
  campaign: EpCampaignState | undefined;
  sessionShown?: boolean;
}): boolean {
  const { now, frequency, state, campaign } = input;
  if (input.sessionShown) return true;
  if (campaign?.converted) return true;
  if (state.lastClosedAt != null && now - state.lastClosedAt < CLOSE_GAP_MS) return true;
  if (campaign?.lastClosedAt && now - campaign.lastClosedAt < frequency.reshowAfterCloseDays * DAY_MS) {
    return true;
  }
  if (state.lastPopupAt != null && now - state.lastPopupAt < frequency.suppressIfAnyPopupSeenDays * DAY_MS) {
    return true;
  }
  return false;
}

const SESSION_KEY = "__ep_shown";

export function sessionAlreadyShown(storage: Storage | null, campaignId: string): boolean {
  if (!storage) return false;
  try {
    return (storage.getItem(SESSION_KEY) || "").split(",").filter(Boolean).includes(campaignId);
  } catch {
    return false;
  }
}

export function markSessionShown(storage: Storage | null, campaignId: string): void {
  if (!storage) return;
  try {
    const ids = new Set((storage.getItem(SESSION_KEY) || "").split(",").filter(Boolean));
    ids.add(campaignId);
    storage.setItem(SESSION_KEY, [...ids].join(","));
  } catch {
    /* ignore */
  }
}
