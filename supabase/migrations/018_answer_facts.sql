-- Zero-party reports (SPEC 15.7). Question labels are denormalised on variants.
-- answer_facts gain question_key and attributed_revenue so reports never scan subscribers.

alter table variants
  add column if not exists answer_questions jsonb not null default '[]'::jsonb;

alter table answer_facts
  add column if not exists question_key text not null default '';

alter table answer_facts
  add column if not exists attributed_revenue numeric(14,2) not null default 0;

create or replace function bump_answer_facts(
  p_shop_id uuid,
  p_variant_id uuid,
  p_step_id text,
  p_answer_key text,
  p_date date,
  p_question_key text default '',
  p_count integer default 0,
  p_submits integer default 0,
  p_revenue numeric default 0
)
returns void
language plpgsql
as $$
begin
  insert into answer_facts (
    shop_id, variant_id, step_id, answer_key, report_date, question_key,
    count, submits, attributed_revenue
  )
  values (
    p_shop_id, p_variant_id, p_step_id, p_answer_key, p_date, p_question_key,
    p_count, p_submits, p_revenue
  )
  on conflict (shop_id, variant_id, step_id, answer_key, report_date)
  do update set
    question_key = case
      when excluded.question_key <> '' then excluded.question_key
      else answer_facts.question_key
    end,
    count = answer_facts.count + excluded.count,
    submits = answer_facts.submits + excluded.submits,
    attributed_revenue = answer_facts.attributed_revenue + excluded.attributed_revenue;
end;
$$;
