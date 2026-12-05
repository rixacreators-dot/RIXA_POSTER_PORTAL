# Campus Canvas AI · API reference

All endpoints are Next.js route handlers under `/api`. They authenticate with the Supabase session cookie that the app sets at sign-in. Every database query also runs under the caller's row-level security, so an endpoint can never return data outside the caller's scope, even if the handler code had a bug.

## Conventions

**Success**

```json
{ "data": <payload> }
```

**Error**

```json
{ "error": { "message": "Human-readable reason", "details": [ /* Zod issues, when validation failed */ ] } }
```

| Status | Meaning |
|---|---|
| 400 | Validation failed or the request is inconsistent (e.g. department not in school) |
| 401 | Not signed in |
| 402 | Organization's monthly AI budget reached |
| 403 | Signed in but not allowed (role/scope) |
| 404 | Not found or not visible to you |
| 409 | Conflict: duplicate record, referenced record, or stale `expectedVersion` |
| 413 / 415 | Upload too large / unsupported file type |
| 429 | Rate limit exceeded; wait and retry |
| 503 | Supabase or the service-role key is not configured |

IDs are UUIDs. Dates are `YYYY-MM-DD`; timestamps are ISO 8601.

**Rate limits** (per user):

| Action | Limit |
|---|---|
| Generations | Organization setting (default 30/hour) |
| Briefs | 30/hour |
| Artwork regeneration | 12/hour |
| Uploads | 80 per 10 minutes |
| Comments | 60 per 10 minutes |
| Thumbnails | 120 per 10 minutes |

---

## Posters

### `POST /api/posters/generate`

Starts an asynchronous generation job. Returns **202**.

```jsonc
{
  "organizationId": "uuid",
  "schoolId": "uuid | null",           // must belong to the organization
  "departmentId": "uuid | null",       // must belong to the school
  "projectId": "uuid",                 // optional: regenerate an existing project
  "templateId": "uuid",                // optional: pins concept 1 to the template's direction
  "content": {
    "posterTitle": "Congratulations",          // required, ≤120
    "personName": "Dr. A. Priya",              // required, ≤120
    "designation": "Associate Professor",
    "achievementTitle": "Best Research Paper", // required, ≤240
    "achievementDescription": "…",             // ≤1200
    "awardName": "…", "eventName": "…",
    "achievementDate": "2026-11-20",
    "organizationName": "…",                   // required
    "schoolName": "…", "departmentName": "…", "additionalInfo": "…"
  },
  "style": "auto | luxury | minimal | futuristic | cinematic | editorial | abstract | corporate | metallic_3d | creative_experimental",
  "format": { "preset": "instagram_portrait | instagram_square | instagram_story | a4_portrait | a4_landscape | custom", "width": 1080, "height": 1350 },
  "conceptCount": 4,                   // 4 | 6 | 8 (capped by the organization's max_concepts)
  "assets": {                          // ids returned by /api/assets/upload, same organization
    "personPhotos": [], "achievementPhotos": [], "eventPhotos": [], "supportingPhotos": [], "logos": []
  }
}
```

Response:

```json
{ "data": { "projectId": "uuid", "generationId": "uuid", "mode": "ai | demo" } }
```

### `GET /api/generations/:id`

Polls a job. The response is `{ job, designs }`.

- `job` holds `status` (`queued | running | succeeded | partial | failed`), `progress` (0–100), `stage`, `warnings[]`, `usage`, `cost_usd` and `error`.
- `designs` is filled in once the job has finished.
- A job with no update for 6 minutes is marked `failed`.

### `GET /api/posters`

Lists visible projects. Query parameters:

| Parameter | Meaning |
|---|---|
| `organizationId`, `schoolId`, `departmentId` | Scope |
| `status` | Poster status |
| `q` | Title search |
| `from`, `to` | Created-date range (`YYYY-MM-DD`) |
| `mine=1` | Only the caller's posters |
| `favorites=1` | Only favourited posters |
| `page`, `pageSize` | Paging; `pageSize` is at most 48 |

