## 0. How to use this document

This document is the single source of truth for building the Email Popup app. It is written to be executed by AI coding agents working in the existing repository, supervised by two human developers.

### 0.1 Ground rules for every agent

1. **Read Section 1 before writing any code.** It is an audit of what already exists in the repository. A large amount of infrastructure is already built and working. Do not rebuild it. Do not "improve" it without being asked.
2. **Never break the storefront.** Any change to `extensions/popup-embed/` runs on live merchant stores. A JavaScript error there breaks somebody's shop. Every storefront change must be wrapped in try/catch and must fail silently.
3. **One task, one pull request.** Each numbered task in Section 22 is one PR. Do not bundle. Do not refactor unrelated files in the same PR.
4. **The popup document schema (Section 5) is the keystone.** Everything — editor, renderer, games, templates, import — depends on it. Do not change it without updating every consumer listed in Section 5.9.
5. **Types are not optional.** This is a TypeScript codebase with `typecheck` in the scripts. `npm run typecheck` must pass before any PR is opened. `npm run lint` must pass.
6. **Use the Shopify Dev MCP server.** The repository already has `.mcp.json` configured with `@shopify/dev-mcp`. Use it to look up Admin API schemas, Polaris web component names, and app extension rules rather than guessing. Guessing at Shopify APIs is the single most common cause of wasted agent time.
7. **When a spec here conflicts with what is in the repository, the repository wins on *structure* and this document wins on *intent*.** If the two cannot be reconciled, stop and ask.
8. **Do not invent visual design.** Section 10 is the complete design system for the editor: colours, type, spacing, shape, motion, components and states. Every value there is contrast-verified. Do not add a colour, a radius, a font or an animation that is not in it. Inside the Shopify admin, use Polaris as-is and do not restyle it.
9. **Do not invent product decisions.** If something is not specified here, it is either in Section 23 (deliberately deferred) or it is a question for the human developers. Do not fill gaps with your own product design.

### 0.2 Definition of done, for every task

A task is done when all of the following are true:

- `npm run typecheck` passes
- `npm run lint` passes
- The feature works in a real Shopify development store, tested manually
- Anything touching the storefront has been tested on **at least three different Shopify themes**, including Dawn
- Anything touching the storefront has been tested on a real mobile device, not just a desktop browser resized
- New database columns or tables have a migration file in `supabase/migrations/`
- The acceptance criteria listed with that task are demonstrably met

### 0.3 What this product is

A Shopify app that shows email and SMS capture popups on a merchant's storefront. It differentiates from competitors (principally Alia and Klaviyo's built-in forms) on three axes:

1. **A larger library of games** used as the engagement mechanic before the email field. We ship the market leader's five, matched feature for feature, plus two they do not have — then add more on a steady cadence.
2. **Deeper analytics**, including per-game performance comparison and a permanent holdout group that measures true incremental lift rather than attribution.
3. **A faster path from design to live popup**, including generating a popup from an uploaded screenshot or design image.

### 0.4 Vocabulary

Use these words consistently in code, database columns, UI copy and commit messages.

| Term | Meaning |
|---|---|
| **Shop** | One Shopify merchant store. Tenant boundary. Every table is keyed by `shop_id`. |
| **Campaign** | A named popup experience the merchant configures and publishes. Container for variants. |
| **Variant** | One version of a campaign's popup. A campaign with two variants is an A/B test. |
| **Step** | One screen inside a variant. A variant is an ordered list of steps. |
| **Element** | One node in a step's layout tree — container, text, image, button, input, game. |
| **Game** | An interactive engagement element (wheel, scratch card, etc.) that occupies a step. |
| **Skeleton** | A template's structure — its steps, elements and logic. Six of them. |
| **Skin** | A template's visual treatment — imagery, colour mapping, layout variant. Skeleton × skin = template. |
| **Reward** | What the visitor receives — a discount code, free shipping, or a plain message. |
| **Trigger** | The condition that causes a popup to appear. |
| **Holdout** | The slice of traffic that is deliberately never shown a popup, used to measure lift. |
| **Capture** | A successful submission of contact details. |
| **Subscriber** | A person whose contact details we captured. |

---
## 1. What already exists — repository audit

This section is an accurate inventory of the repository as supplied. **Read it fully before starting.** Roughly 30% of the v1 product is already built.

### 1.1 Stack as built

| Layer | Technology |
|---|---|
| Framework | **React Router 7** (`react-router` 7.12, `@react-router/dev`, file-system routes via `flatRoutes()`) |
| Shopify glue | `@shopify/shopify-app-react-router` v2, `@shopify/shopify-api` v14, `@shopify/app-bridge-react` v4 |
| UI | **Polaris web components** (`s-stack`, `s-select`, `s-date-field`, `s-option`) — not the Polaris React package |
| Database | **Supabase Postgres**, accessed with `@supabase/supabase-js` using the **service role key**. No ORM. |
| Runtime | Node 24 LTS (24.21.0+), Vite 7, TypeScript 5.9 |
| Hosting | Heroku — `https://email-popup-05fef488e648.herokuapp.com` (Procfile + Dockerfile both present) |
| Storefront | Shopify **theme app embed** extension, handle `popup-embed`, target `body` |
| Admin API version | `2026-10` |
| Tooling | ESLint 8, Prettier 3, GraphQL codegen, Shopify CLI 3.92, Shopify Dev MCP in `.mcp.json` |

### 1.2 Stack decision — IMPORTANT CORRECTION

The build was originally scoped as **Next.js + Prisma**. The repository is **React Router 7 + Supabase client**. 

**Decision: keep the existing stack. Do not migrate to Next.js or Prisma.**

Reasons:

- Working Shopify OAuth, session storage, billing, App Bridge, GDPR webhooks, app proxy authentication and a theme app extension already exist. A migration throws all of it away and re-earns nothing.
- `@shopify/shopify-app-react-router` is Shopify's own current template. It is the best-supported path.
- The Supabase schema already contains carefully designed aggregate tables and Postgres functions (`bump_campaign_facts`, `claim_sync_jobs`, `claim_klaviyo_subscribers`) with correct concurrency handling. Prisma would not improve these and would make them harder to express.
- Migration is substantial work with zero user-visible benefit.

Agents must therefore write **React Router route modules** (`loader` / `action` exports), not Next.js route handlers, and **Supabase queries**, not Prisma calls.

Where this document says "Postgres" it means the Supabase Postgres instance. Where it says "migration" it means a numbered `.sql` file in `supabase/migrations/`.

### 1.3 Files that exist and what they do

#### Application shell

| File | Purpose | Change in v1? |
|---|---|---|
| `app/root.tsx` | Root document | No |
| `app/entry.server.tsx` | SSR entry | No |
| `app/routes.ts` | `flatRoutes()` — file-based routing | No |
| `app/shopify.server.ts` | Shopify app config, `authenticate` export | Yes — add scopes |
| `app/db.server.ts` | Supabase client (service role) | No |
| `app/routes/app.tsx` | Embedded app shell, `NavMenu`, billing gate | Yes — nav items |
| `app/components/ui.tsx` | Shared Polaris web component helpers, `DateRangeBar` | Yes — extend |
| `app/components/AppEmbedDeepLink.tsx` | Deep link to enable theme embed | No |

#### Routes present today

| Route | Purpose |
|---|---|
| `app._index.tsx` | Dashboard |
| `app.campaigns._index.tsx` | Campaign list |
| `app.campaigns.$id.tsx` | Campaign edit (simple form, not an editor) |
| `app.subscribers._index.tsx` | Subscriber list |
| `app.integrations.tsx` | Klaviyo connect |
| `app.settings.tsx` | Shop settings |
| `app.billing.tsx` | Plan selection |
| `auth.$.tsx`, `auth.login/` | OAuth |
| `apps.proxy.campaigns.tsx` | Storefront: fetch published campaigns |
| `apps.proxy.capture.tsx` | Storefront: submit contact details |
| `apps.proxy.track.tsx` | Storefront: record an analytics event |
| `webhooks.app.uninstalled.tsx` | Cleanup |
| `webhooks.app.scopes_update.tsx` | Scope change |
| `webhooks.app.subscriptions_update.tsx` | Billing change |
| `webhooks.customers.data_request.tsx` | GDPR |
| `webhooks.customers.redact.tsx` | GDPR |
| `webhooks.shop.redact.tsx` | GDPR |
| `_index/route.tsx` | Marketing landing |
| `privacy.tsx`, `support.tsx` | Legal pages |

#### Server libraries

| File | What it provides |
|---|---|
| `lib/shop.server.ts` | `getShopByDomain` and shop record loading |
| `lib/require-shop.server.ts` | Auth guard used by admin routes |
| `lib/proxy.server.ts` | `authenticateStorefrontProxy` — validates the app proxy signature, resolves shop |
| `lib/campaigns.server.ts` | Campaign and template CRUD, `mergeConfig` defaulting |
| `lib/subscribers.server.ts` | `captureSubscriber`, dedupe, `normalizeEmail`, `normalizePhone`, GDPR redact |
| `lib/analytics.server.ts` | `bumpFacts`, `loadShopFacts`, `loadCampaignFacts` |
| `lib/klaviyo.server.ts` | Klaviyo REST client, list fetch, bulk subscription job |
| `lib/jobs.server.ts` | Background job queue enqueue/drain |
| `lib/billing.server.ts`, `billing-history.server.ts` | Shopify managed billing |
| `lib/webhooks.server.ts` | Webhook idempotency |
| `lib/theme-embed.server.ts`, `theme-urls.ts` | Detect and deep-link the theme app embed |
| `lib/session-storage.server.ts` | Supabase-backed Shopify session store |
| `lib/dates.ts` | `shopDate`, `DATE_PRESETS` |
| `lib/types.ts` | `CampaignConfig`, `ShopRecord`, etc. |

#### Storefront extension

`extensions/popup-embed/`:

- `blocks/popup-embed.liquid` — injects `#email-popup-root`, sets `window.__EMAIL_POPUP_SHOP__` and `window.__EMAIL_POPUP_PROXY__ = "/apps/capture"`, loads `popup.js` with `defer`
- `assets/popup.js` — 248 lines of vanilla JS. Fetches campaigns, arms one trigger, renders a single-step popup with hand-built DOM and an inline `<style>` block, posts to capture and track.
- `shopify.extension.toml` — type `theme`, api_version `2026-10`

### 1.4 Database schema that exists

Tables: `shopify_sessions`, `shops`, `templates`, `campaigns`, `subscribers`, `daily_campaign_facts`, `daily_shop_facts`, `klaviyo_accounts`, `sync_jobs`, `billing_history`, `webhook_events`, `gdpr_requests`.

Postgres functions: `set_updated_at()`, `bump_campaign_facts()`, `claim_sync_jobs()`, `claim_klaviyo_subscribers()`.

The design principles baked into this schema are correct and must be preserved:

- Every fact table is keyed by `shop_id` first, giving tenant isolation and a useful index prefix.
- **Dashboards never scan `subscribers` or raw events.** They read `daily_campaign_facts` / `daily_shop_facts`.
- Impressions are incremented atomically via `bump_campaign_facts()`. There is no row per pageview. Keep it that way — a row per impression would be billions of rows.
- Queue draining uses `FOR UPDATE SKIP LOCKED` so multiple workers are safe.
- RLS is enabled on every table with no anon policies. The service role bypasses RLS. Anonymous clients therefore have no access at all.

### 1.5 Billing that exists

`app/constants/billing.ts`: Starter $29 / Growth $79 / Unlimited $149 monthly, with annual variants at a 20% discount. Shopify managed billing, `app_subscriptions/update` webhook wired, `billing_history` table populated.

`shops.billing_plan_name` gates the storefront: `apps.proxy.capture` returns HTTP 402 and `apps.proxy.campaigns` returns an empty array when it is null.

### 1.6 Gaps — everything in this document that does not yet exist

| Missing | Section that specifies it |
|---|---|
| Popup document schema (steps, elements, tokens) | 5 |
| Multi-step popups | 5, 9 |
| Variants and A/B testing | 15 |
| Holdout measurement | 15 |
| Any game whatsoever | 8 |
| Visual editor | 9 |
| Design token system | 5.4, 9.4 |
| Real discount code generation | 12 |
| Shopify customer / order tagging | 13.1 |
| Order attribution | 14.6 |
| Per-game analytics | 14.4 |
| Screenshot-to-popup import | 16 |
| Targeting rules | 11.3 |
| More than one campaign shown at a time | 6 |
| Frequency capping across campaigns | 11.4 |
| Consent/TCPA compliance gate | 18.3 |
| Klaviyo split email/SMS lists | 13.2 |
| Non-embedded editor surface | 17 |

### 1.7 Defects in existing code that must be fixed early

These are real bugs. Fix them in Phase 0, before building on top.

**D1 — Klaviyo API key is stored in plaintext.** `klaviyo.server.ts` writes `input.apiKey.trim()` into a column named `api_key_ciphertext`. The name promises encryption that does not happen. Encrypt at rest with AES-256-GCM using a key from `ENCRYPTION_KEY` env var. Never log the key. Never return it to the client.

**D2 — Only the first campaign is ever shown.** `popup.js` does `arm(campaigns[0])`. There is no selection logic, no priority, no targeting. Replaced by Section 6.4.

**D3 — Impressions are tracked before the popup is shown.** `arm()` calls `track("impression")` immediately after passing the frequency check, before the trigger fires. This overcounts impressions for every visitor who leaves before the delay elapses, which deflates every conversion rate in the product. Impressions must be recorded when the popup actually becomes visible.

**D4 — `unique` is tracked on every page load.** Same call site. `unique_visitors` is currently meaningless. Implement per Section 15.2.

**D5 — SMS consent is inferred, not collected.** `popup.js` sends `smsConsent: Boolean(fd.get("phone"))`. Typing a phone number is not consent. This is a legal problem, not a bug. See Section 19.3.

**D6 — `discountCode` is a static string in config.** Every visitor receives the same hard-coded code. See Section 13.

**D7 — Duplicate submissions return `created: false` and silently succeed with no discount code path.** A returning visitor gets the campaign's static code again. Acceptable now; revisit with Section 13.4.

**D8 — Frequency capping is per campaign only, keyed on `localStorage`.** No cross-campaign cap, and it silently fails in private browsing. See Section 12.4.

**D9 — `authenticateStorefrontProxy` has dead code.** The `billing_plan_name == null` branch does nothing but contains a comment implying it does. Remove or implement.

**D10 — No rate limiting on `/apps/proxy/capture`.** The endpoint writes to the database on unauthenticated public input. Add per-IP and per-shop rate limits. See Section 19.5.

---
## 2. Architecture decisions

These are settled. Do not relitigate them in code review.

### 2.1 Embedding: hybrid

The app config currently has `embedded = true`. Keep that, and split the surfaces:

| Surface | Where it runs | Why |
|---|---|---|
| Dashboard, analytics, campaign list, subscribers, settings, billing, integrations | **Embedded** in Shopify admin, Polaris web components | This is where merchants live. Familiar, fast, no extra login. |
| **Popup editor** | **Full-screen own-window**, opened from the embedded app | The editor needs the full viewport, its own design system, drag interactions and keyboard shortcuts. Fighting App Bridge and Polaris for this is a large and avoidable cost. |

Implementation: the editor is a route in the same application (`/editor/:variantId`), authenticated by a short-lived signed token, opened via `window.open()` from the embedded admin. It is not a separate app or repository.

Rationale: Alia does exactly this in reverse — their entire app is a standalone React app rendered in an iframe. The hybrid gives you Shopify-native analytics (which merchants trust and which qualifies for Built for Shopify later) plus an unconstrained editor (which is where the build time actually goes).

**Non-embedded caveat:** apps that open in a new tab cannot achieve Built for Shopify status because they cannot meet the Core Web Vitals criteria. Keeping the analytics surfaces embedded preserves that path.

### 2.2 Editor authentication

The editor window is opened outside the Shopify admin iframe, so App Bridge session tokens are not available. Use this flow:

1. Embedded admin route `app.campaigns.$id.tsx` has an action `openEditor` that mints a JWT with `{ shopId, variantId, userId, exp: now + 15 minutes }`, signed with `EDITOR_TOKEN_SECRET`.
2. It returns a URL `/editor/:variantId?t=<jwt>`.
3. The client calls `window.open(url, "_blank")`.
4. The `/editor` loader verifies the JWT, then sets an `HttpOnly`, `Secure`, `SameSite=Lax` session cookie scoped to `/editor` with an 8-hour lifetime.
5. All editor API calls use that cookie. The JWT is single-use — store its `jti` in a short-TTL table or cache and reject reuse.

Never accept `shop` as a plain query parameter for editor authorisation.

### 2.3 Rendering: one renderer, two hosts

There is exactly **one** rendering implementation for a popup document, compiled into two bundles from the same source:

- `packages/renderer/` — pure TypeScript, no framework, no dependencies. Takes a popup document JSON plus a theme, returns DOM.
- `extensions/popup-embed/assets/popup.js` — storefront bundle. Imports the renderer.
- The editor canvas — imports the same renderer and adds selection, hover and drag affordances on top.

**This is non-negotiable.** Two renderers guarantee that the editor preview and the live popup drift apart, and merchants will report it as a bug forever.

### 2.4 Storefront performance budget

The storefront script runs on customers' stores. It is bound by these limits, enforced in CI:

| Metric | Limit |
|---|---|
| `popup.js` gzipped, core bundle | **≤ 22 KB** |
| Each game chunk, gzipped, loaded on demand | **≤ 18 KB** |
| Blocking time on main thread before first paint of the host page | **0 ms** — script is `defer`, all work after `DOMContentLoaded` |
| Requests before a popup is eligible | **1** (the campaigns fetch) |
| Layout shift caused by the app | **0** — popup is `position: fixed`, never inserted into page flow |
| Third-party requests | **0** — no analytics SDKs, no font CDNs, no image CDNs other than ours |

Games are **code-split and lazy-loaded**. A store running the email-only template must never download the Plinko physics code.

### 2.5 Data flow

```
Storefront (customer browser)
  │
  │ 1. GET  /apps/capture/campaigns?shop=...      → eligible campaigns + variant assignment
  │ 2. POST /apps/capture/track                   → impression / open / game_start / game_complete / close
  │ 3. POST /apps/capture/capture                 → contact details, returns reward
  ▼
App proxy routes (React Router actions, HMAC-verified by Shopify)
  ▼
Supabase Postgres
  ├── subscribers            (system of record for contacts)
  ├── daily_*_facts          (pre-aggregated counters)
  └── sync_jobs              (queue)
        ▼
   Background drain
        ├── Klaviyo profile subscription bulk job
        ├── Shopify customer tag mutation
        └── Discount code generation
```

### 2.6 Contacts: we are the system of record

We store every captured email, phone number and quiz answer in our own `subscribers` table, then sync outward to Klaviyo. We do not pass through and forget.

Consequences that must be honoured:

- We are a data controller for that data. GDPR/CCPA obligations are ours, not just Shopify's.
- The existing GDPR webhooks must actually delete data (`redactSubscriberByEmail` already does; extend it to related tables).
- Every table holding personal data needs a documented retention policy (Section 19.6).
- Merchants must be able to export and delete their own subscriber data.

The reason we do this: per-game performance, quiz answer reports, lifetime value, attribution and the holdout comparison are all impossible if the data lives only in Klaviyo.

---

## 3. Product model

### 3.1 Object hierarchy

