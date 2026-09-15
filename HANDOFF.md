# Developer handoff — Email Popup Shopify app

Give this file to a developer **and** to their coding agent, together with [SPEC.md](https://github.com/Genus-Tech/Email-Popups-Shopify-App/blob/cursor/editor-flow-canvas-e5ce/SPEC.md) from the same branch. This is not an email. Copy it into Word, Notion, or a ticket as-is.

**Do not clone `main`.** The working app is a stacked PR chain. Start here.

Click these to open the files on GitHub (branch `cursor/editor-flow-canvas-e5ce`):

- [README.md](https://github.com/Genus-Tech/Email-Popups-Shopify-App/blob/cursor/editor-flow-canvas-e5ce/README.md) — short clone and run
- [HANDOFF.md](https://github.com/Genus-Tech/Email-Popups-Shopify-App/blob/cursor/editor-flow-canvas-e5ce/HANDOFF.md) — this pack (markdown)
- [SPEC.md](https://github.com/Genus-Tech/Email-Popups-Shopify-App/blob/cursor/editor-flow-canvas-e5ce/SPEC.md) — product contract (source of truth)
- [HANDOFF.pdf](https://github.com/Genus-Tech/Email-Popups-Shopify-App/blob/cursor/editor-flow-canvas-e5ce/HANDOFF.pdf) — this pack as a PDF
- [Agent project rules](https://github.com/Genus-Tech/Email-Popups-Shopify-App/blob/cursor/editor-flow-canvas-e5ce/.cursor/rules/00-project.mdc)

| | |
| --- | --- |
| GitHub repo | https://github.com/Genus-Tech/Email-Popups-Shopify-App |
| **Branch to check out** | **`cursor/editor-flow-canvas-e5ce`** |
| Pull request | https://github.com/genus-tech/email-popups-shopify-app/pull/71 |
| Product contract | [SPEC.md](https://github.com/Genus-Tech/Email-Popups-Shopify-App/blob/cursor/editor-flow-canvas-e5ce/SPEC.md) (same branch) — source of truth |
| Short clone/run | [README.md](https://github.com/Genus-Tech/Email-Popups-Shopify-App/blob/cursor/editor-flow-canvas-e5ce/README.md) |
| This pack | [HANDOFF.md](https://github.com/Genus-Tech/Email-Popups-Shopify-App/blob/cursor/editor-flow-canvas-e5ce/HANDOFF.md) |
| Agent project rules | [.cursor/rules/00-project.mdc](https://github.com/Genus-Tech/Email-Popups-Shopify-App/blob/cursor/editor-flow-canvas-e5ce/.cursor/rules/00-project.mdc) |

```
git clone git@github.com:Genus-Tech/Email-Popups-Shopify-App.git
cd Email-Popups-Shopify-App
git checkout cursor/editor-flow-canvas-e5ce
```

---

## What’s happening

This is a Shopify app that shows email and SMS capture popups on a merchant storefront, often with a game first. Admin lives under `/app` (Polaris). The popup editor is a full-window tool (not Polaris) at `/app/editor/:variantId`.

The code you need is **already written** on branch `cursor/editor-flow-canvas-e5ce`. It is **not** on `main`. Your job is to run it, prove it on a real development store, merge the stack when the team is ready, and follow [SPEC.md](https://github.com/Genus-Tech/Email-Popups-Shopify-App/blob/cursor/editor-flow-canvas-e5ce/SPEC.md) for any remaining gaps. Do **not** rebuild the product. Do **not** invent screens, copy, or behaviour that SPEC does not describe.

The editor canvas (SPEC 9.3) is a **flow board**: every step is a screen left to right in visitor order (for example Floating button → Game → Question → Email → Phone → Confirmation). Triggers are **not** a screen; they stay in the right rail. There is **no Preview tab**. Click a heading, button, or field on any screen to edit it. Pan the board with drag on empty canvas, Space+drag, middle-click drag, or trackpad/wheel (Shift+wheel = horizontal). This is **not** Figma (no infinite pasteboard, connectors, or Figma-file import).

Canvas pan was recently rewritten (camera transform + pointer overlay). Treat pan as **needs a human check** on that branch, not as proven on a merchant machine.

---

## Status tables

### What’s done vs not done vs your work

| | Meaning |
| --- | --- |
| **Done** | Implemented on `cursor/editor-flow-canvas-e5ce` (stacked PRs). Not merged to `main`. Automated tests exist (`npm run test:delivery`). Real Shopify-store proof is still yours. |
| **Not done (deferred)** | SPEC says do **not** build in v1. Do not have an agent invent these. |
| **For you to do** | Get the branch running, QA on a real store, host/secrets, merge PRs, verify the editor board (including pan). Close only SPEC gaps you actually find — do not invent product. |

| Status | Item |
| --- | --- |
| Done | SPEC 22 tasks **0.1–4.7** and **4.9** (foundations, editor, games, reports, import/settings/GDPR/onboarding, accessibility work in this stack) |
| Done | Admin `/app`, editor, storefront embed, seven games, Klaviyo, Shopify tags, holdout, A/B, reports + filters/CSV |
| Done | Editor flow board (SPEC 9.3) on this branch — code in `app/components/editor-workspace.tsx` |
| Not done | This stack is **not** on `main`; production hosting/secrets are not in git |
| Not done | Real development-store QA of the Phase 0 and Phase 1 **exit criteria** (see SPEC 22) |
| Not done (deferred) | **4.8** 10M-row load test; **4.10** cross-theme and real-device matrix |
| Not done (deferred) | SPEC §23: Figma import, Figma starter kit, and the rest of that table |
| For you to do | Clone **`cursor/editor-flow-canvas-e5ce`**, env, migrations, `npm run dev`, theme app embed |
| For you to do | QA: install → embed → template → edit on the flow board → publish → capture a subscriber → reports |
| For you to do | Confirm canvas pan and “click any screen to edit” on your machine |
| For you to do | Merge stacked PRs onto `main` when the team is ready |
| For you to do | Production `.env` / hosting (`.env` is gitignored) |
| For you to do | Any thin SPEC 9.4–9.8 editor polish you find in SPEC — follow SPEC, do not add a Figma clone |

### SPEC 22 — every phase task (what to give an agent)

Use this as the task list. **Status** is for *this GitHub branch*, not `main`.

**Phase 0 — Foundations**

| # | Task | Status | For you? |
| --- | --- | --- | --- |
| 0.1 | `packages/schema` — PopupDocument types + zod, unit tested | Done on branch | Run/QA only |
| 0.2 | Migrations 002–009, plus `bump_variant_facts` | Done on branch | Apply SQL in order |
| 0.3 | Encrypt Klaviyo API keys, migrate existing rows | Done on branch | Run/QA only |
| 0.4 | Correct impression and unique counting | Done on branch | Run/QA only |
| 0.5 | SMS consent requires an explicit checkbox | Done on branch | Run/QA only |
| 0.6 | Shopify scopes + re-authorisation | Done on branch | Partner app + `config:link` |
| 0.7 | `packages/renderer` — document → DOM | Done on branch | Run/QA only |
| 0.8 | Storefront embed: launcher / app / game chunks | Done on branch | Enable theme app embed |
| 0.8a | Delivery gate (three-layer resolver, fail-closed) | Done on branch | Prove on a store |
| 0.8a-i | Operator kill switch `/ops` | Done on branch | Optional ops env |
| 0.8a-ii | Merchant master pause | Done on branch | Run/QA only |
| 0.8b | CSS isolation | Done on branch | Run/QA only |
| 0.8c | Version-pinned `app.js?v=` | Done on branch | Run/QA only |
| 0.9 | Visitor identity, `__ep_state`, event batching | Done on branch | Run/QA only |
| 0.10 | Holdout bucketing + `daily_holdout_facts` | Done on branch | Prove holdout on a store |
| 0.11 | Variant assignment, sticky bucketing | Done on branch | Run/QA only |
| 0.12 | Rate limiting on proxy routes | Done on branch | Run/QA only |
| 0.13 | Proxy contracts (SPEC Section 7) | Done on branch | Run/QA only |

**Phase 1 — Usable product**

| # | Task | Status | For you? |
| --- | --- | --- | --- |
| 1.1 | Theme token system, `shop_themes` | Done on branch | Run/QA only |
| 1.2 | Import colours and fonts from storefront theme | Done on branch | Run/QA only |
| 1.3 | Editor shell: route, auth, layout, autosave, undo/redo, revisions | Done on branch | Open editor from a campaign |
| 1.4 | Editor canvas: selection, hover, in-place text, device frames | Done on branch | Verify on the flow board |
| 1.5 | Layer tree, drag-reparent, `⋯` menu | Done on branch | Run/QA only |
| 1.6 | Properties panel (SPEC 9.6) | Done on branch | Run/QA only |
| 1.7 | Shared styles with live reference counts | Done on branch | Run/QA only |
| 1.8 | Insertion: toolbar, modal, layer `+`, shortcuts | Done on branch | Run/QA only |
| 1.9 | Step tabs: add, reorder, rename, duplicate, delete | Done on branch | Run/QA only |
| 1.10 | Draft vs live, Publish, cache busting | Done on branch | Publish on a store |
| 1.11 | Triggers (SPEC 11.1) | Done on branch | Run/QA only |
| 1.12 | Targeting rule builder | Done on branch | Run/QA only |
| 1.13 | Frequency capping, cross-campaign budget | Done on branch | Run/QA only |
| 1.14 | Rewards: unique/shared, pre-generated pool | Done on branch | Run/QA only |
| 1.15 | Klaviyo: split lists, overrides, answers, signup event | Done on branch | Connect Klaviyo if used |
| 1.16 | Shopify tags, order webhooks, attribution | Done on branch | Connect store + webhooks |
| 1.17 | Compliance: legal fields, blocking checkbox, snapshots | Done on branch | Run/QA only |
| 1.18 | Editor design system (SPEC Section 10), `packages/editor-ui` | Done on branch | Do not invent new colours |
| 1.19 | Six template skeletons | Done on branch | Run/QA only |
| 1.20 | Five skins, 30-template gallery | Done on branch | Run/QA only |

**Phase 2 — Games**

| # | Task | Status | For you? |
| --- | --- | --- | --- |
| 2.1 | Game contract, registry, lazy loading | Done on branch | Run/QA only |
| 2.2 | `resolveOutcome` + outcome-list editor | Done on branch | Run/QA only |
| 2.3 | Game config form from `configSchema` | Done on branch | Run/QA only |
| 2.4 | G1 `spin_wheel` | Done on branch | Play on mobile + desktop |
| 2.5 | G3 `mystery_box` | Done on branch | Play on mobile + desktop |
| 2.6 | Card reveal + G4 `pick_a_card` | Done on branch | Play on mobile + desktop |
| 2.7 | G2 `scratch_card` | Done on branch | Play on mobile + desktop |
| 2.8 | G5 `plinko` | Done on branch | Play on mobile + desktop |
| 2.9 | G6 `sky_hopper` | Done on branch | Play on mobile + desktop |
| 2.10 | G7 `slingshot_smash` | Done on branch | Play on mobile + desktop |
| 2.11 | Game analytics events end to end | Done on branch | Confirm events in reports |

**Phase 3 — Analytics and testing**

| # | Task | Status | For you? |
| --- | --- | --- | --- |
| 3.1 | Dashboard tiles, chart, campaign table | Done on branch | Run/QA only |
| 3.2 | Game performance report | Done on branch | Run/QA only |
| 3.3 | Funnel report | Done on branch | Run/QA only |
| 3.4 | Attributed and driven orders reports | Done on branch | Run/QA only |
| 3.5 | Answers and performance-by-answer | Done on branch | Run/QA only |
| 3.6 | LTV and code performance reports | Done on branch | Run/QA only |
| 3.7 | A/B tests, sticky split, Bayesian, four states | Done on branch | Run/QA only |
| 3.8 | A/B test history log | Done on branch | Run/QA only |
| 3.9 | Holdout report with incremental revenue | Done on branch | Run/QA only |
| 3.10 | Filters and CSV export across reports | Done on branch | Run/QA only |
| 3.11 | Auto-delay optimiser | Done on branch | Run/QA only |

**Phase 4 — Import and polish**

| # | Task | Status | For you? |
| --- | --- | --- | --- |
| 4.1 | Screenshot → step import | Done on branch | Optional Vision API key |
| 4.2 | Colour extraction into theme tokens | Done on branch | Run/QA only |
| 4.3 | Settings expansion (SPEC 17.3) | Done on branch | Run/QA only |
| 4.4 | Subscribers page + consent drawer | Done on branch | Run/QA only |
| 4.5 | GDPR export and delete-all | Done on branch | Run/QA only |
| 4.6 | Discount cleanup job | Done on branch | Run/QA only |
| 4.7 | Onboarding: install → template → brand → publish | Done on branch | Time this on a real store |
| 4.8 | Load testing at 10M rows | **Not done — deferred** | Do **not** build for v1 |
| 4.9 | Accessibility audit and fixes | Done on branch | Spot-check in QA |
| 4.10 | Cross-theme and real-device matrix | **Not done — deferred** | Do **not** treat as a v1 coding task |

**SPEC §23 (not in the phase table, still not v1):** Figma file import, Figma starter kit, predictive smart triggering, extra GUI for mask/clip/elevation/rotation/shadow (`Edit CSS` covers them), more than five skins. Full list in [SPEC.md](https://github.com/Genus-Tech/Email-Popups-Shopify-App/blob/cursor/editor-flow-canvas-e5ce/SPEC.md) Section 23.

---

## How to run it locally

Needs **Node 24 LTS** (24.21.0 or later), a Shopify Partner app + development store, and a Supabase project.

1. `git checkout cursor/editor-flow-canvas-e5ce` (after clone, as above).
2. `npm install`
3. `cp .env.example .env` and fill:

```
SHOPIFY_API_KEY=
SHOPIFY_API_SECRET=
SHOPIFY_APP_URL=
SCOPES=read_themes,write_discounts,read_discounts,write_customers,read_customers,read_orders,read_products

SUPABASE_URL=
SUPABASE_SERVICE_ROLE_KEY=
DATABASE_URL=

EMBED_BUILD_ID=dev

OPS_SESSION_SECRET=
OPS_PASSWORD=
OPS_STAFF_EMAILS=

ENCRYPTION_KEY=          # 32-byte base64, AES-256-GCM, Klaviyo keys
EDITOR_TOKEN_SECRET=

VISION_API_KEY=          # optional
VISION_MODEL=gpt-4o
ASSET_BASE_URL=          # optional
TRANSACTIONAL_EMAIL_URL= # optional
```

4. `npm run config:link` so `shopify.app.toml` matches your Partner app.
5. Apply **every** file in `supabase/migrations/` in **filename order**. Duplicate prefixes `010_*` and `011_*` are **four** files — apply all four, then through `027_*.sql`:

```
001_init.sql
002_variants_and_documents.sql
003_campaign_rules.sql
004_rewards.sql
005_events_and_game_facts.sql
006_ab_tests.sql
007_attribution.sql
008_subscriber_extensions.sql
009_rollup_functions.sql
010_claim_pool_code.sql
010_kill_switch.sql
011_daily_holdout_facts.sql
011_klaviyo_split_lists.sql
012_holdout_visitors.sql
013_primary_game_id.sql
014_attributed_revenue_facts.sql
015_daily_game_facts.sql
016_funnel_step_facts.sql
017_attribution_report_facts.sql
018_answer_facts.sql
019_ab_test_snapshot.sql
020_screenshot_imports.sql
021_gdpr_requests_assembled.sql
022_issued_codes_cleaned_at.sql
023_daily_delay_facts.sql
024_daily_slice_facts.sql
025_report_filter_facts.sql
026_report_exports.sql
027_slice_revenue_and_step_facts.sql
```

6. `npm run dev`. Install the app on a development store. Enable the **theme app embed**.
7. Admin: `/app`. Editor: `/app/editor/:variantId` (from a campaign).
8. Editor without Shopify: `npx react-router dev` then open `/dev/editor` (404 when `NODE_ENV=production`).
9. Checks: `npm run test:delivery` and `npm run typecheck`.

Never change fail-silent behaviour in `extensions/popup-embed/`.

| Command | Purpose |
| --- | --- |
| `npm run dev` | Shopify app dev |
| `npm run build` | Embed + app build |
| `npm run test:delivery` | Stack tests |
| `npm run typecheck` | Typecheck |

---

## What to read (human + agent)

Read these on **`cursor/editor-flow-canvas-e5ce`**, in this order (click to open):

1. **[HANDOFF.md](https://github.com/Genus-Tech/Email-Popups-Shopify-App/blob/cursor/editor-flow-canvas-e5ce/HANDOFF.md)** — where the code is, what’s done, what you still do.
2. **[SPEC.md](https://github.com/Genus-Tech/Email-Popups-Shopify-App/blob/cursor/editor-flow-canvas-e5ce/SPEC.md)** — full product contract. Section 0 (rules), Section 9 (editor), Section 10 (visual system), Section 22 (build plan / exit criteria), Section 23 (do not build).
3. **[README.md](https://github.com/Genus-Tech/Email-Popups-Shopify-App/blob/cursor/editor-flow-canvas-e5ce/README.md)** — short clone/run.
4. **[.env.example](https://github.com/Genus-Tech/Email-Popups-Shopify-App/blob/cursor/editor-flow-canvas-e5ce/.env.example)** — secrets shape.
5. **[.cursor/rules/00-project.mdc](https://github.com/Genus-Tech/Email-Popups-Shopify-App/blob/cursor/editor-flow-canvas-e5ce/.cursor/rules/00-project.mdc)** — standing rules for Cursor agents.

Do not paste all of [SPEC.md](https://github.com/Genus-Tech/Email-Popups-Shopify-App/blob/cursor/editor-flow-canvas-e5ce/SPEC.md) into chat. Point the agent at the file in the repo.

---

## Paste this into a coding agent

```
You are working on the Email Popup Shopify app.

GitHub: https://github.com/Genus-Tech/Email-Popups-Shopify-App
Checkout branch: cursor/editor-flow-canvas-e5ce
Do not start from main. PR: https://github.com/genus-tech/email-popups-shopify-app/pull/71

Read first: https://github.com/Genus-Tech/Email-Popups-Shopify-App/blob/cursor/editor-flow-canvas-e5ce/HANDOFF.md then https://github.com/Genus-Tech/Email-Popups-Shopify-App/blob/cursor/editor-flow-canvas-e5ce/SPEC.md (source of truth), then https://github.com/Genus-Tech/Email-Popups-Shopify-App/blob/cursor/editor-flow-canvas-e5ce/README.md and https://github.com/Genus-Tech/Email-Popups-Shopify-App/blob/cursor/editor-flow-canvas-e5ce/.cursor/rules/00-project.mdc.

Your job is not to rebuild the app. SPEC 22 items 0.1–4.7 and 4.9 are already implemented on this branch. Get it running locally (HANDOFF.md), then QA on a real Shopify development store: install → theme app embed → template → edit on the flow board → publish → capture a subscriber → reports. Verify canvas pan and click-to-edit (SPEC 9.3). Merge stacked PRs onto main only when a human asks.

Do not invent product, screens, copy, or visual design. SPEC Section 10 is the editor design system. Do not build SPEC 4.8, 4.10, or Section 23 (Figma, etc.) for v1. Never break fail-silent behaviour in extensions/popup-embed/.

npm run typecheck and npm run test:delivery must pass before you call work done.
```

---

## Code map (editor)

| Path | Role |
| --- | --- |
| `app/components/editor-workspace.tsx` | Editor chrome + flow board |
| `app/routes/editor.$variantId.tsx` | Authenticated editor |
| `app/routes/dev.editor.tsx` | Local editor without Shopify |
| `app/lib/editor-flow.ts` | Board layout + camera pan helpers |
| `packages/renderer` | Same renderer as the storefront |
| `extensions/popup-embed/` | Live storefront — fail silent |
