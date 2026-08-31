-- Claim one unused unique code for a subscriber (SPEC 13.3).

create or replace function claim_pool_code(
  p_shop_id uuid,
  p_reward_id uuid,
  p_subscriber_id uuid,
  p_campaign_id uuid default null
)
returns issued_codes
language plpgsql
as $$
declare
  claimed issued_codes;
begin
  select *
    into claimed
    from issued_codes
   where shop_id = p_shop_id
     and reward_id = p_reward_id
     and subscriber_id is null
   order by issued_at
     for update skip locked
   limit 1;

  if not found then
    return null;
  end if;

  update issued_codes
     set subscriber_id = p_subscriber_id,
         campaign_id = coalesce(p_campaign_id, campaign_id)
   where id = claimed.id
   returning * into claimed;

  return claimed;
end;
$$;