```
Shop
 ├── Theme (design tokens)              one per shop
 ├── Integration bindings               Shopify, Klaviyo
 ├── Rewards                            discount definitions, reusable
 └── Campaigns                          many
      ├── Targeting rules               who sees it
      ├── Triggers                      when it appears
      ├── Frequency rules               how often
      └── Variants                      1 = plain, 2+ = A/B test
           └── Steps                    ordered
                └── Elements            tree
```

### 3.2 Why variants exist

A campaign is what the merchant thinks about ("our welcome offer"). A variant is what a visitor actually sees. Splitting them is what makes A/B testing possible without the merchant duplicating campaigns and managing them by hand.

A campaign always has at least one variant. Creating a second variant automatically starts an A/B test. Picking a winner archives the loser and leaves the winner as the sole variant.

### 3.3 Why steps exist

Real popups are multi-screen. The reference flow observed in production is:

```
Floating button → 1 Game → 2 Quiz → 3 Email → 4 Phone → 5 Confirmation
```

Phone capture is a **separate step after** email specifically so that a visitor who abandons at the phone step still leaves you their email. Preserve this ordering in the default templates.

Steps share a **template shell** — the frame, logo, close button and background that stay constant — plus **step content** that changes. This is how one popup keeps a consistent frame across five screens. See Section 5.3.

### 3.4 Step types

| Type | Purpose |
|---|---|
| `floating_button` | The persistent re-open affordance after a visitor dismisses the popup |
| `game` | Hosts one game element |
| `question` | Multiple-choice question, produces zero-party data |
| `capture_email` | Email field |
| `capture_phone` | Phone field with country selector and consent |
| `reward` | Reveals the discount code |
| `message` | Plain content, e.g. "check your email" |
| `custom` | Free-form, built from elements only |

---
## 4. Database — new schema

All DDL below goes into new numbered migrations under `supabase/migrations/`. Do not edit `001_init.sql`. Keep `supabase/schema.sql` updated as the cumulative reference.

Every new table follows the existing conventions: `uuid` primary keys with `gen_random_uuid()`, `shop_id` first in every composite index, `created_at`/`updated_at` with the `set_updated_at()` trigger, and RLS enabled with no anon policies.

### 4.1 `002_variants_and_documents.sql`

```sql
-- Shop-level design tokens
create table if not exists shop_themes (
  shop_id uuid primary key references shops(id) on delete cascade,
  tokens jsonb not null default '{}'::jsonb,
  imported_from_storefront_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger shop_themes_updated_at before update on shop_themes
  for each row execute function set_updated_at();

-- Variants: one campaign has 1..n
create table if not exists variants (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references shops(id) on delete cascade,
  campaign_id uuid not null references campaigns(id) on delete cascade,
  name text not null,
  document jsonb not null default '{}'::jsonb,   -- the popup document, Section 5
  traffic_weight integer not null default 100
    check (traffic_weight between 0 and 100),
  status text not null default 'active'
    check (status in ('active', 'paused', 'archived')),
  is_control boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists variants_campaign_idx
  on variants (shop_id, campaign_id, status);
create trigger variants_updated_at before update on variants
  for each row execute function set_updated_at();

-- Autosave history so the editor can undo across sessions
create table if not exists variant_revisions (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references shops(id) on delete cascade,
  variant_id uuid not null references variants(id) on delete cascade,
  document jsonb not null,
  label text,
  created_by text,
  created_at timestamptz not null default now()
);
create index if not exists variant_revisions_variant_idx
  on variant_revisions (variant_id, created_at desc);
```

Retain at most 50 revisions per variant. Prune on write.

### 4.2 `003_campaign_rules.sql`

```sql
-- Triggers, targeting and frequency move out of campaigns.config into typed columns
alter table campaigns
  add column if not exists priority integer not null default 0,
  add column if not exists triggers jsonb not null default '[]'::jsonb,
  add column if not exists targeting jsonb not null default '{}'::jsonb,
  add column if not exists frequency jsonb not null default
    '{"reshowAfterCloseDays": 5, "suppressIfAnyPopupSeenDays": 1}'::jsonb,
  add column if not exists holdout_percent numeric(5,2) not null default 5.00
    check (holdout_percent >= 0 and holdout_percent <= 50),
  add column if not exists archived_at timestamptz;

create index if not exists campaigns_shop_priority_idx
  on campaigns (shop_id, priority desc, published_at desc)
  where status = 'published';
```

### 4.3 `004_rewards.sql`

```sql
create table if not exists rewards (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references shops(id) on delete cascade,
  name text not null,
  kind text not null
    check (kind in ('percentage', 'fixed_amount', 'free_shipping', 'message_only')),
  value numeric(12,2),                       -- 10 = 10% or 10.00 currency units
  currency_code text,
  code_mode text not null default 'unique'
    check (code_mode in ('unique', 'shared')),
  shared_code text,                          -- used when code_mode = 'shared'
  code_prefix text not null default 'WELCOME',
  minimum_subtotal numeric(12,2),
  applies_to jsonb not null default '{"scope":"all"}'::jsonb,
  expires_after_hours integer,               -- null = never
  usage_limit integer default 1,
  combines_with jsonb not null default
    '{"orderDiscounts":false,"productDiscounts":false,"shippingDiscounts":true}'::jsonb,
  shopify_price_rule_id text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists rewards_shop_idx on rewards (shop_id, is_active);
create trigger rewards_updated_at before update on rewards
  for each row execute function set_updated_at();

-- Every code we hand out, so we can attribute orders back
create table if not exists issued_codes (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references shops(id) on delete cascade,
  reward_id uuid not null references rewards(id) on delete cascade,
  subscriber_id uuid references subscribers(id) on delete set null,
  campaign_id uuid references campaigns(id) on delete set null,
  variant_id uuid references variants(id) on delete set null,
  code text not null,
  shopify_discount_id text,
  issued_at timestamptz not null default now(),
  redeemed_at timestamptz,
  redeemed_order_id text,
  redeemed_order_total numeric(14,2),
  expires_at timestamptz
);
create unique index if not exists issued_codes_shop_code_uidx
  on issued_codes (shop_id, code);
create index if not exists issued_codes_subscriber_idx
  on issued_codes (shop_id, subscriber_id);
create index if not exists issued_codes_unredeemed_idx
  on issued_codes (shop_id, issued_at desc) where redeemed_at is null;
```

### 4.4 `005_events_and_game_facts.sql`

```sql
-- Per-game, per-variant daily rollup. Never a row per event.
create table if not exists daily_variant_facts (
  shop_id uuid not null references shops(id) on delete cascade,
  campaign_id uuid not null references campaigns(id) on delete cascade,
  variant_id uuid not null references variants(id) on delete cascade,
  report_date date not null,
  device text not null default 'all' check (device in ('all','mobile','desktop','tablet')),
  impressions integer not null default 0,
  opens integer not null default 0,
  closes integer not null default 0,
  game_starts integer not null default 0,
  game_completes integer not null default 0,
  step_advances integer not null default 0,
  submits integer not null default 0,
  emails_captured integer not null default 0,
  sms_captured integer not null default 0,
  codes_issued integer not null default 0,
  updated_at timestamptz not null default now(),
  primary key (shop_id, variant_id, report_date, device)
);
create index if not exists daily_variant_facts_campaign_idx
  on daily_variant_facts (shop_id, campaign_id, report_date desc);

-- Per-step funnel: where visitors drop out
create table if not exists daily_step_facts (
  shop_id uuid not null references shops(id) on delete cascade,
  variant_id uuid not null references variants(id) on delete cascade,
  step_id text not null,
  report_date date not null,
  views integer not null default 0,
  advances integer not null default 0,
  exits integer not null default 0,
  updated_at timestamptz not null default now(),
  primary key (shop_id, variant_id, step_id, report_date)
);

-- Quiz answers, for zero-party reporting
create table if not exists answer_facts (
  shop_id uuid not null references shops(id) on delete cascade,
  variant_id uuid not null references variants(id) on delete cascade,
  step_id text not null,
  answer_key text not null,
  report_date date not null,
  count integer not null default 0,
  submits integer not null default 0,
  primary key (shop_id, variant_id, step_id, answer_key, report_date)
);

-- Holdout: traffic that deliberately saw nothing
create table if not exists daily_holdout_facts (
  shop_id uuid not null references shops(id) on delete cascade,
  campaign_id uuid not null references campaigns(id) on delete cascade,
  report_date date not null,
  holdout_sessions integer not null default 0,
  exposed_sessions integer not null default 0,
  holdout_orders integer not null default 0,
  exposed_orders integer not null default 0,
  holdout_revenue numeric(14,2) not null default 0,
  exposed_revenue numeric(14,2) not null default 0,
  updated_at timestamptz not null default now(),
  primary key (shop_id, campaign_id, report_date)
);
```

### 4.5 `006_ab_tests.sql`

```sql
create table if not exists ab_tests (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references shops(id) on delete cascade,
  campaign_id uuid not null references campaigns(id) on delete cascade,
  name text not null,
  metric text not null default 'submit_rate'
    check (metric in ('submit_rate','email_rate','sms_rate','revenue_per_visitor')),
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  outcome text not null default 'ongoing'
    check (outcome in ('ongoing','winner','inconclusive','stopped')),
  winner_variant_id uuid references variants(id) on delete set null,
  minimum_sample_per_variant integer not null default 1000,
  created_at timestamptz not null default now()
);
create index if not exists ab_tests_campaign_idx
  on ab_tests (shop_id, campaign_id, started_at desc);
```

### 4.6 `007_attribution.sql`

```sql
-- Orders we can attribute to a signup or a code
create table if not exists attributed_orders (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references shops(id) on delete cascade,
  shopify_order_id text not null,
  subscriber_id uuid references subscribers(id) on delete set null,
  campaign_id uuid references campaigns(id) on delete set null,
  variant_id uuid references variants(id) on delete set null,
  issued_code_id uuid references issued_codes(id) on delete set null,
  attribution_type text not null
    check (attribution_type in ('code', 'signup_window', 'holdout_control')),
  order_total numeric(14,2) not null default 0,
  currency_code text,
  ordered_at timestamptz not null,
  created_at timestamptz not null default now()
);
create unique index if not exists attributed_orders_shop_order_uidx
  on attributed_orders (shop_id, shopify_order_id);
create index if not exists attributed_orders_campaign_idx
  on attributed_orders (shop_id, campaign_id, ordered_at desc);
```

### 4.7 `008_subscriber_extensions.sql`

```sql
alter table subscribers
  add column if not exists variant_id uuid references variants(id) on delete set null,
  add column if not exists answers jsonb not null default '{}'::jsonb,
  add column if not exists game_played text,
  add column if not exists device text,
  add column if not exists utm jsonb not null default '{}'::jsonb,
  add column if not exists consent_snapshot jsonb not null default '{}'::jsonb,
  add column if not exists shopify_tag_status text not null default 'pending'
    check (shopify_tag_status in ('pending','synced','error','skipped'));

create index if not exists subscribers_shop_variant_idx
  on subscribers (shop_id, variant_id, created_at desc);
create index if not exists subscribers_game_idx
  on subscribers (shop_id, game_played, created_at desc)
  where game_played is not null;
```

`consent_snapshot` stores exactly what the visitor agreed to, verbatim, at the moment they agreed: the consent text shown, the checkbox states, the timestamp, the IP, and the user agent. This is your evidence if a TCPA complaint arrives. It is append-only. Never rewrite it.

### 4.8 `010_kill_switch.sql` — operator-only, see 6.10

```sql
-- Single-row global switch
create table if not exists kill_switch (
  id boolean primary key default true check (id),
  global_disabled boolean not null default false,
  reason text,
  pinned_app_version text,
  updated_by text,
  updated_at timestamptz not null default now()
);
insert into kill_switch (id) values (true) on conflict do nothing;

-- Layer 2 — per-shop override. These columns are OURS.
-- No merchant-facing route may write them. Enforce in code review and in tests.
alter table shops
  add column if not exists popups_disabled boolean not null default false,
  add column if not exists popups_disabled_reason text,
  add column if not exists popups_disabled_at timestamptz,
  add column if not exists pinned_app_version text;

-- Layer 3 — the merchant's own master pause. THEIRS.
-- The /ops surface must never write these columns.
alter table shops
  add column if not exists popups_paused_by_merchant boolean not null default false,
  add column if not exists popups_paused_at timestamptz,
  add column if not exists popups_paused_by text;

-- Append-only audit of every operator action
create table if not exists ops_audit (
  id uuid primary key default gen_random_uuid(),
  actor text not null,
  action text not null,
  shop_id uuid references shops(id) on delete set null,
  reason text,
  before jsonb,
  after jsonb,
  created_at timestamptz not null default now()
);
create index if not exists ops_audit_created_idx on ops_audit (created_at desc);
create index if not exists ops_audit_shop_idx on ops_audit (shop_id, created_at desc);
```

`ops_audit` has no update or delete path in application code. Records are written and never modified.

### 4.9 `011_rollup_functions.sql`

Extend `bump_campaign_facts()` with a sibling that writes variant, step and holdout facts in one call. Signature:

```sql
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
) returns void
```

It must upsert both the `device`-specific row and the `device = 'all'` row in one statement each, using the same `on conflict … do update set col = table.col + excluded.col` pattern as the existing function. Follow that pattern exactly — it is correct and concurrency-safe.

---
## 5. The popup document schema

This is the most important section in the document. Every other feature is a producer or a consumer of this format.

Define it once in `packages/schema/src/index.ts`, export TypeScript types **and** a runtime validator (use `zod`), and import it from the editor, the renderer, the API routes and the import pipeline. Never define a second copy.

### 5.1 Top level

```ts
type PopupDocument = {
  version: 2;                   // schema version, integer, bump on breaking change
  id: string;                   // variant id
  name: string;
  theme: ThemeTokens;           // resolved snapshot, see 5.4
  shell: ElementNode;           // frame shared by every step
  steps: Step[];
  settings: DocumentSettings;
};

type DocumentSettings = {
  layout: "modal" | "banner_top" | "banner_bottom" | "slide_in" | "fullscreen" | "inline";
  inlineSelector?: string;      // required when layout = "inline"
  overlay: { color: string; blur: number };
  closeButton: {
    enabled: boolean;
    delayMs: number;            // how long before the × becomes clickable, 0 = immediate
    position: "top-right" | "top-left" | "outside-top-right";
  };
  dismissOnOverlayClick: boolean;
  dismissOnEscape: boolean;     // must default true — accessibility
  floatingButton: { enabled: boolean; label: string; position: "bottom-left" | "bottom-right" | "left-wall" | "right-wall" };
  a11yLabel: string;
};
```

**On `closeButton.delayMs`:** competitors A/B test this aggressively (500 ms to 2500 ms) because delaying the close button raises opt-in rate. It is legal but it is a dark pattern. Implement it, default it to **0**, and cap it at **3000 ms**. Never ship a template with a non-zero value. Document it in merchant-facing UI as "Delay before visitors can close" so the merchant knows what they are doing.

### 5.2 Steps

```ts
type Step = {
  id: string;                   // stable slug, e.g. "s_game", used by analytics — never renumber
  type: "floating_button" | "game" | "question" | "capture_email"
      | "capture_phone" | "reward" | "message" | "custom";
  name: string;                 // merchant-facing, e.g. "1 Spin the wheel"
  content: ElementNode;         // rendered into the shell's placeholder
  onSubmit?: Action[];          // see 5.6
  skipIf?: Condition;           // see 5.7
};
```

Step ids are permanent analytics keys. When a merchant reorders steps in the editor, the ids travel with them. Never derive an id from the index.

### 5.3 The shell / placeholder mechanism

`document.shell` is an element tree that must contain exactly one element with `type: "placeholder"`. At render time the active step's `content` tree is mounted into that placeholder.

This is what gives a five-step popup one consistent frame. The logo, background image, close button and card chrome live in the shell and are rendered once. Only the content inside the placeholder changes between steps.

Validation rule: a document with zero or more than one placeholder in its shell is invalid and must be rejected by the validator.

### 5.4 Theme tokens

Six families. This is the entire reason 30 templates can be re-skinned with a handful of merchant decisions. Every element references a token by name; **no element ever stores a raw colour or font**, except through an explicit override.

```ts
type ThemeTokens = {
  colors: Record<string, string>;      // must contain: text, background, accent, accentForeground
                                       // merchant may add more: color5, color6, …
  fonts: {
    display: FontRef;
    body: FontRef;
  };
  radius: { base: number };            // px
  textStyles: Record<string, TextStyle>;
  buttonStyles: Record<string, ButtonStyle>;
  inputStyles: Record<string, InputStyle>;
  cardStyles: Record<string, CardStyle>;
};

type FontRef = {
  family: string;                      // "Poppins"
  source: "google" | "system" | "custom";
  url?: string;                        // custom only
  weights: number[];                   // [400, 700]
};

type TextStyle = {
  fontRef: "display" | "body";
  size: number;                        // px at desktop
  sizeMobile?: number;
  weight: number;
  lineHeight: number;
  letterSpacing?: number;
  colorToken: string;                  // key into colors
  transform?: "none" | "uppercase" | "capitalize";
};

type ButtonStyle = {
  textStyle: string;                   // key into textStyles
  backgroundToken: string;
  foregroundToken: string;
  borderWidth: number;
  borderToken?: string;
  radius: number;
  paddingX: number;
  paddingY: number;
  hover?: Partial<ButtonStyle>;
};

type InputStyle = {
  textStyle: string;
  backgroundToken: string;
  borderToken: string;
  borderWidth: number;
  radius: number;
  paddingX: number;
  paddingY: number;
  placeholderToken: string;
  errorToken: string;
};

type CardStyle = {
  backgroundToken: string;
  borderToken?: string;
  borderWidth: number;
  radius: number;
  shadow?: string;
};
```

**Required seed values** for a new shop, before any customisation:

```
colors: text #111111, background #FFFFFF, accent #111111, accentForeground #FFFFFF
fonts:  display Inter 600/700, body Inter 400/500
radius: 12

textStyles:
  heading1   display 34px / 700 / 1.15 / text
  heading2   display 26px / 700 / 1.2  / text
  heading    display 20px / 600 / 1.3  / text
  body1      body    17px / 500 / 1.5  / text
  body2      body    15px / 400 / 1.5  / text
  body       body    15px / 400 / 1.5  / text
  compliance body    10px / 400 / 1.4  / text
  link       body    15px / 500 / 1.5  / accent

buttonStyles:
  primary    body1 bg accent, fg accentForeground, radius base, 16/13 padding
  secondary  body1 bg background, fg text, 1px border text, radius base
  plain      body2 transparent, fg text, underline
  icon       body2 transparent, square, 40×40

inputStyles:
  input      body1, bg background, 1px border rgba(0,0,0,.18), radius base, 14/12 padding

cardStyles:
  cardFace   bg background, radius base, shadow 0 20px 60px rgba(0,0,0,.25)
  cardBack   bg accent,     radius base
```

Every family is user-extensible (`+ Add text style`) and every family has a **Reset to brand** action that restores these seeds.

### 5.5 Elements

```ts
type ElementNode = {
  id: string;
  type: ElementType;
  name?: string;                 // merchant-facing label in the layer tree
  children?: ElementNode[];
  props: Record<string, unknown>;   // type-specific, see 5.5.2
  style: StyleBlock;
  styleRef?: string;               // named shared style; overrides merge on top
  visibility?: { mobile: boolean; desktop: boolean };
  actions?: Action[];
};

type ElementType =
  | "placeholder"
  | "container" | "randomized_container"
  | "heading1" | "heading2" | "text" | "inline_text"
  | "image" | "icon" | "countdown"
  | "button" | "submit_button" | "plain_button"
  | "form" | "input_name" | "input_email" | "input_phone" | "input_birthday"
  | "checkbox" | "consent_block"
  | "choice_group" | "choice"
  | "game";
```

