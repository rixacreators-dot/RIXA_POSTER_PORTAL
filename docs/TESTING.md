# Testing report

**Date:** 2026-12-05 · **Build:** Next.js 16.5.0 (Turbopack), Node 26.13.0, Windows 11 · **Database:** PostgreSQL 17 (PGlite, embedded)

This report separates what was **run and verified** from what **still needs real services** (a hosted PostgreSQL server, Cloudflare R2, Resend, AI providers, a browser). Nothing listed as verified was assumed.

## 1. Verified

| Check | Command | Result |
|---|---|---|
| Route type generation | `npx next typegen` | ✅ |
| TypeScript, strict | `npx tsc --noEmit` | ✅ 0 errors |
| Lint | `npx eslint src scripts` | ✅ 0 errors; 6 warnings (`react-hooks/set-state-in-effect`; see §3) |
| Production build | `npm run build` | ✅ Compiles cleanly. Static: landing and auth pages. Partial prerender: setup and the app pages. Dynamic: all API routes |
| Migrations and seed on a fresh database | `npm run db:seed` against PGlite (PostgreSQL 17) | ✅ `0001_initial_schema.sql` and `db/seed.sql` apply cleanly; a second run reports "up to date" |
| End-to-end API and page test | `next start` + PGlite + a scripted HTTP client | ✅ **57/57 checks** (details below) |
| Signed-in pages render | `GET /dashboard /gallery /approvals /settings /create-poster /admin` with a session | ✅ all 200, no error boundary |
| Design engine | `node scripts/engine-check.mjs` | ✅ all checks passed (details below) |

### End-to-end test (57 checks)

The test runs the production build against a fresh database, in demo mode (no AI keys), as five different users.

- **Access control:** no cookie redirects to `/login?next=…`; the API answers 401.
- **Accounts:**
  - The first signup becomes super admin.
  - Duplicate emails are rejected regardless of case.
  - A wrong password returns 401.
  - Logout invalidates the session.
- **Invitations without email:**
  - Inviting returns a one-time link, and the invited user cannot sign in before activating.
  - Accepting the link signs them in, and the link works only once.
- **Password management:**
  - An admin can issue a reset link.
  - Changing a password requires the current one, keeps the current session, signs out other sessions, and the new password works.
- **Deactivation:** ends the person's sessions immediately and blocks sign-in.
- **Hierarchy:** creating an organization, a school and a department.
- **Generation:**
  - Starts as a background job (202, demo mode) and completes, producing 4 concepts.
  - The concepts appear on the poster page.
- **Editor saves:**
  - Layers save; a stale `expectedVersion` returns 409.
  - Layer ids stay stable across saves.
  - Moving a locked branding layer as faculty returns 403.
- **Approval workflow:**
  - Publishing without approval is blocked when the organization requires approval.
  - Faculty submits and the HOD sees it in the review queue.
  - The HOD requests changes, faculty resubmits, the HOD approves and marks it official.
  - Faculty publishes; comments work.
- **Favourites and downloads:** a favourite is saved, the download counter increments, and the dashboard totals match.
- **Gallery:** list and search.
- **Organization isolation:** a university admin from a second organization:
  - Gets 404 for the poster and the design.
  - Sees an empty gallery and none of the first organization's activity.
  - Cannot list its users or issue reset links for them.
- **Errors:** an upload in production without R2 returns a clean 4xx error.
- **Admin data:** AI settings and usage counts, and the seeded themes and templates.

### Institutional poster format (2026-12-06)

Every new poster uses one house format modelled on the university's admissions poster: a logo lockup, a big programme name (or the person's name), bullet highlights, a two-tone tagline beside the hero photo, and a colour footer band with the QR code, contact details and a call to action ("ADMISSIONS OPEN 2027-28"). Concepts differ in colour theme (13), layout variant (6), typography (4), band edge, QR side and background decoration.

- **Engine check:** 160 institutional posters (admission and achievement, all 5 formats, with and without a photo). Each check verified the locked, uncropped logo, the locked QR code, the main title, 4 highlights and the call to action; that text stays on the canvas with fonts of at least 10 px; and that no numbers were invented. Every batch has a distinct colour theme per concept; 10 runs of 6 concepts repeated 1 signature.
- **End to end (31 checks)** on a throwaway database:
  - An admission poster without a programme name is rejected.
  - Admission and achievement generations complete with 4 concepts in 4 different colour themes.
  - A QR code is generated from the website and served.
  - Admission fields are saved, and the gallery shows the programme name.
  - All signed-in pages, including the editor, return 200.