Response: `{ items[], total, page, pageSize }`. Each item includes `cover` (the selected design, or concept 1).

### `GET /api/posters/:id`

Returns:

- `project`, `content`, `designs[]` (every generation, newest first) and `latestGeneration`
- `approvals[]` and `comments[]`
- `people` (an id → name map)
- `permissions` (`canReview`, `canEdit`, `canDelete`, `isOwner`)

### `PUT /api/posters/:id`

```jsonc
{ "title": "…", "selected_design_id": "uuid", "is_official": true, "status": "draft | generated | published" }
```

- `is_official` is reviewer-only and needs an approved or published poster.
- `published` is allowed from `approved`, or from `generated` when the organization does not require approval.

### `DELETE /api/posters/:id`

Allowed for the creator or a university administrator. Cascades to designs, layers, comments and approvals.

### Approval workflow

| Endpoint | Who | Body | Transition |
|---|---|---|---|
| `POST /api/posters/:id/submit` | creator | `{ designId?, note? }` | generated/rejected/draft → submitted |
| `POST /api/posters/:id/review` | reviewer in scope | `{}` | submitted → under_review |
| `POST /api/posters/:id/approve` | reviewer in scope | `{ note?, markOfficial? }` | submitted/under_review → approved |
| `POST /api/posters/:id/reject` | reviewer in scope | `{ note (required), requestChanges }` | submitted/under_review → rejected |
| `GET /api/posters/:id/comments` | viewers | – | – |
| `POST /api/posters/:id/comments` | viewers | `{ body, isRevisionRequest }` | revision requests are reviewer-only |

The reviewers in scope are:
- the dean of the poster's school,
- the HOD of its department,
- university administrators of the organization,
- super administrators.

Someone who holds a reviewer role in scope can also approve posters they created themselves. Add a separation-of-duties check in `src/modules/approval/service.ts` if your policy forbids this.

### `GET /api/approvals?status=open|decided`

The caller's review queue: posters in scope that are awaiting a decision (`open`) or already decided.

---

## Designs and editor

### `GET /api/designs/:id`

Returns `{ design, layers[], favorite, permissions: { canEdit, canUnlockBranding } }`. `layers` is the ordered, renderer-agnostic document (see `src/types/poster.ts`). Layer types are `background`, `shape`, `text` and `image`.

### `PUT /api/designs/:id`

```jsonc
{ "layers": [ /* 1–800 layers, validated per type; image src must be https */ ], "expectedVersion": 3 }
```

- The layers are replaced atomically and the version is bumped, through the `save_design_layers` RPC.
- **409** if `expectedVersion` is stale.
- **403** if locked branding layers (official/school/department logo, organization name) were moved, changed or removed by someone other than a university administrator.

Response: `{ version, layers }`.

### Other design endpoints

| Endpoint | Body | Effect |
|---|---|---|
| `POST /api/designs/:id/favorite` | – | Toggles; returns `{ favorite }` |
| `POST /api/designs/:id/download` | `{ format: "png" \| "jpg" \| "pdf", scale }` | Records an export (download counter + activity log) |
| `POST /api/designs/:id/thumbnail` | multipart `file` (JPEG/PNG/WebP) | Caches a rendered thumbnail; returns `{ thumbnailUrl }` |

---

## AI

### `POST /api/ai/design-brief`

`{ organizationId, content }` returns `{ brief, warnings, mode, usage }`. Use it to preview the creative brief (category, tone, headline/kicker suggestions, appreciation line) before generating. With no LLM configured it returns the rule-based brief, with `mode: "demo"`.

### `POST /api/ai/generate-artwork`

`{ designId, direction? }` returns `{ url }`. It generates a new background artwork image for one design: no text, people or logos. It needs an image provider. **503** in demo mode.

---

## Assets