#### 5.5.1 StyleBlock

```ts
type StyleBlock = {
  position?: "default" | "absolute" | "relative";
  inset?: { top?: Len; right?: Len; bottom?: Len; left?: Len };
  layout?: {
    direction: "row" | "column" | "row-reverse" | "column-reverse";
    alignMain: "start" | "center" | "end" | "space-between" | "space-around";
    alignCross: "start" | "center" | "end" | "stretch";
    gap?: Len;
    wrap: boolean;
    overflow: "visible" | "hidden";
  };
  size?: {
    width?: Len; minWidth?: Len; maxWidth?: Len;
    height?: Len; minHeight?: Len; maxHeight?: Len;
    grow?: boolean; shrink?: boolean;
  };
  padding?: BoxLen;
  margin?: BoxLen;
  border?: { width: number; token: string; style: "solid" | "dashed" };
  radius?: { tl: number; tr: number; br: number; bl: number };
  background?:
    | { kind: "none" }
    | { kind: "color"; token: string; opacity?: number }
    | { kind: "gradient"; stops: Array<{ token: string; at: number }>; angle: number }
    | { kind: "image"; assetId: string; fit: "cover" | "contain"; posX: number; posY: number };
  opacity?: number;
  rotation?: number;
  shadow?: string;
  animation?: { style: AnimName; durationMs: number; delayMs: number };
  customCss?: string;            // raw CSS, see 5.8
  responsive?: { mobile?: Partial<StyleBlock> };   // mobile overrides
};

type Len = { value: number; unit: "px" | "rem" | "%" | "vw" | "vh" | "auto" };
type BoxLen = { top?: Len; right?: Len; bottom?: Len; left?: Len };

type AnimName =
  | "none" | "fade" | "fade_up" | "fade_down"
  | "slide_up" | "slide_down" | "slide_left" | "slide_right"
  | "zoom_in" | "pop";
```

Defaults if omitted: `position: default`, `direction: column`, `alignMain: start`, `alignCross: stretch`, `wrap: false`, `overflow: visible`, `animation: {style: "fade_up", durationMs: 400, delayMs: 0}`.

**Mask, clip-path, elevation and filter are deliberately excluded from v1.** They are covered by `customCss`. See Section 23.

#### 5.5.2 Element props by type

| Type | Props |
|---|---|
| `placeholder` | none |
| `container` | none |
| `randomized_container` | `{ randomizeChildren: boolean }` |
| `heading1`/`heading2`/`text`/`inline_text` | `{ content: string; expressionsEnabled: boolean }` |
| `image` | `{ assetId: string; alt: string }` — `alt` is **required and non-empty**; the validator rejects empty alt text |
| `icon` | `{ name: string; size: number }` |
| `countdown` | `{ endsAt: string \| null; durationMinutes: number \| null; expiredText: string }` |
| `button` / `plain_button` | `{ label: string; leftIcon?: string; rightIcon?: string }` |
| `submit_button` | same as button, plus `{ submitsForm: string }` (form element id) |
| `form` | `{ id: string }` |
| `input_name` | `{ field: "first" \| "last" \| "full"; placeholder: string; required: boolean; errorEmpty: string }` |
| `input_email` | `{ placeholder: string; required: boolean; errorEmpty: string; errorInvalid: string }` |
| `input_phone` | `{ placeholder: string; required: boolean; defaultCountry: string; errorEmpty: string; errorInvalid: string }` |
| `input_birthday` | `{ format: "MM/DD" \| "MM/DD/YYYY"; required: boolean }` |
| `checkbox` | `{ label: string; required: boolean; defaultChecked: boolean; propertyKey: string }` |
| `consent_block` | `{ channel: "sms" \| "email"; requireExplicitCheckbox: boolean }` — see 18.3 |
| `choice_group` | `{ questionKey: string; questionText: string; multiSelect: boolean }` |
| `choice` | `{ label: string; value: string }` |
| `game` | `{ gameId: string; config: GameConfig }` — see Section 8 |

### 5.6 Actions

Actions hang off buttons, choices and step submissions. This is the flow engine.

```ts
type Action =
  | { kind: "goto_step"; stepId: string | "next" | "previous" }
  | { kind: "close" }
  | { kind: "set_property"; key: string; value: string }
  | { kind: "issue_reward"; rewardId: string }
  | { kind: "copy_code" }
  | { kind: "apply_discount_and_redirect"; url: string }
  | { kind: "open_url"; url: string; newTab: boolean }
  | { kind: "submit_form"; formId: string }
  | { kind: "branch"; condition: Condition; then: Action[]; otherwise: Action[] };
```

Execution is sequential. `goto_step` and `close` terminate the sequence.

### 5.7 Conditions

```ts
type Condition =
  | { op: "always" }
  | { op: "device"; is: "mobile" | "desktop" | "tablet" }
  | { op: "answer_equals"; questionKey: string; value: string }
  | { op: "answer_in"; questionKey: string; values: string[] }
  | { op: "property_equals"; key: string; value: string }
  | { op: "is_returning_visitor" }
  | { op: "already_subscribed" }
  | { op: "game_result"; is: "win" | "lose" }
  | { op: "game_score_at_least"; score: number }
  | { op: "and"; all: Condition[] }
  | { op: "or"; any: Condition[] }
  | { op: "not"; condition: Condition };
```

### 5.8 Custom CSS

`style.customCss` accepts a raw CSS declaration block (no selector, no braces), scoped by the renderer to that element only.

**Sanitisation is mandatory.** Strip: `@import`, `url(` pointing anywhere other than our asset domain, `expression(`, `behavior:`, `-moz-binding`, and any `position: fixed` that would escape the popup container. Reject the whole block on a parse error rather than applying a partial one. Store the rule count and surface it in the editor as `Edit CSS (n)` so a merchant can see at a glance how much custom CSS an element carries.

### 5.9 Consumers of this schema

If you change `PopupDocument`, you must update all of these in the same PR:

1. `packages/schema` — types and zod validator
2. `packages/renderer` — rendering
3. `extensions/popup-embed/assets/popup.js` — storefront bundle
4. Editor canvas and properties panel
5. `app/lib/variants.server.ts` — read/write
6. Template seed data
7. Screenshot import output mapper
8. Migration to upgrade existing stored documents

Add a `version` guard: the renderer must refuse to render a document whose `version` is higher than it understands, and log a single warning rather than throwing.

---
## 6. Storefront SDK

`extensions/popup-embed/assets/popup.js` is rewritten from scratch. The existing 248-line file is a prototype; it goes away.

### 6.1 Build setup

The extension currently ships a hand-written file. Change to a compiled bundle:

- Source in `extensions/popup-embed/src/` (TypeScript)
- Bundled with `esbuild`, IIFE format, ES2019 target (Safari 12 support), minified
- **Three output kinds**, per 6.2: `launcher.js`, `app.js`, and `games/<gameId>.js`
- A build script `npm run build:embed` that runs before `shopify app deploy`
- CI gates that fail the build if any bundle exceeds its budget: launcher 8 KB, app 22 KB, each game 18 KB, inline CSS 25 KB (all gzipped)

### 6.2 Two-stage loading

**Do not ship one bundle.** Split into a launcher and an app, mirroring the verified competitor architecture (observed on two production stores):

| Stage | File | Size target | Job |
|---|---|---|---|
| 1 | `launcher.js` | **≤ 8 KB gzipped** | Identify the visitor, fetch eligibility, decide whether a popup will ever show |
| 2 | `app.js` | ≤ 22 KB gzipped | The renderer. Loaded **only if stage 1 says yes** |
| 3 | `games/<gameId>.js` | ≤ 18 KB gzipped each | Loaded only if the chosen variant uses that game |

Most visitors on most page views are not eligible — wrong page, frequency-capped, already subscribed, in the holdout. Those visitors download 8 KB and nothing else. The competitor's own numbers on a live store: launcher at ~620 ms, eligibility calls at ~840 ms, app bundle only at ~1020 ms.

Both stage-1 and stage-2 tags are `async` and live in `<head>`.

**Version-pin stage 2 in the URL**: `app.js?v=<build>`. The launcher decides which version to request. This gives instant rollback — change one string server-side, no theme edit, no app release, no merchant action. Combine it with the kill switch in Section 6.10.

### 6.2.1 Boot sequence

```
Stage 1 — launcher.js
1.  Guard: already booted?                            → exit
2.  Guard: Shopify.designMode (theme editor preview)? → exit
3.  Guard: prefers-reduced-data?                      → exit
4.  Read shop domain and page context from window globals
5.  Resolve or create the visitor id (see 6.3)
6.  Wait for DOMContentLoaded + requestIdleCallback
7.  GET /apps/capture/campaigns  (eligibility + kill-switch state)
8.  Kill switch active?                               → exit silently
9.  Evaluate targeting for each returned campaign (6.5)
10. Pick one campaign by priority (6.4)
11. Apply holdout decision (6.6)
12. Nothing eligible?                                 → exit. Total cost: 8 KB + one request.
13. Inject <script async src="/app.js?v=…">

Stage 2 — app.js
14. Arm triggers (Section 12)
15. On trigger: lazy-load the game chunk if needed, render, record impression
```

Nothing in either stage may block rendering of the merchant's storefront.

### 6.3 Visitor identity

```
Key:      __ep_vid
Storage:  localStorage, falling back to a first-party cookie with 400-day expiry,
          falling back to an in-memory value for the session
Value:    UUID v4, generated client-side
```

Also maintain `__ep_state`, a single JSON object holding:

```ts
{
  vid: string,
  firstSeen: number,
  sessionStart: number,
  lastPopupAt: number | null,          // any popup, any campaign — cross-campaign cap
  campaigns: {
    [campaignId]: {
      lastSeenAt: number,
      lastClosedAt: number,
      converted: boolean,
      variantId: string,               // sticky assignment
      holdout: boolean                 // sticky holdout membership
    }
  },
  subscribed: boolean
}
```

**All storage access is wrapped in try/catch.** Private browsing and cookie-blocking extensions throw. If storage is unavailable, treat the visitor as brand-new every page and cap in-memory only. Never let a storage exception break the script.

### 6.4 Campaign selection

The current code takes `campaigns[0]`. Replace with:

1. Filter to campaigns whose targeting matches (6.5)
2. Filter out campaigns suppressed by frequency rules (11.4)
3. Sort by `priority` descending, then `published_at` descending
4. Take the **first one only**

Exactly one popup campaign is armed per page view. Never arm two.

### 6.5 Targeting evaluation

Evaluated client-side from data in the campaigns response. Supported rules for v1:

| Rule | Data source |
|---|---|
| Device is mobile / desktop / tablet | user agent + viewport |
| Visitor is new / returning | `__ep_state.firstSeen` |
| Visitor is already subscribed | `__ep_state.subscribed` |
| Current path matches / does not match | `location.pathname`, glob patterns |
| Page type is home / product / collection / cart / other | provided by Liquid, see below |
| Referrer domain matches | `document.referrer` |
| UTM source / medium / campaign matches | `location.search` |
| Country is / is not | resolved server-side from the proxy request, returned in the campaigns response |
| Cart value above / below | `/cart.js` fetch, only if a cart rule exists |
| Time of day within window, shop timezone | shop timezone in campaigns response |

Extend `popup-embed.liquid` to expose page context:

```liquid
window.__EMAIL_POPUP_CTX__ = {
  pageType: {{ request.page_type | json }},
  template: {{ template.name | json }},
  productId: {% if product %}{{ product.id | json }}{% else %}null{% endif %},
  collectionId: {% if collection %}{{ collection.id | json }}{% else %}null{% endif %},
  customerId: {% if customer %}{{ customer.id | json }}{% else %}null{% endif %},
  cartTotal: {{ cart.total_price | default: 0 }},
  currency: {{ cart.currency.iso_code | json }},
  locale: {{ request.locale.iso_code | json }}
};
```

Do **not** expose customer email or any personal field into the page. `customerId` is enough to detect a logged-in customer.

### 6.6 Holdout

For each eligible campaign, on first exposure:

```
bucket = hash(vid + ":" + campaignId) mod 10000
inHoldout = bucket < (campaign.holdoutPercent * 100)
```

Persist `holdout` in `__ep_state`. **It is sticky forever** — a visitor never crosses between holdout and exposed. Use a stable non-cryptographic hash (FNV-1a or xxhash32); do not use `Math.random()`.

If `inHoldout`: record a `holdout_session` event and render nothing. The visitor's later orders are what makes the lift number real.

If not: proceed and record an `exposed_session` event.

Record each session type at most once per visitor per campaign per day.

### 6.7 Variant assignment

```
bucket = hash(vid + ":" + campaignId + ":v") mod 10000
```

Walk the active variants in id order, accumulating `traffic_weight`, and pick the one whose cumulative range contains the bucket. Persist in `__ep_state`. Sticky per visitor — a visitor must never see variant A on Monday and variant B on Tuesday, or the test is meaningless.

### 6.8 Rendering rules

- Root node is `position: fixed`, `inset: 0`, `z-index: 2147483647`, appended to `document.body`, styled **inline** (never via a class the theme could target)
- **CSS isolation by `all: revert`, not Shadow DOM.** See 6.9 below. Shadow DOM is an opt-in escape hatch, not the default.
- Fonts: inject a single `<link>` to Google Fonts only if the theme uses a Google font not already loaded by the page. Check `document.fonts.check()` first.
- All images `loading="lazy"` except the one visible in the first step
- Focus is trapped inside the popup while open; Escape closes it unless disabled; focus returns to the trigger element on close
- `role="dialog"`, `aria-modal="true"`, `aria-label` from `settings.a11yLabel`
- Respect `prefers-reduced-motion`: skip all entry animations and shorten game animations to their end state
- Never call `document.write`. Never modify anything outside the popup root except a single `overflow: hidden` on `<body>` for fullscreen layouts, restored on close.

### 6.9 CSS isolation — `all: revert`, not Shadow DOM

**This is a verified competitor technique, observed live on two unrelated production stores.** Both run Alia with its "Use shadow DOM" setting off — the product default — on completely different themes, and the isolation holds.

The root element carries **inline** styles, never a class:

```
position: fixed; outline: none; display: block;
inset: 0px; width: 100%; height: 100%; z-index: 2147483647;
```

Its CSS is injected as a `<style>` tag **inside that root**, not into `<head>`. The first rule is the whole trick:

```css
#ep-root-<variantId> *:where(:not(html,body,svg,path)) { all: revert }

:host, #ep-root-<variantId> {
  --app-width: 360px;
  --body-font: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto;
  --display-font: …;
  --border-radius-lg: 8px;
  all: initial;
  -webkit-font-smoothing: antialiased;
}
```

Why it works:

- `all: revert` resets every property on every descendant back to the browser's own default, discarding whatever the merchant's theme set.
- Wrapping the selector in `:where()` gives it **zero specificity**, so our own styles override it with no `!important` and no specificity war.
- `:not(html, body, svg, path)` exempts the document root and SVG internals, which break under a blanket reset.
- The scoping id is **per variant**, so two popups on one page cannot collide.
- Design tokens (Section 5.4) are emitted as CSS custom properties on that same root.

**Write every selector so the same stylesheet works in both light DOM and a shadow root** — note the `:host,` prefix above. That is what makes the toggle in the next paragraph a one-line change rather than a second stylesheet.

**Why this beats Shadow DOM as the default:** browser autofill is less reliable inside shadow roots, and autofill failure directly reduces opt-in rate and list quality. Isolation that costs you conversions is a bad trade for the ~5% of themes that need it.

**Ship the Shadow DOM toggle anyway**, defaulted off, in Settings → Appearance, with honest help text:

> *If your theme is applying unintended styles to your popups, enabling this may help. Note that autofill may not work with shadow DOM, which could result in a decreased opt-in rate and/or list quality.*

Budget the CSS. The competitor ships 52 KB of stylesheet inline on every page view. That is a lot to hand a merchant's storefront. Purge unused rules at build time and treat 25 KB as the target.

### 6.10 The kill switch — build this in Phase 0

A remote flag that disables the popup for **one shop or all shops**, instantly, with no deploy and no theme change. It is the single cheapest piece of operational insurance in the product.

**Why it matters.** Your script runs on storefronts you have never seen. When a merchant reports at 2 a.m. that their site is broken, the choice is: turn it off in ten seconds and debug in the morning, or ship a hotfix under pressure at 2 a.m. Without a kill switch, every incident becomes the second one.

**Schema** — migration `010_kill_switch.sql` (full DDL in Section 4.8):

```sql
create table if not exists kill_switch (
  id boolean primary key default true check (id),   -- single row
  global_disabled boolean not null default false,
  reason text,
  pinned_app_version text,                          -- overrides the version tag
  updated_by text,
  updated_at timestamptz not null default now()
);
insert into kill_switch (id) values (true) on conflict do nothing;

alter table shops
  add column if not exists popups_disabled boolean not null default false,
  add column if not exists popups_disabled_reason text,
  add column if not exists popups_disabled_at timestamptz,
  add column if not exists pinned_app_version text;
```

**Delivery.** The eligibility response from `GET /apps/capture/campaigns` (7.1) gains a top-level field:

```jsonc
{ "enabled": false, "reason": "maintenance", "campaigns": [] }
```

The launcher checks `enabled` at step 8 of the boot sequence and exits silently. **Nothing is rendered, nothing is logged to the console, no error is shown.** From the visitor's side the store behaves exactly as if the app were not installed.

**Resolution order** — see 6.10.2 for the full three-layer gate. In short: our global switch wins, then our per-shop switch, then the merchant's own controls.

**Version pinning.** `shops.pinned_app_version` overrides `kill_switch.pinned_app_version`, which overrides the current build. So you can roll one shop back to a known-good bundle without touching anyone else — the launcher simply requests a different `app.js?v=`.

**Caching.** The campaigns response is cached per shop for 60 seconds (7.1). The kill switch must **bust that cache immediately on write**, or "instant" becomes "up to a minute". Test this explicitly.

### 6.10.1 The kill switch is OURS, not the merchant's

**This is an operator tool. It belongs to us. Merchants must never see it, reach it, or control it.** Read this subsection literally — it is the part most likely to be got wrong.

**Where it does not live.** Not in the embedded Shopify app. Not in `NavMenu`. Not under the `/app` route namespace. Not in Settings. Not behind a feature flag a merchant could discover. No merchant-facing API returns its state as a controllable field. A merchant reading every screen of their admin should find no trace of it.

**Where it does live.** A separate internal operations surface:

- Routes under `/ops/*`, deliberately outside `/app/*`
- **Its own authentication**, not Shopify OAuth — staff SSO or an email allowlist plus a separate session secret. A valid Shopify merchant session must grant **zero** access to `/ops`. Assert this in a test.
- `noindex`, and not linked from anywhere public
- Every write goes to an append-only `ops_audit` table: actor, action, target shop, reason, timestamp, before and after values

**Screens:**

| Screen | Controls |
|---|---|
| Shop list | Search, current state, per-shop disable/enable with a mandatory reason, per-shop version pin |
| Global | One switch, behind a typed confirmation (type the word `DISABLE`), mandatory reason, global version pin |
| Audit log | Every change, newest first, filterable by shop and actor |

**What the merchant experiences.** Nothing visible. The storefront behaves as if the app were not installed — no popup, no console output, no error, no layout change. Their admin dashboard, campaign list and reports all continue to work normally; only delivery stops.

**The one honesty obligation.** A merchant is paying for this. Silently disabling a paid service indefinitely is not acceptable, however good the technical reason.

