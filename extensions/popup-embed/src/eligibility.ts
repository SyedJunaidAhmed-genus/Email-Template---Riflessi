/** Launcher / app fail-closed checks (SPEC 6.10). */

export type EligibilityPayload = {
  enabled?: boolean;
  campaigns?: unknown[];
};

export function eligibilityAllowsLaunch(data: EligibilityPayload | null | undefined): boolean {
  return data?.enabled === true && Array.isArray(data.campaigns) && data.campaigns.length > 0;
}
