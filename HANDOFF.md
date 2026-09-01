# Developer handoff — Email Popup Shopify app

Copy this file plus `SPEC.md`. Work from GitHub, not from `main`.

## Clone this, not main

```
git clone git@github.com:Genus-Tech/Email-Popups-Shopify-App.git
cd Email-Popups-Shopify-App
git checkout cursor/editor-flow-canvas-e5ce
```

Repo: https://github.com/Genus-Tech/Email-Popups-Shopify-App

Branches:

- `cursor/editor-flow-canvas-e5ce` — **start here.** Full stack plus editor flow board (screens in visitor order). PR: https://github.com/genus-tech/email-popups-shopify-app/pull/71
- `cursor/report-filters-e5ce` — previous tip (reports/filters only). Do not start from `main`.

Product contract: `SPEC.md` in that branch. Do not invent screens, copy, or behaviour that SPEC does not describe. Do not change fail-silent behaviour in `extensions/popup-embed/`.

## Run the app

Node **22**. Shopify Partner app + development store. Supabase project.

1. `npm install`
2. Copy `.env.example` to `.env`. Fill Shopify API key/secret, app URL, Supabase URL + service role, `DATABASE_URL`, `ENCRYPTION_KEY` (32-byte base64), `EDITOR_TOKEN_SECRET`. Ops/Vision/email vars are optional.
3. `npm run config:link` so `shopify.app.toml` matches your Partner app.
4. Apply **every** file in `supabase/migrations/` in filename order. Duplicate prefixes `010_*` and `011_*` are four separate files — apply all of them, then through `027_*.sql`.
5. `npm run dev`. Install on a development store. Enable the **theme app embed**.
6. Admin is `/app` (Polaris). Editor is `/app/editor/:variantId` (opens from a campaign; own UI, not Polaris).
7. Checks: `npm run test:delivery`, `npm run typecheck`.

## What the editor canvas is (SPEC 9.3)

Merchant flow on the canvas is **screens in order**, left to right:

`Floating button → Game → Question → Email → Phone → Confirmation`

(Your four pages map as: Triggers rail = when it opens, not a screen; Game = game step; collection = Email then optional Phone; thank-you = Reward or Message.)

- Click a heading, button, or field on **any** screen to edit it (properties open on the right). The canvas is the editor — no Preview tab.
- **Move around the canvas** with mouse drag on empty canvas, Space+drag, middle-click drag, or trackpad/wheel in any direction (Shift+wheel = horizontal). Do not rely on scrollbars.
- Zoom: fit / 50% / 100% / 150%.
- Device picker: Mobile, Desktop, or both (both stacks in the column).
- Local look without Shopify: `npx react-router dev` then open `/dev/editor` (404 in production).
- Not Figma: no infinite pasteboard, no connectors, no Figma-file import (SPEC 17.4 / §23).

Code: `app/components/editor-workspace.tsx`, `app/routes/editor.$variantId.tsx`, `app/lib/editor-flow.ts`. Same renderer as the storefront: `packages/renderer`.

## Already built on this stack

SPEC table **0.1–4.7** and **4.9**, plus admin, editor, embed, games, reports (including 15.8 filters / 15.9 CSV), GDPR, Klaviyo, Shopify tags.

## Remaining for humans (do not invent product)

- Merge the stacked PRs onto `main` when you are ready.
- Real-store QA: install → embed → template → edit on the flow board → publish → capture a subscriber → reports.
- Hosting and production secrets (`.env` is gitignored).
- SPEC-deferred: 4.8 10M load test, 4.10 device matrix, 17.4 Figma starter kit. Not v1 blockers.

Editor polish still in SPEC 9.4–9.8 if anything is thin (theme import completeness, etc.). Follow SPEC; do not add a Figma clone.

## Useful commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Shopify app dev |
| `npm run build` | Embed + app build |
| `npm run test:delivery` | Stack tests |
| `npm run typecheck` | Typecheck |
