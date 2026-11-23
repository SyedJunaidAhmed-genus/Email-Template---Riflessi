import supabase from "../db.server";
import {
  setGlobalKillSwitch,
  setShopPopupsDisabled,
} from "./delivery.server";
import { bustCampaignsCache } from "./delivery";
import { clearShopCache } from "./shop.server";
import { shopDisabledTooLong, type OpsShopRow } from "./ops";

export { shopDisabledTooLong };
export type { OpsShopRow };

export type KillSwitchRow = {
  global_disabled: boolean;
  reason: string | null;
  pinned_app_version: string | null;
  updated_by: string | null;
  updated_at: string;
};

export type OpsAuditRow = {
  id: string;
  actor: string;
  action: string;
  shop_id: string | null;
  reason: string | null;
  before: unknown;
  after: unknown;
  created_at: string;
};

export async function writeOpsAudit(input: {
  actor: string;
  action: string;
  shopId?: string | null;
  reason?: string | null;
  before?: unknown;
  after?: unknown;
}): Promise<void> {
  const { error } = await supabase.from("ops_audit").insert({
    actor: input.actor,
    action: input.action,
    shop_id: input.shopId ?? null,
    reason: input.reason ?? null,
    before: input.before ?? null,
    after: input.after ?? null,
  });
  if (error) throw new Error(error.message);
}

export async function getKillSwitch(): Promise<KillSwitchRow> {
  const { data, error } = await supabase
    .from("kill_switch")
    .select("global_disabled, reason, pinned_app_version, updated_by, updated_at")
    .eq("id", true)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return {
    global_disabled: Boolean(data?.global_disabled),
    reason: (data?.reason as string) ?? null,
    pinned_app_version: (data?.pinned_app_version as string) ?? null,
    updated_by: (data?.updated_by as string) ?? null,
    updated_at: String(data?.updated_at ?? ""),
  };
}

export async function listOpsShops(query: string): Promise<OpsShopRow[]> {
  let q = supabase
    .from("shops")
    .select(
      "id, shop_domain, name, popups_disabled, popups_disabled_reason, popups_disabled_at, pinned_app_version",
    )
    .order("shop_domain");
  const trimmed = query.trim();
  if (trimmed) q = q.ilike("shop_domain", `%${trimmed}%`);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return (data ?? []) as OpsShopRow[];
}

export async function getOpsShop(shopId: string): Promise<OpsShopRow | null> {
  const { data, error } = await supabase
    .from("shops")
    .select(
      "id, shop_domain, name, popups_disabled, popups_disabled_reason, popups_disabled_at, pinned_app_version",
    )
    .eq("id", shopId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return (data as OpsShopRow) ?? null;
}

export async function listOpsAudit(input: {
  shopId?: string;
  actor?: string;
}): Promise<OpsAuditRow[]> {
  let q = supabase.from("ops_audit").select("*").order("created_at", { ascending: false }).limit(200);
  if (input.shopId) q = q.eq("shop_id", input.shopId);
  if (input.actor) q = q.eq("actor", input.actor);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return (data ?? []) as OpsAuditRow[];
}

export async function opsSetGlobal(input: {
  actor: string;
  disabled: boolean;
  reason: string;
}): Promise<void> {
  const before = await getKillSwitch();
  await setGlobalKillSwitch({
    disabled: input.disabled,
    reason: input.reason,
    updatedBy: input.actor,
  });
  const after = await getKillSwitch();
  await writeOpsAudit({
    actor: input.actor,
    action: input.disabled ? "global_disable" : "global_enable",
    reason: input.reason,
    before,
    after,
  });
}

export async function opsSetGlobalPin(input: {
  actor: string;
  pinnedAppVersion: string | null;
}): Promise<void> {
  const before = await getKillSwitch();
  const { error } = await supabase
    .from("kill_switch")
    .update({
      pinned_app_version: input.pinnedAppVersion,
      updated_by: input.actor,
      updated_at: new Date().toISOString(),
    })
    .eq("id", true);
  if (error) throw new Error(error.message);
  bustCampaignsCache();
  const after = await getKillSwitch();
  await writeOpsAudit({
    actor: input.actor,
    action: "global_pin",
    before,
    after,
  });
}

export async function opsSetShopDisabled(input: {
  actor: string;
  shopId: string;
  disabled: boolean;
  reason: string;
}): Promise<void> {
  const before = await getOpsShop(input.shopId);
  await setShopPopupsDisabled({
    shopId: input.shopId,
    disabled: input.disabled,
    reason: input.reason,
  });
  const after = await getOpsShop(input.shopId);
  await writeOpsAudit({
    actor: input.actor,
    action: input.disabled ? "shop_disable" : "shop_enable",
    shopId: input.shopId,
    reason: input.reason,
    before,
    after,
  });
}

export async function opsSetShopPin(input: {
  actor: string;
  shopId: string;
  pinnedAppVersion: string | null;
}): Promise<void> {
  const before = await getOpsShop(input.shopId);
  const { error } = await supabase
    .from("shops")
    .update({ pinned_app_version: input.pinnedAppVersion })
    .eq("id", input.shopId);
  if (error) throw new Error(error.message);
  clearShopCache();
  bustCampaignsCache(input.shopId);
  const after = await getOpsShop(input.shopId);
  await writeOpsAudit({
    actor: input.actor,
    action: "shop_pin",
    shopId: input.shopId,
    before,
    after,
  });
}