- A **short** kill — an incident, a bad deploy, under a few hours — needs no merchant notification.
- A kill that will **persist**, or that is specific to their store's configuration, must be communicated by a human, with what happened and when it will be restored.
- Build an internal alert that flags any shop disabled for more than 24 hours so it cannot be forgotten. That alert exists to prompt a person, not to auto-message the merchant.

**Do not confuse this with merchant-facing pause.** The merchant already has legitimate ways to stop their own popups: the campaign **Live** toggle, campaign status `paused`, and disabling the theme app embed. Those are theirs, they are visible, and they are unrelated to the kill switch. Never implement the kill switch by flipping a merchant-owned field — a merchant must never log in to find their own campaign mysteriously set to `paused`. The kill switch is a separate layer that overrides delivery while leaving every merchant-owned setting exactly as they left it, so that when it is lifted their configuration is untouched.

**Failure mode.** If the eligibility request fails or times out, the launcher **exits without rendering**. Fail closed, not open. A popup that appears when your backend is down is a popup you cannot turn off.

### 6.10.2 The delivery gate — three layers, one order

Whether a popup is delivered is decided by three independent layers. They are evaluated server-side in `GET /apps/capture/campaigns`, in this exact order, and **the first one that says no wins**.

| # | Layer | Owner | Visible to merchant? | Scope |
|---|---|---|---|---|
| 1 | `kill_switch.global_disabled` | **Us** | No | Every shop |
| 2 | `shops.popups_disabled` | **Us** | No | One shop |
| 3 | `shops.popups_paused_by_merchant` | **Merchant** | Yes | One shop |
| 4 | `campaigns.status` / Live toggle | **Merchant** | Yes | One campaign |

```
resolveDelivery(shop, campaigns):
  if kill_switch.global_disabled          -> { enabled: false, reason: "ops_global" }
  if shop.popups_disabled                 -> { enabled: false, reason: "ops_shop"   }
  if shop.popups_paused_by_merchant       -> { enabled: false, reason: "merchant_paused" }
  return { enabled: true,
           campaigns: campaigns.filter(c => c.status === "published") }
```

**Two rules that make this safe:**

1. **Layers 1 and 2 never write to layers 3 or 4.** Disabling a shop from `/ops` must not set `popups_paused_by_merchant`, must not change any campaign's `status`, and must not touch the Live toggle. It is a separate column that overrides delivery and nothing else. When we lift it, the merchant's configuration is byte-identical to how they left it. There is a test for this.
2. **The `reason` is for us, not for them.** The storefront never receives it — the launcher only reads `enabled`. `reason` is logged server-side so support can answer "why isn't my popup showing" in one query instead of an investigation.

### 6.10.3 The merchant's own master pause

Layer 3 is an ordinary, visible product feature. Build it.

**Why it is in our interest, not just theirs.** A merchant who suspects the app at 2 a.m. and cannot find an off switch will use the one they can find: **Uninstall**. A visible pause turns a permanent loss into a day off. Every mature app in this category ships one.

**Where it lives.** Settings → a card at the top, above everything else:

```
Popups                                    [ ●—  Live ]

  Pausing stops all popups on your storefront immediately.
  Your campaigns, designs and settings are kept exactly as they are.
```

When paused, the card turns amber and reads:

```
Popups                                    [ —○  Paused ]

  Paused on 14 Aug at 09:32. No popups are showing on your storefront.
  Your data is still collected for any signups already in progress.
                                                      [ Resume popups ]
```

**Behaviour:**

- Takes effect within one cache cycle (60 s), same as the kill switch — bust the cache on write
- Changes nothing else. Campaign statuses, variants, drafts, triggers and schedules are untouched
- Analytics keep working; impressions simply stop arriving because nothing is shown
- A banner appears on the Dashboard and Campaigns pages while paused, so nobody spends an afternoon wondering why the numbers are flat
- Writes `popups_paused_by_merchant`, `popups_paused_at`, `popups_paused_by` (staff user id)
- Shown in the campaign list as a shop-level notice, not by greying out individual campaigns — the merchant's per-campaign state must remain legible

**What the merchant is never told:** if we have disabled them at layer 1 or 2, their own toggle still reads **Live**. It is accurate — their setting *is* live. Do not surface our override in their UI, and do not silently flip their toggle to Paused to explain it. Section 6.10.1 covers the human obligation to tell them directly when one of our kills persists.

### 6.11 Events emitted

| Event | When |
|---|---|
| `impression` | The popup becomes visible on screen. **Not** when it is armed. Fixes defect D3. |
| `unique` | First impression for this visitor for this campaign today |
| `open` | Popup opened via the floating button after a prior dismissal |
| `step_view` | Each step becomes visible; payload `{ stepId }` |
| `step_advance` | Visitor moves to the next step; payload `{ fromStepId, toStepId }` |
| `game_start` | Visitor begins interacting with a game; payload `{ gameId }` |
| `game_complete` | Game reaches its end state; payload `{ gameId, result, score? }` |
| `answer` | Choice selected; payload `{ stepId, questionKey, value }` |
| `close` | Popup dismissed; payload `{ stepId, method: "x" \| "overlay" \| "escape" \| "no_thanks" }` |
| `submit` | Contact details submitted (recorded by the capture endpoint, not track) |
| `holdout_session` | Visitor placed in the holdout |
| `exposed_session` | Visitor eligible and not in holdout |

Batch events. Buffer for 1000 ms or until 8 events accumulate, then send one POST. Use `navigator.sendBeacon` on `visibilitychange → hidden` to flush. Never let event delivery block the UI.

### 6.12 Error handling

Wrap the entire IIFE body in try/catch. On an uncaught error:

1. Remove any popup DOM we created
2. Restore `body` styles
3. POST once to `/apps/capture/error` with `{ message, stack, campaignId, variantId, ua }`
4. Set a session flag so we do not retry on this page

The merchant's store must be indistinguishable from having the app uninstalled when our script fails.

---

## 7. App proxy API contracts

All storefront endpoints are React Router routes under `app/routes/apps.proxy.*` and are authenticated by `authenticate.public.appProxy(request)` which verifies Shopify's HMAC signature. Keep using `lib/proxy.server.ts`.

Every response carries `Cache-Control: no-store`.

### 7.1 `GET /apps/capture/campaigns`

Query: `shop`, `vid`, plus page context fields.

```jsonc
{
  "enabled": true,                 // kill switch, Section 6.10 — false means render nothing
  "appVersion": "2026.08.30-1",    // launcher requests app.js?v=<this>
  "shopTimezone": "America/New_York",
  "country": "US",                 // resolved server-side from request headers
  "currency": "USD",
  "campaigns": [
    {
      "id": "uuid",
      "priority": 10,
      "holdoutPercent": 5,
      "targeting": { /* rule tree */ },
      "triggers": [ /* see Section 12 */ ],
      "frequency": { "reshowAfterCloseDays": 5, "suppressIfAnyPopupSeenDays": 1 },
      "variants": [
        { "id": "uuid", "weight": 50, "document": { /* PopupDocument */ } },
        { "id": "uuid", "weight": 50, "document": { /* PopupDocument */ } }
      ]
    }
  ]
}
```

Performance requirements:

- Cache the assembled payload per shop in memory for 60 seconds; bust on campaign publish **and on any kill-switch write**
- Return **at most 3 campaigns**; more than that means the merchant has a configuration problem, not a delivery problem
- Strip anything the client does not need — never send merchant emails, API keys, internal notes or unpublished variants
- Target payload under 60 KB gzipped; if a document exceeds it, that is a bug in the editor

### 7.2 `POST /apps/capture/track`

```jsonc
{
  "vid": "uuid",
  "events": [
    { "t": 1735689600000, "campaignId": "…", "variantId": "…",
      "event": "impression", "stepId": null, "payload": {} }
  ]
}
```

Response `{ "ok": true }` always, HTTP 200 even on partial failure. Tracking must never surface an error to the storefront.

Server work: resolve shop, resolve `report_date` in shop timezone, map events to counter increments, call `bump_variant_facts` and `bump_campaign_facts`. Drop unknown event names silently. Rate limit to 60 requests per minute per visitor id.

### 7.3 `POST /apps/capture/capture`

```jsonc
{
  "vid": "uuid",
  "campaignId": "…",
  "variantId": "…",
  "stepId": "s_email",
  "email": "a@b.com",
  "phone": "+15551234567",
  "name": { "first": "Ada", "last": "L" },
  "birthday": "04-20",
  "answers": { "shopping_for": "myself", "category": "hoodies" },
  "gamePlayed": "spin_wheel",
  "gameResult": { "result": "win", "score": null, "rewardId": "uuid" },
  "consent": {
    "email": true,
    "sms": true,
    "smsCheckboxChecked": true,
    "textShown": "By providing your number…",
    "shownAt": 1735689600000
  },
  "pageUrl": "https://…",
  "referrer": "https://…",
  "utm": { "source": "ig", "medium": "paid", "campaign": "aug" }
}
```

Response:

```jsonc
{
  "ok": true,
  "created": true,
  "reward": {
    "kind": "percentage",
    "value": 10,
    "code": "WELCOME-7HG2K",
    "expiresAt": "2026-09-06T00:00:00Z",
    "applyUrl": "https://shop.com/discount/WELCOME-7HG2K"
  },
  "nextStepId": "s_reward"
}
```

Server sequence, in order:

1. Verify proxy HMAC (already handled)
2. Rate limit: max 5 captures per visitor id per hour, max 300 per shop per minute
3. Validate the campaign and variant belong to this shop and are published
4. Validate email and/or phone (`normalizeEmail`, `normalizePhone` already exist — extend phone to E.164 using the country code)
5. **Reject if SMS consent is claimed without `smsCheckboxChecked`** — see 18.3
6. Upsert the subscriber; write `answers`, `game_played`, `device`, `utm`, `consent_snapshot`
7. Issue the reward (Section 13) and write an `issued_codes` row
8. `bump_variant_facts(submits, emails, sms, codes)`
9. Enqueue `klaviyo_flush` and `shopify_tag` jobs
10. Return the reward

Steps 7 and 10 must not wait on steps 9. Never make a storefront visitor wait on Klaviyo.

### 7.4 `POST /apps/capture/error`

Accepts the error payload from 6.12. Stores to a `client_errors` table with a 30-day retention. Rate limited to 3 per visitor per day. Never returns anything but 204.

---
## 8. Games

Games are the product's differentiator. This section defines the contract first and the seven launch games second.

**The launch set is the five the market leader ships, matched feature for feature, plus two they do not have.** Matching their five means no merchant can cite a missing game as a reason to stay; the two skill games are the reason to switch. **Build the contract before the second game.** If you build ten standalone games, every future change to theming, analytics or rewards means editing ten files by hand.

### 8.1 The game contract

Every game is a module in `extensions/popup-embed/src/games/<gameId>.ts` exporting a single object satisfying:

```ts
export interface GameModule<C = unknown> {
  id: string;                            // stable, snake_case, never renamed
  version: number;

  // Merchant-facing metadata, also used by the editor and template gallery
  meta: {
    name: string;
    description: string;
    category: "reveal" | "skill" | "choice";
    thumbnail: string;                   // asset path
    recommendedHeightPx: number;
    supportsTiers: boolean;              // can score map to different rewards?
  };

  // JSON-schema-ish descriptor the editor renders a config form from.
  // The editor never hard-codes any game's settings UI.
  configSchema: ConfigField[];
  defaultConfig: C;

  // Pure validation, runs in editor and on save
  validate(config: C): { ok: true } | { ok: false; errors: string[] };

  // Mount. Must be idempotent and fully cleaned up by destroy().
  mount(ctx: GameContext<C>): GameInstance;
}

export interface GameContext<C> {
  root: HTMLElement;                     // the element to render into
  config: C;
  theme: ThemeTokens;
  prefersReducedMotion: boolean;
  isMobile: boolean;
  emit(event: GameEvent): void;          // start / progress / complete
  t(key: string): string;                // localised strings
}

export interface GameInstance {
  destroy(): void;
  pause?(): void;
  resume?(): void;
}

export type GameEvent =
  | { type: "start" }
  | { type: "progress"; value: number }                       // 0..1
  | { type: "complete"; result: "win" | "lose"; score?: number; outcomeKey: string };
```

`outcomeKey` is how a game tells the popup which reward to grant. The step's `onSubmit` actions map `outcomeKey` → `rewardId`. The game itself never knows about discount codes.

### 8.2 Rules every game must obey

1. **No dependencies.** No physics library, no animation library, no framework. Canvas 2D, CSS transforms and `requestAnimationFrame` only. Each game chunk must be ≤ 18 KB gzipped.
2. **Themed, never hard-coded.** Read every colour and font from `ctx.theme`. A game with a hex code in its source is a bug.
3. **Mobile-first.** Design at 360×640 and scale up. Touch events first, mouse as the fallback. All controls at least 44×44 px.
4. **Reduced motion.** When `prefersReducedMotion` is true, skip animation and jump to the outcome with a short fade.
5. **Bounded runtime.** Every game must reach a terminal state within **20 seconds** regardless of player behaviour. Skill games get a visible timer. An idle player must not be trapped.
6. **Always winnable by default.** Default configs grant the reward. See 8.3.
7. **Keyboard accessible.** Every game must be completable using the keyboard alone. For skill games this means a "Skip and claim my reward" button that is always present and focusable. This is an accessibility requirement, not a nicety — a visitor with a motor impairment must still be able to get the discount.
8. **`destroy()` must be complete.** Remove listeners, cancel animation frames, clear timers, release canvas contexts. Popups are opened and closed repeatedly on SPA themes.
9. **No network calls.** A game never talks to the server. The popup shell does that.
10. **Deterministic under test.** Accept an optional `seed` in config so automated tests can assert outcomes.

### 8.3 Outcome model — read this carefully

Competitor research is unambiguous on this point. The market-leading spin wheel ships with the winning slice at **100% probability and every other slice at 0%**, and the UI states plainly that every visitor receives the same reward. The wheel is decorative.

The reason is sound: the game exists to buy 5–7 seconds of attention and a feeling of agency, not to run a lottery. A visitor who "loses" is a visitor who does not give you their email.

Therefore:

- **Default every game to a guaranteed win.** One outcome at 100%.
- Expose probability fields so a merchant *can* randomise, but never ship a template that does.
- **Build the animation properly. Do not over-build the RNG.**
- For skill games, the merchant chooses per game between `alwaysWin` and `scoreTiers` (Section 8.4). Default is `alwaysWin`.

Every game's outcome resolution runs through one shared function:

```ts
resolveOutcome(config: OutcomeConfig, ctx: { score?: number; seed?: number }): {
  outcomeKey: string; result: "win" | "lose";
}
```

```ts
type OutcomeConfig =
  | { mode: "always"; outcomeKey: string }
  | { mode: "weighted"; outcomes: Array<{ key: string; weight: number }> }
  | { mode: "tiers"; tiers: Array<{ minScore: number; key: string }>; fallbackKey: string };
```

### 8.4 Skill games and score tiers

For the two skill games, the merchant chooses:

| Mode | Behaviour |
|---|---|
| `alwaysWin` (default) | Play is engagement only. Any score, even zero, grants the configured reward. |
| `scoreTiers` | Score thresholds map to different rewards, with a guaranteed fallback reward below the lowest tier. |

**A tiered game must always have a fallback reward.** Never let a visitor finish a game and receive nothing — they gave you their attention, and an empty-handed exit converts worse than never showing the game.

Anti-cheat for tiered mode: the score is reported by the client and is therefore untrusted. Do not spend engineering effort on this. Instead, cap the maximum reward reachable by score at a value the merchant is willing to give away to anyone, and state that in the merchant-facing help text. Server-side validation of a browser game's score is not worth the build.

### 8.5 Config field descriptor

The editor generates each game's settings form from `configSchema`. It never hard-codes a game's UI.

```ts
type ConfigField =
  | { key: string; type: "text"; label: string; help?: string; maxLength?: number }
  | { key: string; type: "number"; label: string; min?: number; max?: number; step?: number; suffix?: string }
  | { key: string; type: "toggle"; label: string; help?: string }
  | { key: string; type: "select"; label: string; options: Array<{ value: string; label: string }> }
  | { key: string; type: "color_token"; label: string }
  | { key: string; type: "image"; label: string }
  | { key: string; type: "reward"; label: string }
  | { key: string; type: "outcome_list"; label: string; minItems: number; maxItems: number }
  | { key: string; type: "group"; label: string; fields: ConfigField[] };
```

### 8.6 Shared outcome list UI

Every reveal game needs the same "list of possible outcomes" editor: reorderable rows, each with a label, an optional reward, a win probability, and a delete control, plus an **Add** button. Build it **once** as a shared component and reuse it in all reveal games. This single component is most of what makes games 2–10 cheap.

---

### 8.7 The seven launch games

Naming note: two games are mechanically inspired by well-known titles. Those titles are protected trademarks with protected characters and art. We use original names and original art. Never reference the inspiration in code, UI, marketing copy or filenames.

#### G1 — `spin_wheel` — **Spin the Wheel**

Category: reveal. The category standard; ship it first as the reference implementation.

**Config**

| Field | Type | Default |
|---|---|---|
| `slices` | outcome_list, 2–12 | 8 slices; slice 1 is the winner at 100%, others 0% |
| `slices[].label` | text | "10% OFF" |
| `slices[].rewardId` | reward | — |
| `slices[].weight` | number 0–100 | 100 / 0 |
| `slices[].colorToken` | color_token | alternating accent / background |
| `spinDurationMs` | number 2000–8000 | 5000 |
| `settleDelayMs` | number 0–3000 | 1500 |
| `pointerPosition` | select top / right | top |
| `buttonLabel` | text | "SPIN TO WIN" |
| `allowSecondSpin` | toggle | false |

**Mechanics.** Canvas or CSS-transform wheel. Resolve the outcome *first*, then compute the final rotation so the pointer lands on that slice: `rotation = 360 * fullTurns + (360 - sliceCentreAngle) + jitter`, where `jitter` is ±40% of a slice's arc so it does not land dead centre every time. Ease-out cubic over `spinDurationMs`, then hold `settleDelayMs`, then emit `complete`.

**Accessibility.** The spin button is a real `<button>`. After the spin, announce the result in an `aria-live="polite"` region.

#### G2 — `scratch_card` — **Scratch Card**

Category: reveal.

**Config:** `outcome` (single, or outcome_list for weighted), `coverImage` (image or generated foil pattern), `revealText`, `scratchRadius` (default 22 px), `autoRevealAtPercent` (default 55), `hintAnimation` (toggle, default true).

**Mechanics.** Two stacked layers: the prize layer beneath, a canvas foil above. Pointer/touch move paints with `globalCompositeOperation = "destination-out"`. Sample the alpha channel on a downsampled grid every 150 ms; when cleared area exceeds `autoRevealAtPercent`, fade out the remaining foil and emit `complete`.

Do not sample every frame — that is the classic performance mistake here and it will jank on mid-range Android.

**Keyboard fallback:** a "Reveal" button beneath the card, always present.

#### G3 — `mystery_box` — **Mystery Box** *(the "?" boxes)*

Category: choice. **Cheapest to build — do this second, immediately after the wheel.**

**Config:** `boxCount` (2–6, default 3), `boxImage` (image, optional; default is a themed card with "?"), `outcomes` (outcome_list), `randomizeOutcomeOrder` (toggle, default true), `prompt` (text, default "Pick one to reveal your discount"), `revealAnimation` (select flip / lift / shake-then-open).

