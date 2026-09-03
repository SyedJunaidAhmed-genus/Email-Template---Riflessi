-- Index for existingCode() lookups on (subscriber_id, reward_id).
create index if not exists issued_codes_subscriber_reward_idx
  on issued_codes (subscriber_id, reward_id, issued_at desc);
