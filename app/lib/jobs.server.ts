import supabase from "../db.server";
import type { SyncJobType } from "./types";
import { SHOP_QUERY } from "../graphql/admin";
import { flushKlaviyoForShop } from "./klaviyo.server";
import { clearShopCache } from "./shop.server";

type JobRow = {
  id: string;
  shop_id: string;
  shop_domain: string;
  type: SyncJobType;
  payload: Record<string, unknown>;
  attempts: number;
  max_attempts: number;
};

export async function enqueueJob(input: {
  shopId: string;
  shopDomain: string;
  type: SyncJobType;
  payload?: Record<string, unknown>;
  runAfter?: string;
}) {
  const { error } = await supabase.from("sync_jobs").insert({
    shop_id: input.shopId,
    shop_domain: input.shopDomain,
    type: input.type,
    payload: input.payload ?? {},
    run_after: input.runAfter ?? new Date().toISOString(),
    status: "queued",
  });
  if (error) throw new Error(error.message);
}

export async function processPendingJobs(limit = 4) {
  const { data, error } = await supabase.rpc("claim_sync_jobs", {
    max_n: limit,
    p_shop_id: null,
  });
  if (error) {
    console.error("claim_sync_jobs", error);
    return;
  }
  for (const job of (data ?? []) as JobRow[]) {
    await runJob(job);
  }
}

export async function processShopJobs(shopId: string, _shopDomain: string, limit = 8) {
  const { data, error } = await supabase.rpc("claim_sync_jobs", {
    max_n: limit,
    p_shop_id: shopId,
  });
  if (error) {
    console.error("claim_sync_jobs shop", error);
    return;
  }
  for (const job of (data ?? []) as JobRow[]) {
    await runJob(job);
  }
}

async function runJob(job: JobRow) {
  try {
    if (job.type === "bootstrap" || job.type === "sync_shop") {
      await syncShopProfile(job.shop_id, job.shop_domain);
    } else if (job.type === "klaviyo_flush") {
      await flushKlaviyoForShop(job.shop_id);
    } else if (job.type === "reward_pool") {
      const rewardId = String(job.payload?.rewardId || "");
      if (rewardId) {
        const { unauthenticated } = await import("../shopify.server");
        const { admin } = await unauthenticated.admin(job.shop_domain);
        const { data: shop } = await supabase
          .from("shops")
          .select("currency_code")
          .eq("id", job.shop_id)
          .maybeSingle();
        const { refillRewardPool } = await import("./rewards.server");
        await refillRewardPool({
          shopId: job.shop_id,
          shopDomain: job.shop_domain,
          currency: String(shop?.currency_code || "USD"),
          rewardId,
          admin,
        });
      }
    } else if (job.type === "shopify_tag") {
      const subscriberId = String(job.payload?.subscriberId || "");
      if (subscriberId) {
        const { tagSubscriberInShopify } = await import("./shopify-tags.server");
        await tagSubscriberInShopify({
          shopId: job.shop_id,
          shopDomain: job.shop_domain,
          subscriberId,
        });
      }
    } else if (job.type === "code_cleanup") {
      const { data: shop } = await supabase
        .from("shops")
        .select("settings")
        .eq("id", job.shop_id)
        .maybeSingle();
      const { runShopHousekeeping, ensureCodeCleanupJob, CODE_CLEANUP_INTERVAL_MS } = await import(
        "./shop-settings.server"
      );
      await runShopHousekeeping({
        shopId: job.shop_id,
        shopDomain: job.shop_domain,
        settingsRaw: shop?.settings,
      });
      await ensureCodeCleanupJob({
        shopId: job.shop_id,
        shopDomain: job.shop_domain,
        settingsRaw: shop?.settings,
        runAfter: new Date(Date.now() + CODE_CLEANUP_INTERVAL_MS),
      });
    } else if (job.type === "report_export") {
      const { runReportExportJob } = await import("./report-export.server");
      await runReportExportJob(job);
    } else if (job.type === "delay_optimize") {
      const { refreshAutoDelay, ensureDelayOptimizeJob } = await import("./auto-delay.server");
      await refreshAutoDelay(job.shop_id);
      await ensureDelayOptimizeJob({
        shopId: job.shop_id,
        shopDomain: job.shop_domain,
        runAfter: new Date(Date.now() + 24 * 60 * 60 * 1000),
      });
    } else if (job.type === "billing_usage") {
      const { unauthenticated } = await import("../shopify.server");
      const { admin } = await unauthenticated.admin(job.shop_domain);
      const { reportVisitorUsage, ensureBillingUsageJob, BILLING_USAGE_INTERVAL_MS } =
        await import("./billing-usage.server");
      await reportVisitorUsage(admin, job.shop_domain);
      await ensureBillingUsageJob({
        shopId: job.shop_id,
        shopDomain: job.shop_domain,
        runAfter: new Date(Date.now() + BILLING_USAGE_INTERVAL_MS),
      });
    }

    if (job.type === "bootstrap" || job.type === "sync_shop") {
      try {
        const { unauthenticated } = await import("../shopify.server");
        const { admin } = await unauthenticated.admin(job.shop_domain);
        const { reportVisitorUsage } = await import("./billing-usage.server");
        await reportVisitorUsage(admin, job.shop_domain);
      } catch (error) {
        console.error("reportVisitorUsage after sync", error);
      }
    }

    await supabase
      .from("sync_jobs")
      .update({
        status: "done",
        finished_at: new Date().toISOString(),
        error: null,
      })
      .eq("id", job.id);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const retry = job.attempts < job.max_attempts;
    await supabase
      .from("sync_jobs")
      .update({
        status: retry ? "queued" : "error",
        error: message,
        run_after: new Date(Date.now() + Math.min(job.attempts, 6) * 30_000).toISOString(),
      })
      .eq("id", job.id);
    console.error("job failed", job.type, message);
  }
}

async function syncShopProfile(shopId: string, shopDomain: string) {
  const { unauthenticated } = await import("../shopify.server");
  const { admin, session } = await unauthenticated.admin(shopDomain);
  if (!session?.accessToken) return;

  const response = await admin.graphql(SHOP_QUERY);
  const json = await response.json();
  const shop = json.data?.shop;
  if (!shop) return;

  await supabase
    .from("shops")
    .update({
      shopify_shop_id: shop.id ?? null,
      name: shop.name ?? null,
      email: shop.email ?? null,
      currency_code: shop.currencyCode ?? "USD",
      iana_timezone: shop.ianaTimezone ?? "UTC",
      myshopify_domain: shop.myshopifyDomain ?? shopDomain,
      plan_name: shop.plan?.displayName ?? null,
      bootstrap_status: "ready",
    })
    .eq("id", shopId);
  clearShopCache();
}
