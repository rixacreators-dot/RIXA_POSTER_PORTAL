# Campus Canvas AI

**Every Achievement Deserves a Unique Design.** · by RIXA AI STUDIO

Campus Canvas AI turns faculty and student achievements into professional, on-brand university appreciation posters. Someone enters an achievement once. The design engine writes a creative brief and produces 4–8 distinct concepts. Each concept uses a different theme, layout and typography, and the engine avoids directions the institution has used recently. Every concept is fully editable, goes through an approval workflow, and exports to PNG, JPG or PDF.

---

## Contents

1. [Features](#features)
2. [Architecture](#architecture)
3. [Requirements](#requirements)
4. [Installation](#installation)
5. [Environment variables](#environment-variables)
6. [Database and storage setup](#database-and-storage-setup)
7. [Running](#running)
8. [Deployment (Vercel)](#deployment-vercel)
9. [Roles and permissions](#roles-and-permissions)
10. [How generation works](#how-generation-works)
11. [Demo mode](#demo-mode)
12. [Security](#security)
13. [Project structure](#project-structure)
14. [Further documentation](#further-documentation)

---

## Features

- **4-step creation wizard.**
  - Organization → School → Department cascading dropdowns, loaded from the database.
  - Achievement details, with validation.
  - Photo and logo uploads.
  - Style, format and number of concepts.
  - A preview of the AI design brief before generating.
- **Autonomous design engine.**
  - Classifies the achievement into one of 14 categories.
  - Writes a creative brief (Claude or an OpenAI-compatible model, with a rule-based fallback).
  - Picks unique directions and generates artwork.
  - Composes layered posters.
- **Variation engine.**
  - Builds coherent theme × layout × typography combinations, drawn from 15 themes, 12 layouts and 6 type systems.
  - Penalises the organization's last 40 designs, so the same direction does not keep coming back.
- **Branding protection.**
  - Logos are never stretched or cropped (`contain` fit) and faces are never distorted (uniform scaling only).
  - Administrators can lock branding. The lock is enforced on the server when designs are saved.
- **Professional editor** (Fabric.js):
  - Move, resize, rotate and crop.
  - Text properties (font, size, weight, letter and line spacing, alignment, italic).
  - Solid and gradient fills.
  - Replace an image; replace the background (upload, AI artwork or gradient).
  - Layers panel with lock and visibility.
  - Undo/redo, zoom, duplicate, delete, keyboard shortcuts.
  - Optimistic-concurrency saves.
- **Export:** PNG and JPG at 1×/2×/3×, plus PDF (print-ready A4 at 300 dpi for A4 formats). Downloads are counted.
- **Approval workflow.**
  - Statuses: draft → generated → submitted → under review → approved / rejected → published.
  - Comments and revision requests; a reviewer can mark a design as official.
  - Organizations can require approval before anything is published.
- **Dashboard:**
  - Totals.
  - Concepts per month.
  - Status and department breakdowns.
  - Recent posters, activity, favourites and templates.
- **Gallery:** filters for school, department, status, date range, search, "mine" and favourites, with pagination.
- **Administration:**
  - Organizations, schools and departments, with logos.
  - Users: invite (by email, or a copyable one-time link), roles, password-reset links, activation, removal.
  - Branding and approval policy.
  - Design themes and templates.
  - AI providers, limits, budget and 30-day usage/cost.
  - Audit log.
  - Storage browser.

## Architecture

| Layer | Technology |
|---|---|
| Frontend | Next.js 16 (App Router, Cache Components), React 19, TypeScript, Tailwind CSS v4, Framer Motion, Lucide |
| Canvas | Fabric.js 7 (editor and client-side rendering), jsPDF |
| Backend | Next.js route handlers (`src/app/api/**`), Zod validation, `after()` background jobs |
| Database | PostgreSQL 13+ via [postgres.js](https://github.com/porsager/postgres); plain SQL migrations in `db/migrations` |
| Auth | Built in: scrypt password hashes, httpOnly session cookies, one-time invite and reset links; optional email through Resend |
| Storage | Cloudflare R2 (S3-compatible, signed with aws4fetch); a local folder in development |
| AI | Anthropic Claude (official SDK, structured outputs) or OpenAI-compatible models for briefs; OpenAI Images or Stability AI for artwork |

Posters are stored as **renderer-agnostic JSON layers** (`poster_layers`), not as flat images. The same document drives the gallery thumbnails, the editor and the exports. A poster is never baked into a bitmap until someone exports it.

## Requirements

- Node.js 20.9 or newer (developed on Node 26)
- A PostgreSQL 13+ database (or `npm run db:dev` for an embedded local one)
- A Cloudflare R2 bucket for production image storage
- Optional: an Anthropic, OpenAI and/or Stability AI API key

## Installation

```bash
git clone https://github.com/rixacreators-dot/RIXA_POSTER_PORTAL.git
cd RIXA_POSTER_PORTAL
npm install
cp .env.example .env.local     # then fill in the values (see below)
```

## Environment variables

Every variable is documented in [`.env.example`](.env.example).

| Variable | Required | Notes |
|---|---|---|
| `DATABASE_URL` | yes | `postgres://user:password@host:5432/db` |
| `DATABASE_SSL` | no | `require` for most hosted databases |
| `DATABASE_POOL_MAX`, `DATABASE_PREPARE` | no | Pool size (default 10). Set `DATABASE_PREPARE=false` behind a transaction-mode pooler |
| `NEXT_PUBLIC_SITE_URL` | yes in production | Base URL used in invite and reset links |
| `ALLOW_PUBLIC_SIGNUP` | no | `false` = invitation only after the first account (default `true`) |
| `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`, `R2_PUBLIC_URL` | yes in production | **Server only.** Cloudflare R2 image storage |
| `LOCAL_STORAGE` | no | `true` keeps uploads on the server disk (`.uploads/`) when R2 is not configured. For single-server installs and local testing of a production build |
| `RESEND_API_KEY`, `EMAIL_FROM` | no | Sends invite and reset emails. Without them, admins copy the links |
| `LLM_PROVIDER` | no | `anthropic` \| `openai` \| `none` |
| `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL` | no | Default model `claude-opus-5-5` |
| `OPENAI_API_KEY`, `OPENAI_LLM_MODEL`, `OPENAI_BASE_URL` | no | Any OpenAI-compatible endpoint |
| `IMAGE_PROVIDER` | no | `openai` \| `stability` \| `none` |
| `OPENAI_IMAGE_MODEL`, `STABILITY_API_KEY`, `STABILITY_ENGINE` | no | Artwork generation |
| `COST_PER_*` | no | Used for cost estimates in usage reports |
| `MAX_UPLOAD_MB`, `GENERATION_RATE_LIMIT_PER_HOUR` | no | Limits |

API keys, database credentials and R2 credentials are read only on the server. They are never stored in the database, never returned by the API, and never bundled into client code. The admin screen shows only whether each key is configured.

## Database and storage setup

### 1. PostgreSQL

Use any PostgreSQL 13 or newer: your own server, Neon, Railway, Amazon RDS, and so on. Set `DATABASE_URL` in `.env.local` (and `DATABASE_SSL=require` if your host needs it), then run:

```bash
npm run db:seed      # applies db/migrations/*.sql in order, then db/seed.sql
```

- `db/migrations/0001_initial_schema.sql`: enums, tables (including `users`, `sessions` and `auth_tokens`), indexes, triggers and helper functions.
- `db/seed.sql`: the global design themes and the platform AI defaults. It has an optional sample university, commented out.

Applied migrations are recorded in `schema_migrations`. Later upgrades only need `npm run db:migrate`.

**No Postgres installed?** `npm run db:dev` starts an embedded PostgreSQL (PGlite) on port 5433 that keeps its data in `.pgdata/`. Use `DATABASE_URL=postgres://postgres:postgres@127.0.0.1:5433/postgres` with `DATABASE_POOL_MAX=1`. It is for development and testing only.

### 2. Cloudflare R2

1. In the Cloudflare dashboard → R2, create a bucket (e.g. `campus-canvas-assets`).
2. Under the bucket's Settings, enable public access: either the `r2.dev` URL or, better, a custom domain. Put that URL in `R2_PUBLIC_URL`.
3. Add a CORS policy so the browser can draw stored images onto the canvas for export:
   ```json
   [{ "AllowedOrigins": ["https://<your-domain>", "http://localhost:3000"], "AllowedMethods": ["GET", "HEAD"], "AllowedHeaders": ["*"], "MaxAgeSeconds": 86400 }]
   ```
4. R2 → Manage API tokens → create a token with **Object Read & Write** for the bucket. Copy the Access Key ID and Secret Access Key into `R2_ACCESS_KEY_ID` and `R2_SECRET_ACCESS_KEY`, and your account id into `R2_ACCOUNT_ID`.

Files are stored under `<organization-id>/<folder>/<random-name>`. In development without R2, uploads go to `.uploads/` and are served from `/api/files/…`. In production, uploads are refused until R2 is configured, unless you set `LOCAL_STORAGE=true` (files then live on that one server's disk).

### 3. First account

Open the app and sign up. The **first account becomes the super administrator.** In Administration they can create the university, add schools and departments, upload logos, and invite everyone else. Without email configured, inviting someone shows a one-time link to send them (valid 7 days). The same applies to password-reset links (valid 2 hours).

The seed file is generated from the design catalog. If you change themes in `src/modules/poster-engine/catalog.ts`, regenerate it with `npm run db:seed:generate`.

## Running

```bash
npm run dev          # http://localhost:3000
npm run typecheck    # next typegen + tsc --noEmit
npm run lint
npm run build && npm start
node scripts/engine-check.mjs   # offline design-engine checks (no DB/AI needed)
npm run db:migrate   # apply new migrations
```

If `DATABASE_URL` is missing, every page redirects to **`/setup`**, a step-by-step guide. API routes answer `503` with an explanation.

## Deployment (Vercel)

1. Push the repository to GitHub and import it in Vercel. The framework is detected automatically.
2. Add every variable from `.env.example` in Project → Settings → Environment Variables. Set `NEXT_PUBLIC_SITE_URL` to your production URL.
3. Run `npm run db:seed` once against the production database (from your machine or a CI step).
4. Add your production domain to the R2 bucket's CORS policy, then deploy.

Generation runs after the response through `after()`, with `maxDuration = 300` on the generate route. Plans whose function limit is below 300 s cap it automatically, so use a plan that allows long functions if you generate 8 AI-artwork concepts at once. A job that stops reporting progress for 6 minutes is marked failed, and the wizard offers a retry.

Any other Node host works with `npm run build && npm start`.

## Roles and permissions

| Role | Scope | Can |
|---|---|---|
| Super Administrator | platform | Everything, including creating organizations and platform defaults |
| University Administrator | organization | Manage hierarchy, users, roles, branding, AI settings, templates; review anything in the org |
| Dean | school | Review and approve posters in their school |
| HOD | department | Review and approve posters in their department |
| Faculty / Staff | organization | Create posters, edit their own, submit for review |
| Designer / Creative Team | organization | Manage templates/themes; edit approved and published designs |

Authorization is enforced on the server for every request: `src/lib/auth/permissions.ts` checks single records, and list queries filter with matching SQL functions (`can_view_project`, `can_edit_project`, `can_review_project`). The browser never talks to the database, so a client that bypasses the UI still cannot read or change data outside its scope.

## How generation works

1. `POST /api/posters/generate` validates the request and checks the organization hierarchy and asset ownership. It enforces the rate limit, the concept limit and the monthly budget, then saves the project and content, creates a `poster_generations` job, and returns **202** with the job id.
2. The background pipeline (`src/modules/poster-engine/generate.ts`) runs in stages:
   1. **Brief.** The LLM returns a schema-validated creative brief. Facts are never invented: numbers in generated copy must appear in the source text, or the line is dropped. If the LLM fails, the rule-based brief is used and the job records a warning.
   2. **Directions.** The variation engine picks N distinct coherent combinations, scored against the organization's recent signatures.
   3. **Artwork.** Up to 3 run in parallel, with retries. Prompts forbid text, people and logos, because those come only from uploads. A failure falls back to a procedural background, labelled as such.
   4. **Composition.** The layout builder places photos, the text hierarchy (scaled to fit, dropping low-priority lines with a warning), the logos at the configured position (locked when branding is locked), decorations and overlays.
   5. **Save.** Designs and layers are written, and usage and cost are recorded. The final status is `succeeded`, `partial` or `failed`.
3. The wizard polls `GET /api/generations/:id` and shows each real stage as it happens.

## Demo mode

When no AI keys are set, when providers are `none`, or when an administrator turns on **Force demo mode**, the engine still produces complete, distinct, editable posters, using the rule-based brief and procedural backgrounds. Everything made this way is labelled **Demo** in the wizard, gallery and project page. Fallback artwork after an AI failure is labelled separately. The app never reports AI success that did not happen.

## Security

- The browser has no database or storage access. Every read and write goes through API routes that check the session and the caller's permissions, and queries are parameterised.
- Passwords are hashed with scrypt. Sessions are random 256-bit tokens in an httpOnly, SameSite=Lax cookie; only their SHA-256 hash is stored. Invite and reset links are single-use, expire, and only their hashes are stored. Changing or resetting a password and deactivating an account sign out other sessions.
- Login is rate-limited per IP and per email, and unknown emails take the same time as wrong passwords.
- Database, R2 and AI credentials are used only in server code (`server-only` imports).
- Uploads are validated by magic bytes (PNG, JPEG, WebP; SVG only for logos and only after sanitisation checks), checked against a size limit, and stored under organization-scoped paths.
- Rate limits for generation, uploads and comments live in a database table, with an in-memory fallback.
- Locked branding is enforced at save time on the server, not just in the editor UI.
- Saves use optimistic concurrency (`expectedVersion` returns 409 on conflict) inside a transaction.
- Security headers are set in `next.config.ts`. Redirect targets are restricted to same-origin paths.
- `.env*` files are git-ignored, except `.env.example`.

## Project structure

```
src/
  app/
    (app)/            authenticated pages: dashboard, create-poster, gallery, approvals, poster-editor, admin, settings
    (auth)/           login, signup, forgot/reset password
    api/              REST API (see docs/API.md)
    setup/            configuration guide
  components/         ui primitives, shell, wizard, editor, poster previews, admin panels, charts
  modules/
    poster-engine/    catalog, variation engine, composer, decorations, renderer, generation pipeline
    ai/               brief providers (Anthropic SDK, OpenAI-compatible), image providers, settings, cost
    approval/         workflow state machine and service
    posters/          queries
    analytics/        dashboard metrics
  lib/                env, db (postgres.js), auth (sessions, passwords, tokens, permissions), API helpers, validation, storage (R2 / local), email
  proxy.ts            setup and sign-in redirects (Next 16 "proxy", formerly middleware)
db/
  migrations/         SQL schema and functions
  seed.sql            generated global themes and AI defaults
scripts/              migrate, embedded dev database, seed generator, offline engine checks
docs/                 API reference and testing report
```

## Further documentation

- [docs/API.md](docs/API.md): every endpoint, with request and response shapes.
- [docs/TESTING.md](docs/TESTING.md): what was verified and how.

© RIXA AI STUDIO