### `POST /api/assets/upload`

Multipart form fields:

| Field | Value |
|---|---|
| `file` | The image |
| `organizationId` | Organization the file belongs to |
| `kind` | `person \| achievement \| event \| supporting \| logo \| background` |
| `projectId` | Optional |

- The file type is detected from its bytes, not the file name. PNG, JPEG and WebP are accepted; SVG is accepted only for `logo`, and only without scripts or external references.
- Maximum size is `MAX_UPLOAD_MB` (default 10 MB).
- Returns **201** with `{ id, public_url, width, height, original_name, … }`.

---

## Organization hierarchy

| Endpoint | Who |
|---|---|
| `GET /api/organizations` | Organizations visible to the caller |
| `POST /api/organizations` | Super administrator. The creator is added as a member |
| `GET/PUT/DELETE /api/organizations/:id` | PUT: university administrator (branding: colours, `logo_url`, `logo_position`, `branding_locked`, `approval_required`). DELETE: super administrator |
| `GET /api/schools?organizationId=` · `POST /api/schools` | POST `{ organization_id, name, logo_url? }`, university administrator |
| `PUT/DELETE /api/schools/:id` | University administrator |
| `GET /api/departments?schoolId=` or `?organizationId=` · `POST /api/departments` | POST `{ school_id, name, logo_url? }`, university administrator |
| `PUT/DELETE /api/departments/:id` | University administrator |

---

## Templates

| Endpoint | Notes |
|---|---|
| `GET /api/templates` | `{ templates[], themes[] }`: active templates and theme rows visible to the caller |
| `GET /api/admin/templates` · `POST /api/admin/templates` | POST `{ organization_id \| null, name, description?, theme_key, layout_key, typography_key?, format, layers?, is_active }`. The layout must be one the theme supports. Org templates: university admin or designer. Global templates (`null`): super admin |
| `PUT/DELETE /api/admin/templates/:id` | Same permissions |
| `PATCH /api/admin/themes` | `{ key, organizationId \| null, isActive }`: enable or disable a theme for an organization or the platform. Disabled themes are never selected |

---

## Administration

| Endpoint | Notes |
|---|---|
| `GET /api/admin/users?organizationId=` | Members with profiles, memberships and roles |
| `POST /api/admin/users` | `{ email, fullName, organizationId, role, schoolId?, departmentId? }`: invites by email (service role) or attaches an existing account |
| `PATCH /api/admin/users/:id` | `{ organizationId, isActive?, schoolId?, departmentId? }`: deactivation also bans sign-in |
| `DELETE /api/admin/users/:id?organizationId=` | Removes the membership and the roles in that org |
| `POST /api/admin/roles` | `{ userId, role, organizationId?, schoolId?, departmentId? }`: dean needs a school, HOD needs a department, `super_admin` is global (super admin only) |
| `DELETE /api/admin/roles?id=` | Revokes a role |
| `GET /api/admin/ai-settings?organizationId=` | `{ settings, inherited, credentials: { anthropic, openai, stability (booleans only) }, usage (30 days: jobs, failed, partial, demo, images, tokens, costUsd) }` |
| `PUT /api/admin/ai-settings` | `{ organization_id \| null, llm_provider, llm_model?, image_provider, image_model?, force_demo_mode, max_concepts, monthly_budget_usd?, generations_per_hour }`. **No API keys are ever accepted or stored here** |
| `GET /api/admin/activity?organizationId=&action=&page=` | Audit log, 50 per page |
| `GET /api/admin/storage?organizationId=&kind=` | `{ byKind, totalBytes, totalFiles, recent[] }` |
| `DELETE /api/admin/storage?id=` | Deletes the file from storage and its record |
| `GET /api/analytics/dashboard?organizationId=` | `{ totals, monthly[12], departments[], recentActivity[], favorites[], statusBreakdown }` |
| `PUT /api/profile` | `{ full_name, designation?, default_organization_id? }` |
