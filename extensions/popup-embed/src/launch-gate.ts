import { frequencyBlocksShow, type Frequency } from "./frequency.ts";
import type { EpCampaignState, EpState } from "./identity.ts";
import { targetingAllowsShow, type TargetingContext } from "./targeting.ts";

/** Targeting, then frequency. Holdout runs only when this returns true. */
export function shouldDecideHoldout(input: {
  targeting: unknown;
  ctx: TargetingContext;
  now: number;
  frequency: Frequency;
  state: Pick<EpState, "sessionStart" | "lastPopupAt" | "lastClosedAt">;
  campaign: EpCampaignState | undefined;
  sessionShown?: boolean;
}): boolean {
  if (!targetingAllowsShow(input.targeting, input.ctx)) return false;
  return !frequencyBlocksShow({
    now: input.now,
    frequency: input.frequency,
    state: input.state,
    campaign: input.campaign,
    sessionShown: input.sessionShown,
  });
}