**Mechanics.** Render N cards in a flex row (2 columns on mobile if N > 3). On tap: resolve the outcome, flip the chosen card with a CSS 3D transform, then dim the others and optionally reveal what they "contained". 600 ms flip. Emit `complete` on flip end.

#### G4 — `pick_a_card` — **Pick a Card**

Category: choice. **Same engine as G3 with a different layout — implement as a shared `CardRevealEngine` used by both.**

**Config:** `cardCount` (3–12, default 6), `columns` (2–4, default 3), `cardBackImage`, `outcomes`, `randomizeOrder`, `prompt`, `allowMultiplePicks` (toggle, default false).

Everything else identical to G3.

#### G5 — `plinko` — **Plinko Drop**

Category: reveal.

**Config:** `rows` (6–12, default 9), `buckets` (outcome_list 3–7), `dropDurationMs` (default 4000), `pegStyle` (select), `prompt` ("Tap to drop").

**Mechanics.** Do **not** write a physics engine. Resolve the outcome first, then generate a plausible peg-to-peg path that terminates in the winning bucket: walk backwards from the target bucket choosing left/right steps that sum to the required horizontal offset, then shuffle the order. Animate the ball along that path with a small bounce easing at each peg. This is 60 lines instead of 600 and it looks identical.

### 8.7.1 Held back for the post-launch cadence

Three further games are fully designed and deliberately **not** in the launch set: `slot_machine`, `memory_match` and `gift_grab` (a claw machine). Once the contract in 8.1 exists, each is a module and a registry line.

Holding them is the point. Ten games on day one is a list; a new game released on a steady cadence is momentum — a reason to email merchants, a reason for them to log back in, and a reason to start another A/B test. Same total work, far better distributed. Their specifications live in Section 23.

#### G6 — `sky_hopper` — **Sky Hopper** *(tap-to-fly obstacle runner)*

Category: skill. Original name, original art. Use simple geometric shapes in theme colours — do not commission or generate bird characters.

**Config:** `timeLimitSeconds` (default 20, max 30), `difficulty` (select easy / normal, default easy), `mode` (`alwaysWin` default | `scoreTiers`), `tiers`, `fallbackRewardId`, `prompt` ("Tap to fly"), `showSkipButton` (toggle, **default true, cannot be disabled** — accessibility).

**Mechanics.** Canvas, fixed 60 fps step with delta-time clamping. Player is a circle; gravity pulls down; tap or Space applies an upward impulse. Obstacles are pairs of rectangles scrolling right to left with a vertical gap. Score = obstacles passed. Collision ends the run; a countdown timer also ends it. **On death, do not restart automatically** — show the score and the claim button.

`easy` = gap 190 px, gravity 1500 px/s², impulse −420 px/s, scroll 140 px/s.
`normal` = gap 155 px, gravity 1800, impulse −460, scroll 190.

Cap the canvas at 2× device pixel ratio. Pause on `visibilitychange`.

#### G7 — `slingshot_smash` — **Slingshot Smash** *(drag-to-launch projectile)*

Category: skill. Original name, original art. Geometric blocks and a plain projectile in theme colours.

**Config:** `shots` (1–5, default 3), `layout` (select 3 preset stack arrangements), `mode` (`alwaysWin` default | `scoreTiers`), `tiers`, `fallbackRewardId`, `prompt` ("Drag back and release"), `showSkipButton` (default true, locked on).

**Mechanics.** Drag from the sling to set angle and power, release to launch. Projectile follows a simple parabola. Blocks are axis-aligned rectangles; on impact apply a scripted topple — rotate and translate the struck block and anything resting above it, then settle. **This is not a rigid-body simulation.** Scripted toppling reads as convincing at this size and costs a fraction of the build. Score = blocks toppled. Run ends when shots are exhausted or all blocks fall.

### 8.8 Game registry

```ts
// packages/games/src/registry.ts
export const GAME_REGISTRY = {
  // The five the market leader ships
  spin_wheel:      () => import("./spin-wheel"),
  scratch_card:    () => import("./scratch-card"),
  mystery_box:     () => import("./mystery-box"),
  pick_a_card:     () => import("./pick-a-card"),
  plinko:          () => import("./plinko"),
  // The two they do not have
  sky_hopper:      () => import("./sky-hopper"),
  slingshot_smash: () => import("./slingshot-smash"),
} as const;
```

Adding game eight means: write the module, add one registry line, add a thumbnail, add a seed template. Nothing else. **If adding a game requires touching the editor, the renderer or the analytics code, the contract is wrong — fix the contract, not the game.**

### 8.9 Build order for games

1. **`spin_wheel`** — build the full contract, `resolveOutcome`, the outcome-list editor component, lazy loading, analytics events, and the editor config form generator alongside it. **This is by far the largest of the seven. Everything after it is cheap only because of what is built here.**
2. **`mystery_box`** — the contract's proof. It should require writing one module and adding one registry line, nothing more.
3. **`pick_a_card`** — shares `CardRevealEngine` with `mystery_box`, so it is close to free.
4. **`scratch_card`** — the first game needing canvas work.
5. **`plinko`** — the scripted-path technique, no physics engine.
6. **`sky_hopper`** — first real game loop; introduces the skill/tier path.
7. **`slingshot_smash`** — the most involved after the wheel.

**Checkpoint after game 2.** If `mystery_box` required touching the editor, the renderer, the analytics code or anything outside its own module, the contract is wrong. Stop and fix it before building game three. Doing this check is the single highest-value thing in this phase.

---
## 9. The editor

The editor is the largest single piece of UI in the product and the one with no natural end. **Give it a hard boundary and defend it.** Everything not listed in 9.9 is deferred to Section 23.

### 9.1 Route and layout

Route: `app/routes/editor.$variantId.tsx`, full-window, own design system, no Polaris.

```
┌──────────────────────────────────────────────────────────────────────┐
│ Name ✎ · Last saved 2m ago │ Mobile│Desktop │ Zoom │ ↶ ↷ │ Save │ Publish │
├────────────┬───────────────────────────────────────┬─────────────────┤
│ LEFT       │            CANVAS                     │  RIGHT          │
│ Theme      │   Flow board: every step as a screen  │  Properties     │
│ Layers     │   left → right in visitor order       │  or             │
│            │   Click a screen to edit it           │  Triggers /     │
│            │                                       │  Integration /  │
│            │                                       │  Embed          │
├────────────┴───────────────────────────────────────┴─────────────────┤
│  ▣ image  H1  H2  T  ▬button  ▭box  ⚙game  ⋯                          │
└──────────────────────────────────────────────────────────────────────┘
```

Left rail has two tabs: **Theme** (tokens) and **Layers** (tree). Right rail has four tabs: **Properties** (selection-dependent), **Triggers**, **Integration settings**, **Embed**.

### 9.2 Step tabs

A horizontal strip above the canvas: `Floating button | 1 Game | 2 Quiz | 3 Email | 4 Phone | 5 Done | +`

- Click selects the step
- Drag reorders (ids travel with the step, never renumber)
- `⋯` per step: Rename · Duplicate · Delete · Move left · Move right
- `+` opens the step-type picker

### 9.3 Canvas

- Renders through `packages/renderer` — the **same** code as the storefront (Section 2.3)
- **Flow board.** Every step is a screen on the canvas, left to right in visitor order (e.g. Floating button → Game → Question → Email → Phone → Confirmation). The canvas **is** the editor: there is no Preview mode to enter. Click a heading, button, or field on **any** screen to edit it; the properties panel opens on that element.
- **Move the canvas** with the mouse: drag empty canvas (or empty space inside a screen), Space+drag, middle-click drag, or scroll/trackpad in any direction (Shift+wheel for horizontal). Do not require the scrollbar.
- Device frames: Mobile (390×844) and Desktop (1280×800). The device picker chooses which frame(s) appear **in each step column**. If both are on, they stack in the column (mobile above desktop) so the horizontal axis stays the flow.
- Triggers (when the popup opens) stay in the **Triggers** rail. They are not a screen on the board.
- Device frames: Mobile (390×844) and Desktop (1280×800). The device picker chooses which frame(s) appear **in each step column**. If both are on, they stack in the column (mobile above desktop) so the horizontal axis stays the flow.
- Triggers (when the popup opens) stay in the **Triggers** rail. They are not a screen on the board.
- Step tabs above the canvas still select, rename, duplicate, delete, and reorder steps. Reorder updates board order.
- Click selects an element on the current screen; the layer tree highlights in sync
- Hover shows a 1 px outline plus the element's name in a small tag
- Selection shows handles; drag to reposition inside its parent's flex flow, with insertion indicators
- Double-click a text element edits it **in place** on canvas
- `Play animations` button per frame replays the entry animation
- Zoom: fit / 50% / 100% / 150%, applied to every screen; the board scrolls if they do not fit
- This is **not** Figma: no infinite pasteboard tools, no connectors, no multiplayer, no Figma-file import (17.4 / Section 23)

### 9.4 Left rail — Theme tab

Six sections, matching Section 5.4, each with a **Reset to brand …** link:

1. **Colors** — swatch rows (name, hex, colour picker, `×` to remove), `+ Add a color`, and **Import colors from your storefront**
2. **Fonts** — Display font and Body font, each a searchable Google Fonts picker with `Add custom font…`, and **Import fonts from your storefront**
3. **Border radius** — single px value
4. **Text styles** — list showing name and a `34px Inter 700` summary; click to edit; `+ Add text style`
5. **Button styles** — same pattern
6. **Input styles** and **Card styles** — same pattern

**Import from storefront** fetches the shop's published theme settings via the Admin API (`theme.settings_data.json` colour and font settings) and maps them onto the token families. When the mapping is uncertain, present the candidates and let the merchant pick. This one feature removes most of the setup typing and merchants notice it immediately.

### 9.5 Left rail — Layers tab

Indented tree of the shell plus the active step's content.

- Each row: type icon, name, and on hover a `+` (insert child) and `⋯` (menu)
- `⋯` menu: Rename · Duplicate · Delete · Wrap in container · Copy style · Paste style · Move up · Move down · Hide on mobile · Hide on desktop
- Drag to reparent and reorder, with a drop indicator
- Shell nodes are visually separated from step nodes with a divider and the labels "Template used in all steps" / "Content unique to this step"

### 9.6 Right rail — Properties

Sections, collapsed by default except the first two, each showing a count of set properties in its header (e.g. `Layout (5)`) so a merchant can see at a glance what has been customised:

1. **Content** — type-specific props from 5.5.2. Text elements get the `<>` expressions toggle and a "How to use expressions" link.
2. **Styles** — the shared-style selector. Shows the assigned style name and two choices:
   - **Edit shared style** — *"Used by N other elements"*, where N is a **live count**
   - **Edit just this element** — *"Override styles for this element only"*

   The live reference count is the single best UX detail available here. It prevents the classic "I changed one button and broke three others" failure, and it costs a tree walk. Build it.
3. **Position** — Default / Absolute / Relative, plus inset fields when not default
4. **Layout** — direction, main-axis align, cross-axis align, gap, wrap, overflow
5. **Size** — width/height with unit selector (px, %, rem, vw, auto), min/max, Grow / Shrink
6. **Padding** and **Margin** — four sides plus "all", each with its own unit
7. **Border** and **Rounded corners**
8. **Background** — Image / Color / Gradient tabs; colour picks from tokens; image gets Upload / Library, Cover/Contain, and a 9-point position grid
9. **Animation** — style, duration, delay
10. **Visibility** — mobile / desktop toggles
11. **Edit CSS (n)** — a code field with the live rule count

A "Styles apply to" scope selector at the top of the panel: **All screen sizes** / **Mobile only**. Editing under "Mobile only" writes into `style.responsive.mobile`.

### 9.7 Insertion

Three routes to add an element, all required:

1. **Bottom toolbar** — quick insert: select, image, H1, H2, text, button, box, `⋯` (opens the full modal)
2. **Add element modal** — searchable, grouped list: Layout / Content / Buttons / Form / Games
3. **`+` on a layer node** — inserts as a child of that node

Plus single-key shortcuts when the canvas has focus and no text field is active:

`C` container · `1` H1 · `2` H2 · `T` text · `I` image · `B` button · `S` submit button · `F` form · `N` name input · `E` email input · `P` phone input · `G` game

Other keys: `Delete`/`Backspace` remove · `⌘D`/`Ctrl+D` duplicate · `⌘Z`/`Ctrl+Z` undo · `⌘⇧Z` redo · `Esc` deselect · arrow keys nudge absolute-positioned elements.

### 9.8 Saving

- **Autosave** 800 ms after the last change, with a `Saving… / Saved` indicator in the header
- Undo/redo held in memory, minimum 50 steps
- Every autosave writes a `variant_revisions` row; prune to the most recent 50
- A **Version history** panel lists revisions with timestamps and a Restore action
- `Publish` promotes the draft document to the live variant and busts the campaigns cache
- **Draft and live are separate.** Editing a live popup must never change what visitors see until Publish is pressed. This is the most important behaviour in the editor — get it wrong and a merchant will break their own live popup mid-edit.

### 9.9 Explicitly in scope for v1

Element types listed in 5.5. Style properties listed in 5.5.1 **except** mask, clip-path, filter and elevation. Six token families. Three insertion routes and shortcuts. Layer tree with drag-reparent. Shared styles with live reference counts. In-place text editing. Mobile/desktop scope switching. Undo/redo, autosave, version history, publish. `Edit CSS` per element. Canvas is a **flow board** of every step (9.3), not a Figma file.

### 9.10 Explicitly out of scope for v1

Mask, clip path, elevation, rotation and shadow as GUI controls — all reachable through `Edit CSS`. Multi-select. Alignment guides and snapping. Component library. Global find-and-replace. Collaborative editing. Comments. Custom breakpoints beyond mobile/desktop. Animation timeline. Import from Figma file. Infinite Figma pasteboard, bezier connectors between screens, and a minimap. `randomized_container` — ship the element type, hide the UI.

---

---
## 10. Design system

### 10.1 The design read

> **Reading this as:** a professional builder tool for Shopify merchants and the agencies who serve them, with a restrained, warm-minimal language in the spirit of Arc, leaning toward a small hand-built token system for the editor and official Polaris for everything inside the Shopify admin.

One constraint drives every decision below, and it is unusual:

**The editor chrome must recede so the merchant's own artwork is the loudest thing on screen.** The canvas will show *their* brand colours, *their* fonts, *their* photography. If our UI is also loud, the merchant cannot judge their own work. Every panel, button and label in this tool is a supporting actor. This is the opposite of a landing page, and it means we deliberately spend our design budget on restraint.

### 10.2 Two surfaces, two rules

| Surface | System | Who designs it |
|---|---|---|
| Embedded admin — dashboard, campaigns, reports, subscribers, settings, billing | **Polaris web components**, already in use | Shopify. Do not restyle it. |
| **Editor** — full window, own chrome | **The token system below** | Us |
| **Popup templates** — what shoppers see | **Merchant's theme tokens** (Section 5.4) | The merchant, from our skins |

**Do not mix them.** No Polaris components inside the editor. No hand-rolled buttons inside the admin. One system per surface, no exceptions. Restyling Polaris to look like the editor is the most likely well-intentioned mistake here — it breaks Shopify's conventions, fails their review, and costs a week.

### 10.3 Colour

A deliberately small palette. Every value below has been contrast-checked; the ratios are real, not aspirational.

#### Light theme (default)

```css
:root {
  /* Surfaces */
  --ep-canvas:      #EFEEEC;  /* the area behind device frames — see 10.8 */
  --ep-paper:       #FBF9F4;  /* panels, rails, toolbars */
  --ep-panel:       #F4F1E9;  /* nested/inset panels, input wells */
  --ep-white:       #FFFFFF;  /* cards that must read as elevated */

  /* Ink */
  --ep-ink:         #17150F;  /* primary text                17.35:1 on paper */
  --ep-ink-2:       #3A362C;  /* secondary text              11.44:1 on paper */
  --ep-muted:       #6B6559;  /* tertiary, help text          5.50:1 on paper */
  --ep-hairline:    #DFDACE;  /* dividers, borders — decorative only */

  /* Accent — exactly one */
  --ep-accent:      #C43A22;  /* 5.02:1 as text on paper, 5.28:1 as fill under white */
  --ep-accent-ink:  #FFFFFF;  /* the ONLY permitted label colour on an accent fill */

  /* System / selection — functional, not decorative */
  --ep-select:      #2B6FF0;  /* 4.31:1 vs paper as a ring, 4.53:1 under white */

  /* Status */
  --ep-ok:          #1F7A4D;
  --ep-warn:        #8A5F00;  /* 5.37:1 on paper */
  --ep-danger:      #B3261E;
}
```

#### Dark theme

The editor ships dark mode. Merchants and designers work long sessions in it, and a dark chrome makes a light popup on the canvas read more truthfully.

```css
:root[data-theme="dark"] {
  --ep-canvas:      #141311;
  --ep-paper:       #1E1D1A;
  --ep-panel:       #26241F;
  --ep-white:       #2C2A25;

  --ep-ink:         #EDEAE2;  /* 14.02:1 on paper */
  --ep-ink-2:       #C4BEB2;
  --ep-muted:       #9A948A;  /*  5.60:1 on paper */
  --ep-hairline:    #33312C;

  --ep-accent:      #F0755A;  /*  5.94:1 on paper — the light accent fails here, so it is retinted */
  --ep-accent-ink:  #17150F;

  --ep-select:      #5AA9F0;  /*  6.72:1 on paper */

  --ep-ok:          #4FB07C;
  --ep-warn:        #E0B44A;
  --ep-danger:      #F0776B;
}
```

#### Rules that are not negotiable

1. **One accent, locked.** `--ep-accent` is the only brand colour in the editor. A green "save" button, a purple badge, a teal chip — all banned. If something needs to stand out and is not a primary action, use weight or space, not a new hue.
2. **`--ep-select` is not a second accent.** It appears only on selection rings, hover outlines, drag indicators and focus states. It never fills a button, never colours text, never brands anything. It is blue for the same reason Figma's is: blue reads as *system* rather than *content*, and merchants almost never pick it as a storefront brand colour, so a selected element stays visible against their artwork.
3. **The label on an accent fill is `#FFFFFF`, never the paper tone.** `--ep-paper` on `--ep-accent` measures 4.39:1 and fails. This is the exact mistake that gets shipped.
4. **`--ep-hairline` is decorative only.** It is 1.33:1 against paper. Never put text in it, never use it as the sole indicator of anything. Arc's own published tokens make this mistake — their muted text sits at 1.1:1 against white, which their own audit calls a critical flaw. We are taking their philosophy, not their bug.
5. **Shadows are tinted, never pure black.** On light, `rgba(23, 21, 15, 0.10)`. On dark, `rgba(0, 0, 0, 0.45)`.

### 10.4 Typography

Two families. Self-hosted with `@font-face` and `font-display: swap` — never a `<link>` to Google Fonts in production.

| Role | Family | Size | Weight | Line height | Tracking |
|---|---|---|---|---|---|
| `display` | Geist | 28px | 600 | 1.15 | −0.4px |
| `title` | Geist | 18px | 600 | 1.25 | −0.2px |
| `heading` | Geist | 14px | 600 | 1.35 | 0 |
| `body` | Geist | 13px | 450 | 1.5 | 0 |
| `label` | Geist | 12px | 550 | 1.35 | 0.1px |
| `caption` | Geist | 11px | 450 | 1.4 | 0.1px |
| `mono` | Geist Mono | 12px | 450 | 1.5 | 0 |

Fallback stack for both: `system-ui, -apple-system, "Segoe UI", Roboto, sans-serif` / `ui-monospace, "SF Mono", Menlo, monospace`.

**Notes:**

