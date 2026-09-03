-- Enable RLS on holdout_visitors (stores visitor_id and shopify_customer_id PII).
alter table holdout_visitors enable row level security;
