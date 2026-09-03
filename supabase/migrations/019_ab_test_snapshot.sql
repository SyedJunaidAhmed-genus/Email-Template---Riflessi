-- Snapshot of variants in an A/B test so history still lists them after archive (SPEC 16.3).

alter table ab_tests
  add column if not exists variant_snapshot jsonb not null default '[]'::jsonb;
