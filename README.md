# Email Popup (Shopify)

Product contract: [`SPEC.md`](SPEC.md). Treat SPEC as source of truth. Do not invent screens, copy, or behavior that SPEC does not describe.

## Current code (read this before cloning `main`)

The working tree is a **stacked PR chain**. It is **not** on `main`.

- Repo: [Genus-Tech/Email-Popups-Shopify-App](https://github.com/Genus-Tech/Email-Popups-Shopify-App)
- Branch to check out: **`cursor/editor-flow-canvas-e5ce`** (includes the stacked app plus the editor flow board)
- Previous tip without the flow board: `cursor/report-filters-e5ce`
- **Full handoff** (what’s done, what’s not, every SPEC 22 task, how to run, what to give an agent): [`HANDOFF.md`](HANDOFF.md)

Clone that branch, not `main`. `main` does not contain the app built in this stack. Give new developers `HANDOFF.md` + `SPEC.md` from this branch.

```bash
git clone git@github.com:Genus-Tech/Email-Popups-Shopify-App.git
cd Email-Popups-Shopify-App
git checkout cursor/editor-flow-canvas-e5ce
```

## Run locally

Needs **Node 24 LTS** (24.21.0 or later), a Shopify Partner app + development store, and a Supabase project.

1. `npm install`
2. Copy `.env.example` to `.env` and fill values (Shopify API key/secret, app URL, Supabase URL + service role, `DATABASE_URL`, `ENCRYPTION_KEY` as 32-byte base64, `EDITOR_TOKEN_SECRET`, ops secrets if you use `/ops`).
3. Link the Shopify app: `npm run config:link` (or `shopify app config link`) so `shopify.app.toml` matches your Partner app.
4. Apply **every** file in `supabase/migrations/` against the Postgres database (SQL editor or `psql`). Apply in filename order. Two prefixes are duplicated (`010_*` and `011_*`); apply **all four** files — they are independent. Then continue through `027_*.sql`.
5. `npm run dev` (Shopify CLI). Install the app on a development store and enable the **theme app embed**.
6. Optional checks: `npm run test:delivery`, `npm run typecheck`.

Storefront popups use the theme embed + app proxy. Do not change fail-silent behavior in `extensions/popup-embed/`.

## What is already in this branch

SPEC table items **0.1–4.7** and **4.9** are implemented in this stack (admin app, proxy, embed, games, reports, GDPR, Klaviyo, Shopify tags, etc.). Automated tests live under `npm run test:delivery`.

## What humans still need to do

- Review/merge the stack onto `main` when ready. Keep working from `cursor/editor-flow-canvas-e5ce`, not `main`.
- Real development-store QA: install, enable the embed, create a campaign, capture a subscriber, confirm Klaviyo/Shopify tags if connected, check reports.
- Hosting (e.g. Heroku) and production env vars — `.env` is gitignored.
- **Not in v1 (SPEC §23 / deferred):** 4.8 10M load test, 4.10 device matrix, 17.4 Figma. Engineering cache/perf targets are not product blockers.

## Useful scripts

| Script | Purpose |
| --- | --- |
| `npm run dev` | Shopify app dev |
| `npm run build` | Embed + React Router build |
| `npm run test:delivery` | Unit/integration tests for this stack |
| `npm run typecheck` | `react-router typegen` + `tsc` |
