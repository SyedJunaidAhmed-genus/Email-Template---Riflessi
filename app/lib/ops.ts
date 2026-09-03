const STALE_MS = 24 * 60 * 60 * 1000;

export type OpsShopRow = {
  id: string;
  shop_domain: string;
  name: string | null;
  popups_disabled: boolean;
  popups_disabled_reason: string | null;
  popups_disabled_at: string | null;
  pinned_app_version: string | null;
};

export function shopDisabledTooLong(row: OpsShopRow, nowMs = Date.now()): boolean {
  if (!row.popups_disabled || !row.popups_disabled_at) return false;
  const at = Date.parse(row.popups_disabled_at);
  if (Number.isNaN(at)) return false;
  return nowMs - at > STALE_MS;
}

/** Disable and enable both need a person-written reason (SPEC 6.10.1). */
export function requireOpsReason(raw: string): string | null {
  const reason = raw.trim();
  return reason ? reason : null;
}

