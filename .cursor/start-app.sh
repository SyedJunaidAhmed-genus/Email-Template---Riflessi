#!/usr/bin/env bash
set -euo pipefail

# Email Popup is a Shopify-embedded React Router (SSR) server backed by Supabase.
#
# Real credentials should be supplied through Cloud Agent Secrets; when present
# they are inherited here and take precedence. When they are absent we fall back
# to placeholders so the server still boots and serves the public marketing,
# privacy, and support pages. Admin/OAuth flows and database-backed pages require
# real SHOPIFY_* and SUPABASE_* values.
export NODE_ENV="${NODE_ENV:-production}"
export PORT="${PORT:-3000}"
export SHOPIFY_API_KEY="${SHOPIFY_API_KEY:-placeholder_api_key}"
export SHOPIFY_API_SECRET="${SHOPIFY_API_SECRET:-placeholder_secret}"
export SHOPIFY_APP_URL="${SHOPIFY_APP_URL:-http://localhost:3000}"
export SCOPES="${SCOPES:-read_themes}"
export SUPABASE_URL="${SUPABASE_URL:-https://placeholder.supabase.co}"
export SUPABASE_SERVICE_ROLE_KEY="${SUPABASE_SERVICE_ROLE_KEY:-placeholder_service_role_key}"

exec npm run start
