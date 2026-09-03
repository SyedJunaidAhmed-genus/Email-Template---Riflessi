alter table variants
  add column if not exists primary_game_id text;

create index if not exists variants_primary_game_idx
  on variants (shop_id, primary_game_id)
  where primary_game_id is not null;
