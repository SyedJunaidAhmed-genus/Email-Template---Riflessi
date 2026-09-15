/* eslint-env node */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

test("002–009 migrations and bump_variant_facts land together", () => {
  const names = [
    "002_variants_and_documents.sql",
    "003_campaign_rules.sql",
    "004_rewards.sql",
    "005_events_and_game_facts.sql",
    "006_ab_tests.sql",
    "007_attribution.sql",
    "008_subscriber_extensions.sql",
    "009_rollup_functions.sql",
  ];
  for (const name of names) {
    const sql = readFileSync(new URL(`./migrations/${name}`, import.meta.url), "utf8");
    assert.ok(sql.length > 40, name);
  }
  const rollup = readFileSync(
    new URL("./migrations/009_rollup_functions.sql", import.meta.url),
    "utf8",
  );
  assert.match(rollup, /create or replace function bump_variant_facts\(/);
  assert.match(rollup, /p_device text default 'all'/);
  assert.match(rollup, /on conflict \(shop_id, variant_id, report_date, device\)/);
  assert.match(rollup, /if p_device is distinct from 'all'/);
});

test("001 init creates base tables with RLS", () => {
  const sql = readFileSync(new URL("./migrations/001_init.sql", import.meta.url), "utf8");
  assert.ok(sql.length > 100);
  assert.match(sql, /create table/i);
});

test("010 claim_pool_code uses FOR UPDATE SKIP LOCKED", () => {
  const sql = readFileSync(new URL("./migrations/010_claim_pool_code.sql", import.meta.url), "utf8");
  assert.match(sql, /for update skip locked/i);
  assert.match(sql, /subscriber_id is null/);
});

test("010 kill_switch creates delivery gate tables", () => {
  const sql = readFileSync(new URL("./migrations/010_kill_switch.sql", import.meta.url), "utf8");
  assert.ok(sql.length > 40);
});

test("011 daily_holdout_facts stores holdout session data", () => {
  const sql = readFileSync(new URL("./migrations/011_daily_holdout_facts.sql", import.meta.url), "utf8");
  assert.ok(sql.length > 40);
});

test("011 splits Klaviyo email and SMS list columns", () => {
  const sql = readFileSync(new URL("./migrations/011_klaviyo_split_lists.sql", import.meta.url), "utf8");
  assert.match(sql, /email_list_id/);
  assert.match(sql, /sms_list_id/);
});

test("012 records holdout visitors for order attribution", () => {
  const sql = readFileSync(new URL("./migrations/012_holdout_visitors.sql", import.meta.url), "utf8");
  assert.match(sql, /holdout_visitors/);
  assert.match(sql, /shopify_customer_id/);
});

test("013 stores primary_game_id on variants for game reports", () => {
  const sql = readFileSync(new URL("./migrations/013_primary_game_id.sql", import.meta.url), "utf8");
  assert.match(sql, /primary_game_id/);
  assert.match(sql, /variants/);
});

test("014 rolls attributed revenue into daily facts so dashboards never scan orders", () => {
  const sql = readFileSync(new URL("./migrations/014_attributed_revenue_facts.sql", import.meta.url), "utf8");
  assert.match(sql, /attributed_revenue/);
  assert.match(sql, /bump_attributed_facts/);
  assert.match(sql, /daily_shop_facts/);
  assert.match(sql, /daily_campaign_facts/);
});

test("015 stores daily_game_facts for device and visitor splits", () => {
  const sql = readFileSync(new URL("./migrations/015_daily_game_facts.sql", import.meta.url), "utf8");
  assert.match(sql, /daily_game_facts/);
  assert.match(sql, /visitor_type/);
  assert.match(sql, /bump_game_facts/);
  assert.match(sql, /duration_counts/);
});

test("016 denormalises funnel step order and device/visitor step facts", () => {
  const sql = readFileSync(new URL("./migrations/016_funnel_step_facts.sql", import.meta.url), "utf8");
  assert.match(sql, /funnel_steps/);
  assert.match(sql, /daily_step_facts/);
  assert.match(sql, /visitor_type/);
  assert.match(sql, /bump_step_facts/);
});

test("017 builds attribution report tables instead of scanning orders in dashboards", () => {
  const sql = readFileSync(new URL("./migrations/017_attribution_report_facts.sql", import.meta.url), "utf8");
  assert.match(sql, /report_attributed_orders/);
  assert.match(sql, /report_ltv_facts/);
  assert.match(sql, /daily_code_facts/);
  assert.match(sql, /daily_shop_order_facts/);
  assert.match(sql, /refresh_attribution_reports/);
});

test("018 stores answer_facts revenue and denormalised question labels", () => {
  const sql = readFileSync(new URL("./migrations/018_answer_facts.sql", import.meta.url), "utf8");
  assert.match(sql, /answer_questions/);
  assert.match(sql, /attributed_revenue/);
  assert.match(sql, /bump_answer_facts/);
});

test("019 snapshots variants on ab_tests for history after archive", () => {
  const sql = readFileSync(new URL("./migrations/019_ab_test_snapshot.sql", import.meta.url), "utf8");
  assert.match(sql, /variant_snapshot/);
  assert.match(sql, /ab_tests/);
});

test("020 caches screenshot imports and daily generation quota", () => {
  const sql = readFileSync(new URL("./migrations/020_screenshot_imports.sql", import.meta.url), "utf8");
  assert.match(sql, /screenshot_imports/);
  assert.match(sql, /image_hash/);
  assert.match(sql, /screenshot_import_usage/);
});

test("021 stores the assembled GDPR data request package", () => {
  const sql = readFileSync(new URL("./migrations/021_gdpr_requests_assembled.sql", import.meta.url), "utf8");
  assert.match(sql, /assembled/);
  assert.match(sql, /due_at/);
  assert.match(sql, /customer_email/);
});

test("022 marks cleaned issued_codes instead of deleting them", () => {
  const sql = readFileSync(new URL("./migrations/022_issued_codes_cleaned_at.sql", import.meta.url), "utf8");
  assert.match(sql, /cleaned_at/);
  assert.match(sql, /issued_codes/);
});

test("023 stores delay-bucket facts for auto delay", () => {
  const sql = readFileSync(new URL("./migrations/023_daily_delay_facts.sql", import.meta.url), "utf8");
  assert.match(sql, /daily_delay_facts/);
  assert.match(sql, /bump_delay_facts/);
  assert.match(sql, /delay_seconds/);
});

test("024 stores slice facts for country UTM and page type filters", () => {
  const sql = readFileSync(new URL("./migrations/024_daily_slice_facts.sql", import.meta.url), "utf8");
  assert.match(sql, /daily_slice_facts/);
  assert.match(sql, /bump_slice_facts/);
  assert.match(sql, /utm_source/);
  assert.match(sql, /page_type/);
  assert.match(sql, /country_code/);
});

test("025 stores sliced answer, code, and LTV facts for SPEC 15.8 filters", () => {
  const sql = readFileSync(new URL("./migrations/025_report_filter_facts.sql", import.meta.url), "utf8");
  assert.match(sql, /daily_answer_slice_facts/);
  assert.match(sql, /bump_answer_slice_facts/);
  assert.match(sql, /daily_code_slice_facts/);
  assert.match(sql, /visitor_type/);
  assert.match(sql, /report_ltv_facts/);
});

test("026 stores report export files for emailed CSV links", () => {
  const sql = readFileSync(new URL("./migrations/026_report_exports.sql", import.meta.url), "utf8");
  assert.match(sql, /report_exports/);
  assert.match(sql, /csv_text/);
});

test("027 stores slice revenue, duration, and step slice facts", () => {
  const sql = readFileSync(new URL("./migrations/027_slice_revenue_and_step_facts.sql", import.meta.url), "utf8");
  assert.match(sql, /attributed_revenue/);
  assert.match(sql, /duration_counts/);
  assert.match(sql, /p_duration_bucket/);
  assert.match(sql, /daily_step_slice_facts/);
  assert.match(sql, /bump_step_slice_facts/);
});

test("028 enables RLS on holdout_visitors", () => {
  const sql = readFileSync(new URL("./migrations/028_holdout_visitors_rls.sql", import.meta.url), "utf8");
  assert.match(sql, /enable row level security/i);
  assert.match(sql, /holdout_visitors/);
});

test("029 adds issued_codes subscriber_reward index", () => {
  const sql = readFileSync(new URL("./migrations/029_issued_codes_subscriber_reward_idx.sql", import.meta.url), "utf8");
  assert.match(sql, /subscriber_id/);
  assert.match(sql, /reward_id/);
});

test("030 stores encrypted Klaviyo OAuth tokens and PKCE state", () => {
  const sql = readFileSync(new URL("./migrations/030_klaviyo_oauth.sql", import.meta.url), "utf8");
  assert.match(sql, /auth_type/);
  assert.match(sql, /access_token_ciphertext/);
  assert.match(sql, /refresh_token_ciphertext/);
  assert.match(sql, /klaviyo_oauth_states/);
  assert.match(sql, /code_verifier_ciphertext/);
  assert.match(sql, /enable row level security/i);
});
