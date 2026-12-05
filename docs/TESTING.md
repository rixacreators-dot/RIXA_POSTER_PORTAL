# Testing report

**Date:** 2026-12-05 · **Build:** Next.js 16.5.0 (Turbopack), Node 26.13.0, Windows 11

This report separates what was **run and verified** from what **still needs a live Supabase project** to verify. Nothing listed as verified was assumed.

## 1. Verified

| Check | Command | Result |
|---|---|---|
| Route type generation | `npx next typegen` | ✅ |
| TypeScript, strict | `npx tsc --noEmit` | ✅ 0 errors |
| Lint | `npx eslint src` | ✅ 0 errors; 6 warnings (`react-hooks/set-state-in-effect`; see §3) |
| Production build | `npm run build` | ✅ 37 routes compiled. Static: landing, auth and setup pages. Partial prerender: the app pages. Dynamic: all API routes |
| Setup guard | `next start`, then request `/`, `/login`, `/dashboard`, `/gallery`, `/poster-editor/x` with no Supabase env | ✅ all `307 → /setup`; `/setup` returns 200 with "isn't configured yet" |
| API without config | `GET /api/posters` | ✅ `{"error":{"message":"Supabase is not configured. See /setup."}}` (503) |
| Design engine | `node scripts/engine-check.mjs` | ✅ all checks passed (details below) |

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

## 2. Not yet verified: needs a Supabase project

No Docker or Supabase project was available while this was built, so these have **not** been run against a live database:

- Applying `supabase/migrations/20261205000001_initial_schema.sql` and `supabase/seed.sql`.
- RLS policies under real sessions, for each of the six roles.
- Sign-up (first user becomes super admin), login, invite email, password reset.
- The end-to-end generation job (`after()` background run, progress polling, persisted designs and layers).
- Fabric rendering of real posters in the browser: thumbnails, editor interactions, PNG/JPG/PDF export.
- Uploads to Supabase Storage, and the approval workflow transitions.
- Calls to the Anthropic, OpenAI and Stability providers with real keys.

### Recommended acceptance pass once Supabase is configured

1. Run the migration and seed. Sign up: you should land on the dashboard as **Super Administrator**.
2. Administration → Organizations: create a university, 2 schools and 3 departments. Upload logos. Under Branding, set the colours, a logo position, locked branding and "require approval".
3. Invite a faculty member, a dean (school A) and an HOD (department A1). Confirm each one sees only their own nav items and data.
4. As faculty: create a poster in department A1 with a photo and 6 concepts.
   - In demo mode, confirm the Demo label.
   - With keys, confirm the AI artwork badges, the cost and the brief preview.
5. Generate again with the same details: concepts should use different directions from the first run.
6. Open the editor:
   - Edit text, recolour with a gradient, crop the photo, swap the background, then undo/redo and save.
   - Try moving the locked logo: it is not selectable, and an API save that alters it returns 403.
7. Export PNG at 2×, JPG and PDF (A4 format). Confirm the download counter increases.
8. Submit for review. As the HOD, request changes with a comment. As faculty, resubmit. As the dean, approve and mark official, then publish.
9. Confirm the dashboard totals, the monthly chart, the activity log and the storage panel reflect all of the above.
10. Sign in as a user from another organization and confirm none of it is visible: no rows from either the API or the UI.

## 3. Known limitations and notes

- **Lint warnings.** 6 effects reset loading/selection state before subscribing to a request or to localStorage. This is the documented pattern for effects that sync with external systems, so the rule is set to `warn` in `eslint.config.mjs` with an explanation in a comment. Two other effects were refactored away rather than suppressed.
- **Background jobs.** `after()` is best-effort. If the host kills the function, the job is marked `failed` after 6 minutes without progress, and the user can retry. A durable queue (e.g. Supabase Queues or Inngest) is the upgrade path for heavy volume.
- **Self-approval.** A user who holds a reviewer role in scope can approve their own poster. See docs/API.md if your policy needs separation of duties.
- **Text fitting** uses width estimates per typeface on the server, and Fabric's real metrics then shrink text to fit in the browser. Very long names in narrow layouts are reduced in size, and the generation warnings report it.
