/** Sticky holdout membership (SPEC 6.6). */

import { bucket10000 } from "./hash.ts";
import type { EpCampaignState, EpState } from "./identity.ts";

export const DEFAULT_HOLDOUT_PERCENT = 5;
export const MAX_HOLDOUT_PERCENT = 50;

export function clampHoldoutPercent(raw: unknown): number {
  const n = Number(raw);
  if (!Number.isFinite(n)) return DEFAULT_HOLDOUT_PERCENT;
  return Math.min(MAX_HOLDOUT_PERCENT, Math.max(0, n));
}

export function assignHoldout(input: {
  vid: string;
  campaignId: string;
  holdoutPercent?: unknown;
  existing?: boolean;
}): boolean {
  if (typeof input.existing === "boolean") return input.existing;
  const percent = clampHoldoutPercent(input.holdoutPercent);
  const bucket = bucket10000(`${input.vid}:${input.campaignId}`);
  return bucket < percent * 100;
}

export function shouldRecordSession(input: {
  row: EpCampaignState | undefined;
  inHoldout: boolean;
  day: string;
}): boolean {
  const last = input.inHoldout ? input.row?.lastHoldoutSessionAt : input.row?.lastExposedSessionAt;
  if (!last) return true;
  return last !== input.day;
}

export function sessionPatch(
  inHoldout: boolean,
  day: string,
): Partial<EpCampaignState> {
  return inHoldout
    ? { holdout: true, lastHoldoutSessionAt: day }
    : { holdout: false, lastExposedSessionAt: day };
}

export function calendarDay(ms: number, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: timeZone || "UTC",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date(ms));
  } catch {
    return new Date(ms).toISOString().slice(0, 10);
  }
}

export function holdoutFromState(state: EpState, campaignId: string): boolean | undefined {
  const value = state.campaigns[campaignId]?.holdout;
  return typeof value === "boolean" ? value : undefined;
}
