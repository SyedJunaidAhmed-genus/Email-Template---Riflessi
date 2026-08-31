-- bump_variant_facts: concurrent-safe increment of daily_variant_facts (SPEC 4.9).
-- Upserts the device-specific row and the device = 'all' row separately.
-- File is 009 because task 0.2 is migrations 002–009 plus this function.
-- Kill-switch migration 010 is a later task.

create or replace function bump_variant_facts(
  p_shop_id uuid,
  p_campaign_id uuid,
  p_variant_id uuid,
  p_date date,
  p_device text default 'all',
  p_impressions integer default 0,
  p_opens integer default 0,
  p_closes integer default 0,
  p_game_starts integer default 0,
  p_game_completes integer default 0,
  p_step_advances integer default 0,
  p_submits integer default 0,
  p_emails integer default 0,
  p_sms integer default 0,
  p_codes integer default 0
)
returns void
language plpgsql
as $$
begin
  insert into daily_variant_facts (
    shop_id, campaign_id, variant_id, report_date, device,
    impressions, opens, closes, game_starts, game_completes, step_advances,
    submits, emails_captured, sms_captured, codes_issued, updated_at
  )
  values (
    p_shop_id, p_campaign_id, p_variant_id, p_date, p_device,
    p_impressions, p_opens, p_closes, p_game_starts, p_game_completes, p_step_advances,
    p_submits, p_emails, p_sms, p_codes, now()
  )
  on conflict (shop_id, variant_id, report_date, device)
  do update set
    impressions = daily_variant_facts.impressions + excluded.impressions,
    opens = daily_variant_facts.opens + excluded.opens,
    closes = daily_variant_facts.closes + excluded.closes,
    game_starts = daily_variant_facts.game_starts + excluded.game_starts,
    game_completes = daily_variant_facts.game_completes + excluded.game_completes,
    step_advances = daily_variant_facts.step_advances + excluded.step_advances,
    submits = daily_variant_facts.submits + excluded.submits,
    emails_captured = daily_variant_facts.emails_captured + excluded.emails_captured,
    sms_captured = daily_variant_facts.sms_captured + excluded.sms_captured,
    codes_issued = daily_variant_facts.codes_issued + excluded.codes_issued,
    updated_at = now();

  if p_device is distinct from 'all' then
    insert into daily_variant_facts (
      shop_id, campaign_id, variant_id, report_date, device,
      impressions, opens, closes, game_starts, game_completes, step_advances,
      submits, emails_captured, sms_captured, codes_issued, updated_at
    )
    values (
      p_shop_id, p_campaign_id, p_variant_id, p_date, 'all',
      p_impressions, p_opens, p_closes, p_game_starts, p_game_completes, p_step_advances,
      p_submits, p_emails, p_sms, p_codes, now()
    )
    on conflict (shop_id, variant_id, report_date, device)
    do update set
      impressions = daily_variant_facts.impressions + excluded.impressions,
      opens = daily_variant_facts.opens + excluded.opens,
      closes = daily_variant_facts.closes + excluded.closes,
      game_starts = daily_variant_facts.game_starts + excluded.game_starts,
      game_completes = daily_variant_facts.game_completes + excluded.game_completes,
      step_advances = daily_variant_facts.step_advances + excluded.step_advances,
      submits = daily_variant_facts.submits + excluded.submits,
      emails_captured = daily_variant_facts.emails_captured + excluded.emails_captured,
      sms_captured = daily_variant_facts.sms_captured + excluded.sms_captured,
      codes_issued = daily_variant_facts.codes_issued + excluded.codes_issued,
      updated_at = now();
  end if;
end;
$$;