- **`mono` is for values, not decoration.** Pixel numbers, hex codes, CSS in the `Edit CSS` field, keyboard shortcuts. Never for headings or labels.
- **No serif anywhere in the editor.** There is no editorial or heritage argument here; this is a tool.
- **No uppercase-wide-tracking "eyebrow" labels.** Section headers in the properties panel are sentence-case `label` at 12px. The tiny-caps label above every panel section is the single most templated tic in AI-built interfaces, and with fifteen panel sections it would become visual noise.
- **Emphasis is weight or colour within the same family.** Never a second typeface.

### 10.5 Space, shape, motion

```css
--ep-space: 2 4 6 8 12 16 20 24 32 40 48;   /* base 2, tight by design */

--ep-radius-sm: 4px;    /* inputs, chips, small controls */
--ep-radius-md: 8px;    /* buttons, cards, menu items */
--ep-radius-lg: 12px;   /* panels, popovers, modals */
--ep-radius-full: 999px; /* avatars and status dots only */

--ep-shadow-sm: 0 1px 2px rgba(23,21,15,.06);
--ep-shadow-md: 0 4px 12px rgba(23,21,15,.10);
--ep-shadow-lg: 0 16px 40px rgba(23,21,15,.16);

--ep-dur-fast: 100ms;   /* hover, focus, toggle */
--ep-dur-base: 150ms;   /* menus, tabs, panel switches */
--ep-dur-slow: 220ms;   /* drawers, modals, panel expand */
--ep-ease: cubic-bezier(.2,.8,.2,1);   /* ease-out, brisk */
```

**Shape lock.** The scale above is the whole system. Small controls are `sm`, interactive blocks are `md`, containers are `lg`, and `full` is reserved for dots and avatars. A pill-shaped button next to an 8px card is broken design — pick from the scale and stay there.

**Density is earned.** The spacing scale is tight on purpose. This is a tool with fifteen properties visible at once; airy spacing would push half of them below the fold. Group with hairlines and space, not with nested cards.

**Motion must be motivated.** Every animation answers one of: hierarchy, feedback, state change, or spatial continuity. Concretely, the editor animates: panel switches, menu open/close, drag indicators, selection ring appearance, toast entry, and the canvas zoom. It does **not** animate: property value changes, list re-renders, number tickers, or anything on a loop. There are no perpetual animations anywhere in the editor.

`prefers-reduced-motion: reduce` collapses every duration to 0ms and removes all transforms. Wire this once, globally.

### 10.6 Components

Each spec below is the complete definition. Build these as a small internal library in `packages/editor-ui`; do not hand-roll variants per screen.

**Button** — three variants only.

| | Fill | Label | Border | Height | Padding |
|---|---|---|---|---|---|
| `primary` | `--ep-accent` | `#FFFFFF` | none | 32px | 12px |
| `secondary` | `--ep-paper` | `--ep-ink` | 1px `--ep-hairline` | 32px | 12px |
| `ghost` | transparent | `--ep-ink-2` | none | 28px | 8px |

Radius `md`. Label is `label` type, one line, never wraps — if it wraps, shorten the label rather than widening. `:hover` shifts fill by 4% luminance. `:active` applies `translateY(1px)`. `:focus-visible` shows a 2px `--ep-select` ring at 2px offset. `:disabled` is 45% opacity with `cursor: not-allowed`.

**Input / select / number field** — height 28px, radius `sm`, `--ep-panel` fill, 1px `--ep-hairline` border, `body` type. Focus swaps the border to `--ep-select` and adds a 3px ring at 20% alpha. Number fields accept scrub-to-change on horizontal drag of the label, which is the single interaction that makes a properties panel feel professional. Unit selectors sit inside the field on the right, as a bare `caption` dropdown.

**Label + field pairing** — label always above, `gap: 4px`. Never a placeholder as a label. Helper text below in `caption`/`--ep-muted`. Error text below in `caption`/`--ep-danger`, and the field border turns `--ep-danger`.

**Panel section** — a header row (`label`, 28px tall, with the set-property count in `--ep-muted` after the name) and a disclosure chevron. Collapsed by default except the first two. Body padding 12px. Sections are separated by a 1px `--ep-hairline`, never by a gap plus a card.

**Layer tree row** — 26px tall, indent 14px per level, `body` type. Hover shows `--ep-panel` fill plus the `+` and `⋯` affordances. Selected shows `--ep-select` at 12% fill with a 2px left border in `--ep-select`. Drag shows a 2px `--ep-select` insertion line.

**Step tabs** — 30px tall, radius `md`, `--ep-panel` when inactive, `--ep-ink` fill with paper text when active. Drag to reorder with the same insertion line as the layer tree.

**Toolbar** — 40px tall, `--ep-paper`, hairline top border, icon buttons at 32×32 with a 20px glyph.

**Menu / popover** — `--ep-white`, radius `lg`, `--ep-shadow-lg`, 1px hairline, 4px padding, items 28px tall with radius `sm`.

**Toast** — bottom-centre, radius `md`, `--ep-shadow-lg`, auto-dismiss 4s, max 2 stacked. Success and error only; never use a toast for something the user must act on.

**Icons** — one family, Phosphor, `strokeWidth` 1.5 throughout, 20px in toolbars and 16px inline. Never hand-draw an SVG path; if a glyph is missing, compose it from two existing ones or install a second library.

**No emoji anywhere in the editor chrome.** Merchants may put emoji in their popup content; our UI does not.

### 10.7 States — build the whole cycle

The default failure in generated UI is shipping only the successful, populated, static state. Every component below needs all of these before it is done:

| State | Requirement |
|---|---|
| **Loading** | Skeleton blocks matching the final layout's shape. No spinners except on a button mid-action. |
| **Empty** | Composed, with one sentence saying what to do and one primary action. "No campaigns yet — create your first popup." Never a bare "No data". |
| **Error** | Inline and specific. What failed, and what to do. Never a raw exception string. |
| **Offline / save failed** | The editor autosaves; if a save fails, show a persistent amber bar with a Retry, and never silently lose the change. |
| **Disabled** | 45% opacity plus a tooltip explaining *why* it is disabled. A disabled control with no explanation is a dead end. |
| **Focus** | Visible on every interactive element. Keyboard users must always be able to see where they are. |

### 10.8 The canvas backdrop — a specific rule

The area behind the device frames is `--ep-canvas`: `#EFEEEC` light, `#141311` dark. It is **near-neutral, deliberately, while every other surface in the editor is warm.**

The reason: a warm backdrop shifts the perceived hue of everything sitting on it. A merchant judging whether their cream popup looks right against a cream editor will make the wrong call. The canvas is the one place where colour accuracy beats visual warmth, so it steps out of the palette's personality.

Device frames sit on it with `--ep-shadow-md` and a 1px hairline, so the popup's own edge is legible even when the popup background matches the canvas.

### 10.9 Anti-default discipline

These are the specific things not to do, drawn from what generated interfaces reliably get wrong.

- No purple or blue gradient glows on buttons. No gradients in the chrome at all.
- No glassmorphism. This is a dense tool; frosted panels reduce legibility and cost frames.
- No card-in-card. If content is already in a panel, group it with a hairline and space.
- No uppercase micro-labels above every section (see 10.4).
- No infinite/looping animation anywhere.
- No centred empty-state illustrations of abstract shapes. A sentence and a button.
- No second accent creeping in for "variety".
- One verb per action, everywhere. If it is **Delete** in the layer menu, it is **Delete** in the campaign list — not Remove, not Trash.
- No duplicate CTA intent on one screen. One label per action.

### 10.10 Accessibility gates

Enforced, not aspirational.

- Every text/background pair in 10.3 meets **WCAG AA 4.5:1**; non-text indicators meet 3:1. The values in 10.3 are the verified set — if someone adds a colour, it gets checked before merge.
- Focus visible on every interactive element, 2px `--ep-select` at 2px offset.
- Full keyboard operation of the editor: tab order follows visual order, the layer tree is arrow-navigable, every menu opens with Enter and closes with Escape.
- Touch targets 44×44 minimum in any merchant-facing surface; the editor is desktop-only and may use 28–32px controls, but they must still be keyboard reachable.
- Never signal state by colour alone — pair every colour cue with an icon, a label, or a shape.
- `prefers-reduced-motion` honoured globally.

---

## 11. Popup templates

### 11.1 The insight that makes this tractable

The competitor's gallery advertises thirty-four templates. Examined closely, they are **one structural skeleton wearing thirty-four skins** — the same flow (headline → question → two buttons → visible "No thanks"), re-photographed and re-coloured.

So do not build thirty-four templates. Build **skeletons** and **skins**, and let the gallery be their product.

```
Template = Skeleton (structure, steps, elements, logic)
         × Skin      (imagery, colour mapping, type scale, layout treatment)
```

A new skin is a data file: an image set, a token mapping, and a layout variant. It is not new code. This is how the gallery grows to thirty-plus without thirty-plus builds, and it is why the token system in Section 5.4 has to be correct first.

### 11.2 Skeletons — build these

| Skeleton | Steps | Capture |
|---|---|---|
| `plain_email` | Email → Reward | Email |
| `email_sms` | Email → Phone → Reward | Both, phone after email |
| `quiz_email` | Question → Email → Reward | Email + zero-party answer |
| `game_email` | Game → Email → Reward | Email |
| `game_quiz_email_sms` | Game → Question → Email → Phone → Reward | Everything — the full production flow |
| `exit_offer` | Email → Reward, exit-intent triggered | Email |

Six skeletons cover every template in the competitor's gallery. Phone always comes **after** email so an abandon at the phone step still leaves you the email.

### 11.3 Skin definition

```ts
type Skin = {
  id: string;
  name: string;                 // "Loomhaus", "Nocturne", "Sunbeam"
  skeleton: SkeletonId;
  layout: "split_image" | "image_top" | "full_bleed" | "card_center" | "banner";
  palette: {                    // maps to ThemeTokens, overridden by the merchant's brand
    text: string; background: string; accent: string; accentForeground: string;
  };
  fonts: { display: FontRef; body: FontRef };
  radius: number;
  assets: { hero?: string; pattern?: string; mask?: string };
  copy: CopySet;                // real copy, never lorem
  thumbnail: string;
};
```

**Every skin must:** use only theme tokens, render correctly at 360px wide, contain a visible text dismissal beyond the `×`, set `closeButton.delayMs` to 0, include a complete `consent_block` on any phone step, and ship copy a merchant could publish unedited.

### 11.4 Launch gallery

Ship **six skeletons × five skins each = thirty templates**, matching the competitor's gallery depth on day one at a fraction of the work.

The five launch skins, chosen to be visually distinct rather than five variations of one idea:

| Skin | Layout | Character |
|---|---|---|
| `studio` | `split_image` | Photography left, content right. The default. |
| `nocturne` | `full_bleed` | Dark, image behind a scrim. High contrast. |
| `sunbeam` | `image_top` | Bright, warm, product photo above the fold. |
| `plainspoken` | `card_center` | Type-only, no imagery. Fastest to configure, works on any store. |
| `strip` | `banner` | Bottom banner. Low-interruption, for stores that refuse modals. |

**Badging.** The gallery is ordered by what we want chosen, and the badge does the persuading: `quiz_email` first and preselected with **Highest signup rate**, `game_email` with **Most popular**, `plain_email` with **Fastest to set up**. Do not copy the competitor's practice of badging the plain form "Not recommended" — badge it honestly. Merchants notice condescension.

### 11.5 Popup typography — a deliberate exception

The editor uses Geist. **Popup defaults use Inter**, and that is not an oversight.

The popup renders on an unknown storefront, in front of a shopper who did not ask for it, and its job is a legible sentence and a working form field. Inter is available everywhere, hints well at small sizes on Windows, and is the safest possible default under `all: revert`. The merchant will usually replace it with their brand font within the first minute anyway — the default only has to be safe, not expressive.

### 11.6 Game visual language

Games inherit the merchant's theme tokens. Beyond that:

- **Geometric primitives only.** Circles, rounded rectangles, simple polygons. No illustrated characters, no mascots, no licensed-looking art. This keeps every game themeable, keeps chunks under budget, and avoids any resemblance to the titles that inspired the two skill games.
- **Two colours plus one neutral per game**, drawn from the merchant's tokens: `accent` for the interactive element, `text` for structure, `background` for the field.
- **Motion is the product.** The reveal is the whole point — spend the animation budget there and nowhere else. Every game's terminal animation lands within its stated duration and is skippable.
- **One visible affordance at a time.** The visitor should never wonder what to tap. Highlight the single next action; dim everything else.
- **Never obscure the close button.** A game that hides the exit is a dark pattern and an App Store risk.

---
## 12. Triggers, targeting and frequency

### 12.1 Trigger types

A campaign holds an array of triggers. Any one firing opens the popup. Store on `campaigns.triggers`.

```ts
type Trigger =
  | { kind: "time_delay"; seconds: number; devices: DeviceScope }
  | { kind: "scroll_depth"; percent: number; devices: DeviceScope }
  | { kind: "exit_intent"; devices: "desktop" }
  | { kind: "fast_scroll_up"; devices: "mobile"; minVelocity: number }
  | { kind: "idle"; seconds: number; devices: DeviceScope }
  | { kind: "element_click"; selector: string; devices: DeviceScope }
  | { kind: "page_count"; pages: number; devices: DeviceScope }
  | { kind: "cart_value"; comparator: "gte" | "lte"; amount: number; devices: DeviceScope }
  | { kind: "add_to_cart"; devices: DeviceScope }
  | { kind: "custom_event"; eventName: string; devices: DeviceScope };

type DeviceScope = "all" | "mobile" | "desktop";
```

Notes on the less obvious ones:

- **`exit_intent`** is desktop only — `mouseout` with `clientY <= 0`. It does not exist on touch devices.
- **`fast_scroll_up`** is the mobile equivalent of exit intent. Track scroll velocity over a 200 ms window; fire when upward velocity exceeds `minVelocity` (default 900 px/s) after the visitor has scrolled at least 25% down the page. This one detail is worth copying — competitors ship it and it is the only credible mobile exit signal.
- **`element_click`** uses a CSS selector supplied by the merchant, delegated from `document`. Guard against selectors that match hundreds of nodes.
- **`custom_event`** listens for `window.dispatchEvent(new CustomEvent("ep:<name>"))`, giving developers an escape hatch without a new release.

### 12.2 Smart trigger — v1 and v2

**v1: do not build a predictive model.** You have no traffic to train on. Attempting it at this stage produces a model worse than a fixed delay, at high cost.

Instead ship **Auto delay**: a per-shop delay chosen from that shop's own observed data.

```
For each shop, nightly:
  For delay buckets [2s, 4s, 6s, 8s, 11s, 15s]:
    submit_rate = submits / impressions for sessions where the popup showed in that bucket
  Choose the bucket with the highest submit rate, subject to n ≥ 200 impressions.
  Below that threshold, use 6 seconds.
```

This is a bandit with a nightly update, it is about 80 lines, it is explicable to a merchant, and it will beat a hand-picked delay on most stores.

Record `assignedDelayBucket` on every impression so the calculation is possible. **Do this from day one**, even before the optimiser exists — otherwise there is no history to compute from when you turn it on.

v2, once a shop has meaningful volume, is a real model on session features. Out of scope here.

### 12.3 Targeting rules

Stored on `campaigns.targeting` as a rule tree using the same `Condition` shape as 5.7 plus:

```ts
| { op: "path_matches"; pattern: string }          // glob
| { op: "page_type"; is: string }
| { op: "referrer_domain"; is: string }
| { op: "utm"; key: string; value: string }
| { op: "country"; in: string[] }
| { op: "cart_total"; comparator: "gte" | "lte"; amount: number }
| { op: "time_window"; startHour: number; endHour: number }   // shop timezone
| { op: "logged_in" }
```

Merchant UI is a simple rule builder: *Show this popup when — all / any of — [rule] [rule] +Add rule*. No nesting deeper than one level in v1.

### 12.4 Frequency capping

Two rules, both stored on `campaigns.frequency`, both evaluated client-side:

| Rule | Default | Meaning |
|---|---|---|
| `reshowAfterCloseDays` | 5 | If this visitor closed this campaign, do not show it again for N days |
| `suppressIfAnyPopupSeenDays` | 1 | If the visitor saw **any** of this shop's popups in the last N days, show nothing |

The second is a **global cross-campaign budget** and is the difference between a polite app and an annoying one. It is enforced against `__ep_state.lastPopupAt`, not per-campaign state. Build it.

Additional hard-coded caps, not merchant-configurable:

- Never show more than once per session
- Never show to a visitor who already converted on this campaign
- Never show within 2 seconds of a previous popup closing

Also add `preloadImages` (toggle, default false): when on, wait for the popup's first-step images to load before firing the trigger, so the popup never appears half-rendered.

---

## 13. Rewards and discount codes

### 13.1 Reward kinds

`percentage`, `fixed_amount`, `free_shipping`, `message_only`. Stored in the `rewards` table (4.3) and referenced by id from games, actions and steps.

### 13.2 Code modes — both are supported

The merchant chooses per reward.

**`unique`** — a single-use code generated per subscriber.

- Format: `<PREFIX>-<8 chars from Crockford base32, ambiguous characters removed>` e.g. `WELCOME-7HG2KX4M`
- Created via Admin GraphQL `discountCodeBasicCreate` with `usageLimit: 1`, `appliesOncePerCustomer: true`
- Written to `issued_codes` with the Shopify discount id
- Prevents sharing on coupon sites; enables exact per-person attribution
- Requires cleanup — see 12.5

**`shared`** — one code for the whole campaign, e.g. `WELCOME10`.

- Created once at reward save time, reused for every subscriber
- Still written to `issued_codes` per subscriber so attribution and reporting work
- Simplest, but it leaks to coupon aggregator sites within days on any store with traffic

Default new rewards to `unique`. Explain the trade-off in the UI in one sentence.

### 13.3 Generation timing

Generate the code **at capture time, synchronously**, before responding to the storefront. The visitor is looking at a loading spinner expecting a code; a queued job that resolves two seconds later is a bad experience and a support ticket.

Mitigations for Shopify API latency and rate limits:

- Maintain a **pre-generated pool** per reward: a background job keeps 50 unused codes ready in `issued_codes` with `subscriber_id = null`. Capture claims one with `UPDATE … WHERE subscriber_id IS NULL … LIMIT 1 RETURNING *` inside a transaction, using `FOR UPDATE SKIP LOCKED`.
- If the pool is empty, fall back to a synchronous create with a 3-second timeout.
- If that fails, return the reward with `code: null` and `pendingCode: true`, show the visitor "Your code is on its way by email", and deliver it through the Klaviyo profile property. **Never show an error to the visitor at this point** — you already have their email; the transaction succeeded.

### 13.4 Returning visitors

A visitor who already subscribed and submits again must receive **their existing code**, not a new one. Look up `issued_codes` by `subscriber_id` and `reward_id` and return the most recent unexpired code. This fixes defect D7.

### 13.5 Expiry and cleanup

- `expires_after_hours` sets `endsAt` on the Shopify discount and `expires_at` on `issued_codes`
- A nightly job deletes Shopify discounts that are expired **and** unredeemed, and marks the rows. Unbounded discount creation degrades a merchant's admin over months — competitors ship an explicit "delete old single-use discounts" setting because this becomes a real problem.
- Never delete an `issued_codes` row; it is attribution history. Delete only the Shopify-side object.

### 13.6 Applying the code