### Design engine checks (`scripts/engine-check.mjs`)

These run the real engine modules offline (variation engine, composer, rule-based brief), with no database, AI or browser.

- **Uniqueness within a batch:** for all 10 style options × 4/6/8 concepts, every batch had distinct theme|layout|typography signatures and at least min(count, 4) distinct layouts.
- **History avoidance:** 10 consecutive 6-concept generations with a 40-design history window repeated **1** signature in 60 concepts.
- **Photo-aware layouts:** with no person photo, photo-dependent layouts (`portrait_focus`) are never chosen.
- **Composition:** **80 posters** across all 5 format presets, with and without a photo. For each one, the check verified:
  - The background is the first layer.
  - The official logo is present, **locked** (branding locked) and uses `contain` fit, so it cannot be distorted.
  - The person's name is present.
  - Every non-decorative layer stays inside the canvas, including rotated text.
  - Every font is at least 10 px.
  - **Every number in poster text appears in the user's input**, so no facts are invented.

  Translucent watermark words and decorations are allowed to bleed off the edge by design.

## 2. Not yet verified: needs real services

- A hosted PostgreSQL server (connection pooling, SSL, `DATABASE_PREPARE=false` behind a pooler). The test database was PGlite, which is PostgreSQL 17 compiled to WebAssembly and allows a single connection.
- Uploads to **Cloudflare R2**: signing, the public URL, deletion, and the bucket CORS rule that canvas export needs. Uploads through the development file store (`.uploads/`) were not exercised in this run either.
- Invite and reset emails through **Resend**.
- Fabric rendering of real posters in the browser: thumbnails, editor interactions, PNG/JPG/PDF export.
- Calls to the Anthropic, OpenAI and Stability providers with real keys.

### Recommended acceptance pass on the real setup

1. Run `npm run db:seed` against the production database. Sign up: you should land on the dashboard as **Super Administrator**.
2. Administration → Organizations: create a university, 2 schools and 3 departments. Upload logos, confirm they are served from your R2 public URL, and confirm the files appear in the bucket. Under Branding, set the colours, a logo position, locked branding and "require approval".
3. Invite a faculty member, a dean (school A) and an HOD (department A1). With Resend configured, confirm each invitation email arrives; without it, copy the links. Confirm each person sees only their own nav items and data.
4. As faculty: create a poster in department A1 with a photo and 6 concepts.
   - In demo mode, confirm the Demo label.
   - With keys, confirm the AI artwork badges, the cost and the brief preview.
5. Generate again with the same details: concepts should use different directions from the first run.
6. Open the editor:
   - Edit text, recolour with a gradient, crop the photo, swap the background, then undo/redo and save twice.
   - Try moving the locked logo: it is not selectable, and an API save that alters it returns 403.
7. Export PNG at 2×, JPG and PDF (A4 format). If export fails with a "tainted canvas" error, add the R2 CORS rule from the README. Confirm the download counter increases.
8. Submit for review. As the HOD, request changes with a comment. As faculty, resubmit. As the dean, approve and mark official, then publish.
9. Confirm the dashboard totals, the monthly chart, the activity log and the storage panel reflect all of the above. Delete an unused upload from the storage panel and confirm it disappears from R2.
10. Sign in as a user from another organization and confirm none of it is visible: no rows from either the API or the UI.

## 3. Known limitations and notes

- **Lint warnings.** 6 effects reset loading/selection state before subscribing to a request or to localStorage. This is the documented pattern for effects that sync with external systems, so the rule is set to `warn` in `eslint.config.mjs` with an explanation in a comment. Two other effects were refactored away rather than suppressed.
- **Background jobs.** `after()` is best-effort. If the host kills the function, the job is marked `failed` after 6 minutes without progress, and the user can retry. A durable queue (e.g. pg-boss on the same PostgreSQL, or Inngest) is the upgrade path for heavy volume.
- **Self-approval.** A user who holds a reviewer role in scope can approve their own poster. See docs/API.md if your policy needs separation of duties.
- **Text fitting** uses width estimates per typeface on the server, and Fabric's real metrics then shrink text to fit in the browser. Very long names in narrow layouts are reduced in size, and the generation warnings report it.
- **Expired sessions and tokens** are deleted by `select public.purge_expired_auth();`. Expired rows are never accepted, but they stay in the table until purged. Schedule it daily (cron, pg_cron or your host's scheduler).
