/// <reference types="vite/client" />
/// <reference types="@react-router/node" />

interface ImportMetaEnv {
  readonly SHOPIFY_API_KEY: string;
  readonly SHOPIFY_API_SECRET: string;
  readonly SHOPIFY_APP_URL: string;
  readonly SCOPES: string;
  readonly SUPABASE_URL: string;
  readonly SUPABASE_SERVICE_ROLE_KEY: string;
  readonly DATABASE_URL: string;
  readonly ENCRYPTION_KEY: string;
  readonly EDITOR_TOKEN_SECRET: string;
  readonly KLAVIYO_CLIENT_ID?: string;
  readonly KLAVIYO_CLIENT_SECRET?: string;
  readonly KLAVIYO_REDIRECT_URI?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