Return `applyUrl` as `https://<shop-domain>/discount/<CODE>` — Shopify applies the discount to the cart and redirects. Offer three actions on the reward step: **Copy code**, **Shop now** (navigates to `applyUrl`), and **Continue shopping** (closes and applies the code silently via a hidden fetch of `applyUrl`).

---

## 14. Integrations

### 14.1 Shopify

**Scopes.** The app currently requests only `read_themes`. Update `shopify.app.toml` and `.env.example`:

```
scopes = "read_themes,write_discounts,read_discounts,write_customers,read_customers,read_orders,read_products"
```

Adding scopes forces a re-authorisation prompt for existing installs. Do it **once**, early, before there are many merchants. Handle `app/scopes_update` (the webhook is already wired).

For reference, the permissions the market-leading competitor actually holds on a live store, as shown on Shopify's app permissions page: **Customers** (view + edit), **Orders** (view + edit), **Discounts** (view + edit), **Store analytics** (view + edit), **Online Store** (view), **Products** (view), **Other data** (view). The scope list above matches that, minus analytics write, which we do not need.

**Customer tagging.** Modelled on the competitor's Edit Shopify Integration modal, which is the correct shape:

| Setting | Default | Behaviour |
|---|---|---|
| Tag customers | on | Add tags to Shopify customers created from a popup signup |
| Tag driven orders | on | Add tags to orders that used one of our discount codes |
| Tag customer country | `dont_tag` | Add the two-letter country code as a tag |

The country setting is a three-way select: **Don't tag** · **Geographic country (from IP address)** · **Storefront country (from Shopify)**. These are genuinely different answers — where the person physically is versus which market they are buying in — and they disagree often enough to matter. Offer both.

Tag format: `email-popup`, `email-popup:<campaign-slug>`, `email-popup:game:<gameId>`, and the country code. Keep tags short; Shopify has practical limits and merchants filter on them.

Tagging runs as a background job (`sync_jobs` type `shopify_tag`), never on the capture path.

**Order attribution.** Subscribe to `orders/create` and `orders/paid`:

1. If the order used one of our codes → `attribution_type = "code"`, link the `issued_codes` row, set `redeemed_at`, `redeemed_order_id`, `redeemed_order_total`
2. Else if the order email matches a subscriber captured within the last 30 days → `attribution_type = "signup_window"`
3. Else if the order email matches a visitor recorded in the holdout → `attribution_type = "holdout_control"`

Write to `attributed_orders`. This table is what makes the revenue numbers and the holdout comparison possible.

**Note:** `orders/create` and `orders/paid` require the `read_orders` scope, and for stores over a certain age Shopify treats order data as protected customer data requiring approval for public apps. Since the app is currently for private use this is not blocking, but flag it before any public listing.

### 14.2 Klaviyo

The existing `lib/klaviyo.server.ts` is a good foundation. Extend it.

**Fix first (defect D1):** encrypt the API key. AES-256-GCM, key from `ENCRYPTION_KEY`, store `iv:ciphertext:tag` in `api_key_ciphertext`. Add a one-off migration script that encrypts existing plaintext values.

**Split the lists.** Currently `klaviyo_accounts` has a single `list_id`. Add:

```sql
alter table klaviyo_accounts
  add column if not exists email_list_id text,
  add column if not exists email_list_name text,
  add column if not exists sms_list_id text,
  add column if not exists sms_list_name text;
```

The merchant configures both in a **Configure Klaviyo** modal, with this exact behaviour and this exact help text:

> *Choose the lists to send contacts to. If you leave a list blank, no consent will be given to that channel.*

**This is consent modelled as data rather than as a checkbox, and it is the correct architecture.** The list binding *is* the consent record. An empty SMS list means no SMS consent is transmitted and nothing is sent, structurally. It is impossible to accidentally SMS someone who only gave you an email.

**Per-popup override.** A variant may override the global list binding. Store on the document's `settings`. Resolution order: variant override → shop default → nothing.

**Profile payload.** Extend the existing bulk subscription job to send:

- `email`, `phone_number`, `first_name`, `last_name`
- `subscriptions.email.marketing.consent = "SUBSCRIBED"` only when `email_consent`
- `subscriptions.sms.marketing.consent = "SUBSCRIBED"` only when `sms_consent` **and** the explicit checkbox was ticked
- Custom properties: `ep_campaign`, `ep_variant`, `ep_game`, `ep_reward_code`, and every quiz answer as `ep_answer_<questionKey>`

Quiz answers as Klaviyo profile properties are the entire point of collecting zero-party data — they are what the merchant segments and personalises on. Without this the quiz is decoration.

**Events.** Also send a Klaviyo event `Email Popup Signup` with the campaign, variant, game and reward as properties, so merchants can trigger flows directly off it.

### 14.3 Integration configuration UI

Each integration card gets **Edit** and **Disable**. Edit opens a modal with an **explicit Save button** — not autosave.

This differs deliberately from the rest of the admin, which autosaves. An autosaved half-configured integration would begin syncing real customer data mid-edit. Destructive-by-default surfaces get a confirmation step.

### 14.4 Deferred integrations

Postscript, Attentive, Omnisend, Sendlane, Dotdigital, Bluecore, Listrak. Build the integration abstraction now so adding one is a driver file, but ship only Klaviyo in v1. Klaviyo covers the large majority of the Shopify DTC market.

---
## 15. Analytics — every statistic

The merchant asked for "details on every single stat". This section is the complete list. Everything here is computable from the tables in Section 4.

### 15.1 Definitions — agree these once and never change them

Ambiguous metric definitions are how analytics products lose merchant trust. Write these into the code as named constants and show them in tooltips.

| Metric | Definition |
|---|---|
| **Impression** | The popup became visible on screen. Not armed, not eligible — visible. |
| **Unique impression** | First impression for a visitor, per campaign, per day |
| **Open** | Popup reopened via the floating button after a dismissal |
| **Close** | Popup dismissed without submitting |
| **Submit** | A successful capture, i.e. at least one contact field stored |
| **Email captured** | A submit containing a valid email |
| **SMS captured** | A submit containing a valid phone **and** explicit SMS consent |
| **Submit rate** | submits ÷ impressions |
| **Email rate** | emails captured ÷ impressions |
| **Game start** | Visitor made the first interaction with a game |
| **Game complete** | Game reached a terminal state |
| **Game completion rate** | game completes ÷ game starts |
| **Step view** | A step became visible |
| **Step advance** | Visitor moved from that step to the next |
| **Step drop-off** | 1 − (advances ÷ views) |
| **Code issued** | A discount code was handed to a visitor |
| **Code redemption rate** | codes redeemed ÷ codes issued |
| **Attributed order** | An order linked to a subscriber by code or signup window |
| **Attributed revenue** | Sum of `order_total` for attributed orders |
| **Revenue per impression** | attributed revenue ÷ impressions |
| **Exposed session** | A session eligible for a campaign and not in the holdout |
| **Holdout session** | A session eligible for a campaign and deliberately shown nothing |

### 15.2 Fixing the two broken counters first

**Impressions (defect D3).** Currently incremented at arm time, before the trigger fires — so every visitor who leaves during the delay is counted. This deflates every rate in the product. Move the increment to the moment the popup element is attached and painted; use an `IntersectionObserver` or a `requestAnimationFrame` after append to be certain.

**Uniques (defect D4).** Currently incremented on every page load. Correct behaviour: increment only when `__ep_state.campaigns[id].lastSeenAt` is absent or older than the start of today in the shop's timezone.

Both fixes will make the numbers look worse than they do today. That is correct — the current numbers are wrong. Note it in the release so nobody panics.

### 15.3 Dashboard (embedded)

Route `app._index.tsx`. Date range selector using the existing `DATE_PRESETS`, plus a **Compare to** previous period.

**Headline tiles** — each with the value, the period-over-period delta, and a sparkline:

1. Emails captured
2. SMS captured
3. Submit rate
4. Attributed revenue
5. **Incremental revenue** (holdout-derived, Section 16.4) — make this the largest tile

**Chart:** daily captures, stacked email and SMS, with impressions on a secondary axis.

**Campaign table:** name, status, impressions, submits, submit rate, emails, SMS, codes issued, attributed revenue, and a trend arrow. Sortable, exportable to CSV.

### 15.4 Game performance report — build this one properly

This is the report that justifies the product's positioning. No competitor has it, because no competitor has enough games to make the comparison worth building.

Route `app.reports.games.tsx`.

| Column | Source |
|---|---|
| Game | `daily_variant_facts` joined via the variant's document |
| Impressions | sum |
| Game start rate | game_starts ÷ impressions |
| Completion rate | game_completes ÷ game_starts |
| Submit rate | submits ÷ impressions |
| Email rate | emails ÷ impressions |
| Revenue per impression | attributed revenue ÷ impressions |
| Median time to complete | derived from `game_start` → `game_complete` timestamps |

Split by **device** (mobile / desktop) and by **visitor type** (new / returning). Both splits materially change which game wins, and the merchant needs to know that.

Add a plain-language conclusion line at the top, computed server-side, for example:

> *On mobile, Scratch Card converts 23% better than Spin the Wheel for new visitors. On desktop they are within noise.*

Only render that sentence when both games have at least 300 impressions in the range. Otherwise say *"Not enough data yet — needs about N more impressions."*

To compute the game for a variant, store a denormalised `primary_game_id` column on `variants`, written whenever the document is saved. Do not parse JSON documents at report time.

### 15.5 Funnel report

Route `app.reports.funnel.tsx`. Per variant, per step, in order:

```
Impression      12,480   100%
Game start       9,210    73.8%   ▼ 26.2% dropped
Game complete    8,455    91.8% of starts
Email step       8,455    ▼ 0%
Email submit     3,102    36.7%
Phone step       3,102
Phone submit     1,455    46.9%   ▼ 53.1% dropped
Reward shown     3,102
```

Show absolute counts, conversion at each hop, and the drop-off percentage. Highlight the largest drop in the flow — that is the merchant's action item.

### 15.6 Revenue and attribution reports

**Attributed orders** — orders from people who signed up through a popup, whether or not they used the code. Columns: order, date, subscriber email, campaign, variant, game, code used, order total.

**Driven orders** — orders that actually used one of our discount codes. Strictly smaller than attributed. Ship both; the difference between them is the merchant's question about how much credit to give the popup, and showing both is honest.

**LTV report** — per subscriber, total attributed revenue and order count since capture, bucketed by capture month, campaign and game. Answers "which game brings the best customers, not just the most emails" — a question a merchant will eventually ask, and one where an unexpected answer is genuinely valuable.

**Code performance** — per reward: issued, redeemed, redemption rate, revenue, average order value, and a comparison against the store's baseline AOV.

### 15.7 Zero-party data reports

**Answers report** — per question, the distribution of answers, from `answer_facts`.

**Performance by answer** — submit rate and revenue per impression grouped by answer. This is where a merchant discovers that people shopping "for someone else" convert at twice the rate, and then builds a flow around it.

### 15.8 Filters available on every report

Date range · Compare to previous period · Campaign · Variant · Game · Device (mobile/desktop/tablet) · New vs returning visitor · Country · UTM source / medium / campaign · Page type.

### 15.9 Export

Every report exports to CSV. Large exports (over 5,000 rows) run as a background job and are emailed as a link. Never stream a 100 MB CSV from a request handler.

### 15.10 Performance rules

- Reports read only the `daily_*_facts` tables. **Never scan `subscribers` or `attributed_orders` in a dashboard query.**
- For LTV and attribution, build a nightly-refreshed materialised view.
- Every report query must be under 400 ms at 10 million subscriber rows. Test with generated data before launch; do not discover this in production.
- Cache report responses for 5 minutes per shop and range.

---

## 16. A/B testing and the holdout

### 16.1 A/B tests

Creating a second variant on a campaign starts a test. Traffic splits by `traffic_weight`, assignment is sticky per visitor (6.7).

Merchant UI, on the campaign page:

```
Testing 2 variants · Started 17 Aug
  Variant A   50%   Spin the Wheel     4% probability to win     [Pick as winner]
  Variant B   50%   Mystery Box       96% probability to win     [Pick as winner]
  + Add test variant                          Pick a winner to start a new test
```

One test per campaign at a time. Picking a winner ends the test, archives the loser, sets `traffic_weight = 100` on the winner, and records the outcome in `ab_tests`.

### 16.2 Statistics — use Bayesian, not p-values

Report **"probability to win"**, not statistical significance. Reasons: merchants understand it, it does not require choosing a sample size in advance, it degrades gracefully with small samples, and it does not tempt anyone to peek at a p-value and stop early.

Implementation for a conversion-rate metric:

```
For each variant: posterior = Beta(1 + submits, 1 + impressions - submits)
Draw 50,000 samples from each posterior
P(variant wins) = fraction of draws where that variant's sample is highest
```

50,000 draws is fast enough to compute on request in Node. Cache for five minutes.

**Outcome states — ship all four:**

| State | Condition |
|---|---|
| **Ongoing** | Below `minimum_sample_per_variant` (default 1,000 impressions each) |
| **Winner** | One variant above 95% probability to win |
| **Inconclusive** | Sample threshold met, 14 days elapsed, no variant above 95% |
| **Stopped** | Merchant ended it manually |

**"Inconclusive" is not a failure state and must not be hidden.** Forcing a winner out of noise is how merchants lose faith in testing. Say plainly: *"These two performed about the same. Either is fine — pick the one you prefer."*

### 16.3 Test history

Route `app.ab-tests.tsx`. A permanent log: test name, campaign, dates, variants, outcome, winner. It doubles as an experiment journal, which is genuinely useful to merchants six months later.

### 16.4 The holdout — build this on day one

A fixed percentage of eligible traffic (default 5%, merchant-configurable 0–50%) is deliberately never shown a popup. Their orders are still tracked.

```
Incremental orders  = exposed_order_rate  − holdout_order_rate,  × exposed_sessions
Incremental revenue = exposed_rev_per_session − holdout_rev_per_session, × exposed_sessions
```

Present it exactly like this:

> **Incremental revenue added: $47,969**
> Visitors who saw a popup: $497,118 from 75,801 sessions
> Visitors who did not: $449,149 from 71,028 sessions
> **+10.7% lift**

**Why this matters more than any other feature in the product.** Every competitor reports attribution — "these orders came from people who signed up". That number is inflated, because many of those people would have bought anyway. A holdout gives the *true* incremental number. It is the only honest answer to "is this app actually making me money", and a merchant looking at a credible incremental-revenue figure cannot cancel without consciously giving it up.

It is inexpensive to build now. **It is impossible to add retroactively** — you cannot invent a control group for last quarter. Build it in Phase 0.

Guard rails:

- Holdout membership is sticky per visitor per campaign, forever
- Show a confidence interval, not just a point estimate; suppress the headline number below 1,000 sessions per arm and say *"Collecting data — about N more sessions needed"*
- Warn if the merchant sets the holdout above 10%: *"You are giving up popups for 1 in 10 visitors to measure this. 5% is usually enough."*
- Never let the holdout figure be negative-and-hidden. If the popup is losing money on a store, show it. That honesty is the feature.

---
## 17. Screenshot → popup import

The merchant uploads a screenshot or exported design image of a popup and we generate an editable popup step from it.

This is deliberately **not** a Figma file parser. Parsing Figma means writing a translator for Figma's format. Reading an image means handing it to a vision model and asking for our own JSON. The second is dramatically cheaper, works for anyone with a picture, and requires no Figma account.

### 17.1 Flow

1. Editor → step `⋯` → **Generate from image**
2. Merchant uploads PNG or JPG, max 8 MB
3. Image stored in Supabase Storage under `shop_id/imports/`
4. Server calls a vision model with the image, the shop's current `ThemeTokens`, and the `PopupDocument` element schema, requesting a single step's `content` tree
5. Response validated with the zod validator; invalid output is retried once with the errors appended to the prompt, then fails cleanly
6. Extracted colours are offered as new theme tokens: *"We found 3 colours in this image. Add them to your theme?"*
7. Result is inserted as a new step in draft state, with a banner: **"Generated from your image — review before publishing"**
8. **Regenerate** button, and full undo

### 17.2 Prompt contract

The model must return only JSON matching `ElementNode`. Constraints stated in the system prompt:

- Use only element types from the supplied list
- Reference theme tokens by name; never emit raw hex except in `customCss`
- Prefer `container` with flex layout over absolute positioning
- Every `image` must have non-empty `alt`
- Any capture field must be the correct typed input element, never a generic text input
- Maximum tree depth 6, maximum 40 nodes
- Output must parse as JSON with no commentary

### 17.3 Honest expectations

Set them in the UI. What comes out well: structure, layout, text content, colours, button shapes, rough spacing. What needs correction: exact fonts, fine spacing, and images — a screenshot is flattened, so photos arrive as cropped bitmaps and the merchant must re-upload the real asset.

Label it **"a starting point"**, never "pixel-perfect". A designer rebuilding these by hand today will consider 90% automatic an enormous win; the same designer told "pixel-perfect" will file a bug about a 3 px gap.

### 17.4 Figma starter kit — deferred, but design for it

Not in v1. When it comes, the shape is: we publish a Figma template file with correct frame dimensions (390×844 mobile, 1280×800 desktop) and named layers matching our element types, the designer works inside it, and the same import pipeline reads a **constrained** input and therefore produces much better output.

Nothing in v1 should make this harder later. Specifically: keep the import pipeline's input as "an image plus optional structured hints", so a Figma export can supply hints without a new pipeline.

### 17.5 Cost control

Cache by image hash. Rate limit to 20 generations per shop per day. Log token spend per shop. Show remaining quota in the UI.

---

## 18. Admin surfaces

### 18.1 Navigation (embedded)

Update `NavMenu` in `app/routes/app.tsx`:

```
Dashboard · Campaigns · Reports · A/B Tests · Subscribers · Integrations · Settings · Plans
```

`Reports` is a submenu: Overview · Games · Funnel · Attributed orders · Driven orders · Answers · LTV · Code performance.

### 18.2 Campaign page

Route `app.campaigns.$id.tsx`, rewritten. Sections:

- Header: name, status pill, Live toggle, `⋯` (Duplicate, Archive, Delete)
- **Variants** — cards with thumbnail, name, traffic %, last edited, **Edit** (opens the editor window), **Preview**, `⋯`
- **A/B test** panel when more than one variant
- **Triggers** — list with add/edit/remove
- **Targeting** — rule builder
- **Frequency** — the two cap fields
- **Holdout** — percentage with the warning above 10%
- **Performance** — the campaign's own tiles and chart

### 18.3 Settings

Extend `app.settings.tsx`:

- **Popups** — the merchant's master pause (6.10.3). First card on the page, above everything else.
- **Store** — name, legal name, terms URL, privacy URL, **Import from storefront**
- **Compliance** — the blocking confirmation described in 18.3
- **Default logo**
- **Appearance** — Shadow DOM toggle, **defaulted off** (isolation is `all: revert` per 6.9), with the honest trade-off help text from 6.9
- **Data** — retention period, export all subscribers, delete all subscribers
- **Housekeeping** — delete expired unredeemed discount codes (default on)
- **Timezone** — dashboard timezone
- **Developer** — custom event names, `Execute code on signup` JS hook with documented scope (`email`, `phone`, `name`, `answers`, `campaign`, `variant`, `game`, `code`)

### 18.4 Subscribers

Extend the existing list with columns for campaign, variant, game, answers, consent state, Klaviyo sync status, code issued, and attributed revenue. Add filters and CSV export. Add a per-row detail drawer showing the full `consent_snapshot` — this is what you open when a complaint arrives.

---

## 19. Security, privacy and compliance

### 19.1 Secrets

