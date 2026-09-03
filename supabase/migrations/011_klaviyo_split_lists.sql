-- Split Klaviyo email and SMS lists (SPEC 14.2).

alter table klaviyo_accounts
  add column if not exists email_list_id text,
  add column if not exists email_list_name text,
  add column if not exists sms_list_id text,
  add column if not exists sms_list_name text;

update klaviyo_accounts
   set email_list_id = coalesce(email_list_id, list_id),
       email_list_name = coalesce(email_list_name, list_name)
 where list_id is not null;