`SHOPIFY_API_SECRET`, `SUPABASE_SERVICE_ROLE_KEY`, `ENCRYPTION_KEY`, `EDITOR_TOKEN_SECRET`, `VISION_API_KEY`.

Rules: never in client bundles, never logged, never returned by an API. The Supabase **service role key** is a full-database credential — it must exist only on the server. Audit the client bundle for it in CI.

### 19.2 Storefront endpoint hardening

All `/apps/proxy/*` routes are public. They must:

- Verify the Shopify app proxy HMAC (already done via `authenticate.public.appProxy`)
- Rate limit — capture: 5/hour/visitor and 300/minute/shop; track: 60/minute/visitor; error: 3/day/visitor
- Validate every field; never trust `campaignId`, `variantId` or `rewardId` from the client without confirming they belong to the shop
- Never reflect input into responses
- Cap request body size at 32 KB

### 19.3 Consent — this is a legal requirement, not a feature

**Fix defect D5 immediately.** The current code infers SMS consent from the presence of a phone number. That is not consent. In the United States, sending marketing SMS without prior express written consent carries statutory damages of **$500–$1,500 per message** under the TCPA.

Required implementation:

1. **Shop-level fields, collected once:** legal business name, terms of service URL, privacy policy URL. All three mandatory before any SMS-capable campaign can be published.
2. **A blocking confirmation** in Settings: an unticked checkbox reading *"I have checked these fields and confirm they are correct"*. Publishing an SMS campaign is blocked until it is ticked. This is a liability-shifting mechanism and it is also genuinely useful — it makes the merchant read the fields.
3. **Auto-composed consent text**, rendered by the `consent_block` element, assembled from those shop fields. Merchants must not be able to delete it from a phone-capture step; the validator rejects such a document.
4. **An explicit, unticked-by-default checkbox** for SMS consent. The capture endpoint rejects `consent.sms = true` when `smsCheckboxChecked` is false.
5. **`consent_snapshot`** stored verbatim on the subscriber: the exact text shown, the checkbox states, timestamp, IP, user agent. Append-only.
6. Email consent may be implied by submission where the form clearly states its purpose, which is the ordinary standard — but store the snapshot for email too.

Default consent copy (merchant-editable, with the placeholders auto-filled):

> By providing your phone number and clicking the button, you agree to receive recurring automated marketing text messages from {{legal_name}} at the number provided. Consent is not a condition of purchase. Message and data rates may apply. Message frequency varies. Reply HELP for help, STOP to unsubscribe. See our {{terms_url}} and {{privacy_url}}.

### 19.4 GDPR / CCPA

The three mandatory webhooks already exist. Make them actually complete:

- `customers/data_request` — assemble everything held for that email across `subscribers`, `issued_codes`, `attributed_orders`, `answer_facts` and return it within 30 days
- `customers/redact` — hard-delete the subscriber row, null out `subscriber_id` on related rows, and remove the profile from Klaviyo via their API
- `shop/redact` — delete all data for the shop, 48 hours after receipt

Add a merchant-facing **Delete all subscriber data** control with a typed-confirmation dialog.

### 19.5 Data retention

Defaults, all merchant-configurable within limits:

| Data | Retention |
|---|---|
| Subscribers | Until deleted by the merchant |
| `client_errors` | 30 days |
| `variant_revisions` | Most recent 50 per variant |
| `webhook_events` | 90 days |
| Raw import images | 30 days |
| Daily fact tables | Indefinite (they contain no personal data) |

### 19.6 What we never collect

Never store from the storefront: full page HTML, form values other than our own fields, other apps' cookies, session recordings, mouse movement, or the logged-in customer's email from Liquid. Collect the minimum that makes the product work.

### 19.7 Accessibility

WCAG 2.1 AA for both the popup and the admin. Concretely: focus trap and restore, Escape to close, visible focus rings, 4.5:1 contrast enforced by an editor warning when a token pair fails, `aria-live` for game outcomes and form errors, every game completable by keyboard, and `prefers-reduced-motion` respected everywhere.

The editor should **warn, not block**, on a contrast failure — a merchant with a deliberate brand choice should not be stopped, but should be told.

---
## 20. Testing

### 20.1 Required automated tests

| Area | What |
|---|---|
| Schema | Zod validator accepts every skeleton and skin and rejects: two placeholders, missing alt text, phone step without consent block |
| `resolveOutcome` | `always` returns the key; `weighted` matches expected distribution over 100k seeded draws within 1%; `tiers` picks correct tier and falls back |
| Bucketing | `hash(vid+campaign)` is stable across calls; variant split within 1% of configured weights over 100k ids |
| Renderer | Snapshot the DOM for every skeleton × skin combination at both breakpoints |
| Design tokens | Every foreground/background pair in Section 10.3 meets WCAG AA (4.5:1 text, 3:1 non-text); the check runs in CI and fails the build on a new failing pair |
| Games | Each game mounts, emits `start` then `complete`, and `destroy()` leaves zero listeners and zero pending frames |
| Capture endpoint | Rejects invalid email, rejects SMS consent without checkbox, dedupes on repeat, returns the existing code for a returning subscriber |
| Rate limiting | Enforced per visitor and per shop |
| Bayesian stats | Known inputs produce known probabilities within tolerance |
| Holdout maths | Synthetic data produces the expected lift figure |
| Discount pool | Concurrent claims never issue the same code twice |
| Kill switch | Global off, per-shop off, and version pinning each take effect within one cache cycle; a failed eligibility request results in nothing rendered |
| Kill switch access control | A valid Shopify merchant session receives 403 on every `/ops/*` route; no merchant-facing response exposes kill-switch state as a writable field |
| Layer isolation | Disabling a shop from `/ops` leaves `popups_paused_by_merchant`, every `campaigns.status` and every Live toggle byte-identical; the merchant's master pause leaves `popups_disabled` untouched; lifting either restores the previous state exactly |
| Delivery gate order | For all 16 combinations of the four layers, `resolveDelivery` returns the expected `enabled` and `reason` |
| CSS isolation | A fixture page with hostile theme CSS (`* { font-size: 30px !important }`, aggressive resets, high z-index overlays) leaves the popup visually unchanged |

### 20.2 Required manual tests before any release

1. Install on a clean development store, complete onboarding, publish a campaign, see it live
2. Test on **Dawn plus two other themes**, at least one paid theme with heavy custom CSS
3. Test on a real iPhone and a real mid-range Android — not just a resized desktop browser
4. Complete every game on touch and on keyboard
5. Verify the discount code actually applies at checkout
6. Verify the Klaviyo profile appears with the right consent flags and quiz answers
7. Verify the Shopify customer receives the right tags
8. Verify the popup does not appear in the theme editor preview
9. Verify Lighthouse performance on a product page is unchanged with the app installed versus uninstalled
10. Uninstall and confirm nothing is left on the storefront
11. Flip the kill switch for the test shop and confirm the popup disappears with no console error and no visual trace, and that the merchant's own toggle still reads Live
11a. Use the merchant master pause and confirm popups stop, the paused banner appears, and every campaign status is unchanged when resumed
12. Confirm an ineligible visitor (frequency-capped or in the holdout) downloads the launcher only — check the network tab for the absence of `app.js`

### 20.3 Load targets

- Capture endpoint: 300 requests/second sustained per shop without error
- Campaigns endpoint: p95 under 120 ms with cache warm
- Dashboard: under 400 ms at 10 million subscriber rows

Generate the 10-million-row dataset and test against it **before launch**, not after a merchant reports it.

---

## 21. Environment and configuration

Add to `.env.example`:

```
# existing
SHOPIFY_API_KEY=
SHOPIFY_API_SECRET=
SHOPIFY_APP_URL=
SCOPES=read_themes,write_discounts,read_discounts,write_customers,read_customers,read_orders,read_products
SUPABASE_URL=
SUPABASE_SERVICE_ROLE_KEY=
DATABASE_URL=

# new
ENCRYPTION_KEY=              # 32-byte base64, AES-256-GCM, for Klaviyo keys
EDITOR_TOKEN_SECRET=         # 32-byte random, signs editor JWTs
VISION_API_KEY=              # screenshot import
VISION_MODEL=                # model identifier
ASSET_BASE_URL=              # Supabase Storage public base
SENTRY_DSN=                  # optional
LOG_LEVEL=info
```

Also update `shopify.app.toml` scopes to match, and re-run `shopify app config push`.

---

## 22. Build plan

Two developers with AI agents. Each numbered item is one pull request. Ordering matters — later items depend on earlier ones.

### Phase 0 — Foundations

Nothing here is user-visible. Everything after it depends on it.

| # | Task | Owner |
|---|---|---|
| 0.1 | `packages/schema` — `PopupDocument` types plus zod validator, unit tested | A |
| 0.2 | Migrations 002–009, plus `bump_variant_facts` | B |
| 0.3 | Fix D1: encrypt Klaviyo API keys, migrate existing rows | B |
| 0.4 | Fix D3 and D4: correct impression and unique counting | A |
| 0.5 | Fix D5: reject SMS consent without an explicit checkbox | B |
| 0.6 | Add scopes; handle re-authorisation | B |
| 0.7 | `packages/renderer` — document → DOM, no framework, snapshot tested | A |
| 0.8 | Rewrite `extensions/popup-embed` as a TypeScript esbuild build producing **launcher / app / game chunks** (6.2), with per-bundle size CI gates | A |
| 0.8a | **Delivery gate** (6.10): migration `010`, the three-layer resolver, `enabled` flag in the eligibility response, launcher fail-closed behaviour, cache busting on every layer's write | B |
| 0.8a-i | **Operator kill switch** (6.10.1): `/ops` surface with its own auth, shop list, global switch, version pinning, `ops_audit` log, plus tests asserting a merchant session gets 403 everywhere under `/ops` | B |
| 0.8a-ii | **Merchant master pause** (6.10.3): Settings card, paused banner on Dashboard and Campaigns, audit fields, plus a test asserting it leaves campaign statuses untouched | B |
| 0.8b | CSS isolation via `all: revert` in `:where()` (6.9), tokens as custom properties, selectors written to work in both light DOM and a shadow root; Shadow DOM toggle defaulted off | A |
| 0.8c | Version-pinned `app.js?v=` with per-shop and global pinning (6.2, 6.10) | B |
| 0.9 | Visitor identity, `__ep_state`, storage fallbacks, event batching | A |
| 0.10 | **Holdout bucketing and `daily_holdout_facts`** — must ship now, cannot be retrofitted | B |
| 0.11 | Variant assignment and sticky bucketing | B |
| 0.12 | Rate limiting on all proxy routes | B |
| 0.13 | Rewrite `apps.proxy.*` to the contracts in Section 7 | B |

**Phase 0 exit criteria:** a hand-written JSON document renders on a real storefront through the new pipeline; impressions and submits are counted correctly; a holdout visitor sees nothing while still being recorded; an ineligible visitor downloads only the launcher; and **all three delivery layers work** — our global switch, our per-shop switch and the merchant's own pause each stop delivery within one cache cycle, in the right precedence, without altering any setting owned by another layer.

### Phase 1 — Usable product

| # | Task | Owner |
|---|---|---|
| 1.1 | Theme token system, `shop_themes`, seed defaults | A |
| 1.2 | Import colours and fonts from storefront theme | A |
| 1.3 | Editor shell: route, auth handshake, layout, autosave, undo/redo, revisions | A |
| 1.4 | Editor canvas: selection, hover, in-place text editing, device frames | A |
| 1.5 | Layer tree with drag-reparent and the `⋯` menu | A |
| 1.6 | Properties panel, all sections in 9.6, with section counts | A |
| 1.7 | Shared styles with **live reference counts** | A |
| 1.8 | Insertion: toolbar, modal, layer `+`, keyboard shortcuts | A |
| 1.9 | Step tabs: add, reorder, rename, duplicate, delete | A |
| 1.10 | Draft vs live, Publish, campaigns cache busting | B |
| 1.11 | Triggers: all types in 11.1, merchant UI | B |
| 1.12 | Targeting rule builder | B |
| 1.13 | Frequency capping including the cross-campaign budget | B |
| 1.14 | Rewards: table, UI, unique and shared modes, pre-generated pool | B |
| 1.15 | Klaviyo: split lists, per-popup override, answers as properties, signup event | B |
| 1.16 | Shopify: customer tags, order tags, country tag, `orders/*` webhooks, attribution | B |
| 1.17 | Compliance: legal fields, blocking checkbox, `consent_block`, snapshots | B |
| 1.18 | **Editor design system** (Section 10): tokens, `packages/editor-ui` component library, light and dark themes, full state cycles, contrast gate in CI | A |
| 1.19 | Six template skeletons (11.2) | A |
| 1.20 | Five skins (11.4) and the skin loader, giving a 30-template gallery | A |

**Phase 1 exit criteria:** a merchant can install, pick a template, restyle it with their brand, set a trigger, publish, capture an email, and see the subscriber in Klaviyo with a working discount code.

### Phase 2 — Games

| # | Task | Owner |
|---|---|---|
| 2.1 | Game contract, `GameModule`, `GameContext`, registry, lazy loading | A |
| 2.2 | `resolveOutcome` plus the shared outcome-list editor component | A |
| 2.3 | Editor: generate a game's config form from `configSchema` | A |
| 2.4 | **G1 `spin_wheel`** — reference implementation | A |
| 2.5 | G3 `mystery_box` — the contract checkpoint (see 8.9); if it needs changes outside its own module, fix the contract first | B |
| 2.6 | `CardRevealEngine` + G4 `pick_a_card` | B |
| 2.7 | G2 `scratch_card` | B |
| 2.8 | G5 `plinko` | A |
| 2.9 | G6 `sky_hopper` — first game loop, introduces score tiers | A |
| 2.10 | G7 `slingshot_smash` | A |
| 2.11 | Game analytics events end to end | B |

**Phase 2 exit criteria:** seven games playable on mobile and desktop, each themed from tokens, each lazy-loaded, each reporting start and complete, each completable by keyboard.

### Phase 3 — Analytics and testing

| # | Task | Owner |
|---|---|---|
| 3.1 | Dashboard tiles, chart, campaign table | A |
| 3.2 | **Game performance report** with device and visitor-type splits | A |
| 3.3 | Funnel report | A |
| 3.4 | Attributed and driven orders reports | B |
| 3.5 | Answers and performance-by-answer reports | B |
| 3.6 | LTV and code performance reports | B |
| 3.7 | A/B test creation, sticky split, Bayesian probability, four outcome states | B |
| 3.8 | A/B test history log | B |
| 3.9 | **Holdout report with incremental revenue** | A |
| 3.10 | Filters and CSV export across all reports | A |
| 3.11 | Auto-delay optimiser (11.2) | B |

### Phase 4 — Import and polish

| # | Task | Owner |
|---|---|---|
| 4.1 | Screenshot → step import pipeline | A |
| 4.2 | Colour extraction into theme tokens | A |
| 4.3 | Settings expansion (17.3) | B |
| 4.4 | Subscribers page expansion with consent drawer | B |
| 4.5 | GDPR completeness, export and delete-all | B |
| 4.6 | Discount cleanup job | B |
| 4.7 | Onboarding flow: install → template → brand import → publish, under 5 minutes | A |
| 4.8 | Load testing at 10M rows, fix what it finds | Both |
| 4.9 | Accessibility audit and fixes | Both |
| 4.10 | Cross-theme and real-device testing matrix | Both |

### Milestones

| Milestone | Reached at |
|---|---|
| Private beta on friendly stores | End of Phase 1 |
| First paying merchants | End of Phase 3 |
| Public App Store submission | After Phase 4 |

Two developers, working in parallel on the A and B tracks. **The critical path runs through the editor.** If it starts expanding, cut from Section 9.10 — never from Phase 0.

---

## 23. Deliberately deferred

Do not build these in v1. They are listed so nobody wonders whether they were forgotten.

| Feature | Why deferred |
|---|---|
| Figma file import | Screenshot import gets most of the value for a fraction of the work (16.4) |
| Figma starter kit | Serves designers only; ship after the core works |
| Predictive smart triggering | Needs traffic you do not have; auto-delay covers it (11.2) |
| Mask, clip path, elevation, rotation, shadow as GUI controls | `Edit CSS` covers them |
| More than five skins | Ship 6 skeletons × 5 skins = 30 templates (Section 11.4); add skins on a cadence |
| Games 8+ | Ship 7; release the rest on a steady cadence as a marketing drumbeat (specs below) |
| Integrations beyond Klaviyo | Build the abstraction, ship one driver |
| Multi-language popups | Big scope; needs its own design |
| Non-Shopify embed | The engine is platform-agnostic; the analytics are not |
| Custom report builder | Ship fixed reports first |
| Collaborative editing | Not a real need at this stage |
| Randomized container UI | Ship the element type, hide the control |
| Email sending from our app | We are a capture layer; the ESP sends |

### The next three games — specified, held back

These are ready to build the moment the contract in 8.1 exists. Each is one module plus one registry line.

**`slot_machine` — Slot Machine.** Reveal. Config: 3 reels, 4–8 symbols, outcome list, `spinDurationMs` 3000, `staggerMs` 400, lever or button. Three vertically scrolling strips; resolve the outcome first, then choose final symbol positions — a win lands three matching, a loss lands a deliberate near-miss (two matching plus one adjacent). Reels stop left to right. The near-miss is the whole psychological point; get it right.

**`memory_match` — Memory Match.** Skill, defaulting to `alwaysWin`. Config: 2–6 pairs (default 3), `flipBackDelayMs` 800, `timeLimitSeconds` 30, mode, tiers, fallback reward. Grid of `pairs × 2` cards, standard match rules, score is `max(0, timeLimit − secondsTaken)`. In `alwaysWin`, a timeout still wins.

**`gift_grab` — Gift Grab.** Choice/reveal hybrid, a claw machine. Config: 3–6 items, outcome list, `moveSpeed` 160 px/s. A claw slides horizontally above a row of boxes; the visitor taps to stop it. Resolve the outcome first, then **ease the claw to the winning item** rather than stopping exactly where tapped — the tap chooses roughly, the outcome decides precisely. Claw descends, closes, lifts, reveals. Total 3.5 s.

**Why hold them.** Seven at launch matches the market leader's five and adds two they do not have. A new game every so often after that is momentum — a reason to email merchants, a reason for them to log back in, and a reason to start another A/B test. Same total work, far better distributed.

---

## 24. The five things most likely to go wrong

Stated plainly so they can be watched for.

1. **The editor expands without limit.** It is the piece with no natural finish line. Section 9.10 is the functional boundary and Section 10 is the visual one. Defend it in code review. Every hour spent on mask controls is an hour not spent on games, which is the actual differentiator.

2. **Games get built as one-offs.** If the contract in 8.1 is skipped, game eight costs the same as game one and every theming change becomes seven edits. The test is simple: building `mystery_box` after `spin_wheel` should mean writing one module and adding one registry line. If it requires touching the editor, the renderer or the analytics code, stop and fix the contract.

3. **The storefront script breaks a merchant's theme.** This is the failure that loses customers permanently. It runs on themes nobody on the team has seen. Wrap everything, fail silently, test on real themes and real phones, and keep the bundle small. **And build the kill switch (6.10) before you have a single paying merchant** — it converts a 2 a.m. emergency into a ten-second fix.

4. **The holdout gets postponed.** It looks like an analytics nicety and it is actually the retention mechanism, and it is the one thing that genuinely cannot be added later. Ship it in Phase 0.

5. **Consent gets treated as a checkbox instead of a data model.** The right architecture is that the list binding *is* the consent record — leave the SMS list blank and no SMS consent exists, structurally. Get this wrong and it is a legal problem, not a bug.

---

*End of specification.*
