-- =====================================================================
-- CAMPUS CANVAS AI — initial schema (plain PostgreSQL 13+)
-- Multi-tenant (organization-isolated) poster generation platform.
-- =====================================================================

-- gen_random_uuid() is built in since PostgreSQL 13; no extensions required.

-- ---------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------
create type public.app_role as enum (
  'super_admin', 'university_admin', 'dean', 'hod', 'faculty', 'designer'
);

create type public.poster_status as enum (
  'draft', 'generated', 'submitted', 'under_review', 'approved', 'rejected', 'published'
);

create type public.generation_status as enum (
  'queued', 'running', 'succeeded', 'partial', 'failed'
);

create type public.approval_status as enum (
  'pending', 'under_review', 'approved', 'rejected', 'changes_requested'
);

create type public.asset_kind as enum (
  'person_photo', 'achievement_photo', 'event_photo', 'logo', 'supporting',
  'background', 'artwork', 'export'
);

create type public.layer_type as enum ('background', 'shape', 'text', 'image');

-- ---------------------------------------------------------------------
-- Shared trigger: updated_at
-- ---------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;


-- ---------------------------------------------------------------------
-- Accounts and sessions (the app's own authentication)
-- ---------------------------------------------------------------------
create table public.users (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  password_hash text,                 -- null until an invited user sets a password
  full_name text,
  designation text,
  avatar_url text,
  default_organization_id uuid,       -- FK added after organizations exists
  is_active boolean not null default true,
  last_login_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index users_email_idx on public.users (lower(email));

-- Session tokens are random 256-bit values; only their SHA-256 hash is stored.
create table public.sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  token_hash text not null unique,
  user_agent text,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index sessions_user_idx on public.sessions(user_id);
create index sessions_expiry_idx on public.sessions(expires_at);

-- One-time tokens for invitations and password resets (hashed, short-lived).
create table public.auth_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  purpose text not null check (purpose in ('invite', 'reset')),
  token_hash text not null unique,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
create index auth_tokens_user_idx on public.auth_tokens(user_id, purpose);

-- ---------------------------------------------------------------------
-- Organization hierarchy
-- ---------------------------------------------------------------------
create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 200),
  slug text not null unique check (slug ~ '^[a-z0-9-]{2,80}$'),
  short_name text,
  logo_url text,
  address text,
  website text,
  primary_color text not null default '#1e3a8a' check (primary_color ~ '^#[0-9a-fA-F]{6}$'),
  secondary_color text not null default '#7c3aed' check (secondary_color ~ '^#[0-9a-fA-F]{6}$'),
  accent_color text not null default '#f59e0b' check (accent_color ~ '^#[0-9a-fA-F]{6}$'),
  logo_position text not null default 'top_left'
    check (logo_position in ('top_left', 'top_right', 'top_center', 'bottom_footer')),
  branding_locked boolean not null default true,
  approval_required boolean not null default false,
  created_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.schools (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null check (char_length(name) between 2 and 200),
  logo_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, name)
);
create index schools_org_idx on public.schools(organization_id);

create table public.departments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  school_id uuid not null references public.schools(id) on delete cascade,
  name text not null check (char_length(name) between 2 and 200),
  logo_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, name)
);
create index departments_school_idx on public.departments(school_id);
create index departments_org_idx on public.departments(organization_id);

-- Keep departments.organization_id consistent with its school.
create or replace function public.departments_sync_org()
returns trigger language plpgsql as $$
begin
  select organization_id into new.organization_id from public.schools where id = new.school_id;
  if new.organization_id is null then
    raise exception 'School % not found', new.school_id;
  end if;
  return new;
end $$;
create trigger departments_sync_org before insert or update of school_id on public.departments
  for each row execute function public.departments_sync_org();

-- ---------------------------------------------------------------------
-- Users, membership, roles
-- ---------------------------------------------------------------------

create table public.organization_members (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  school_id uuid references public.schools(id) on delete set null,
  department_id uuid references public.departments(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, user_id)
);
create index org_members_user_idx on public.organization_members(user_id);

-- A role is scoped: super_admin is global (organization_id null);
-- others belong to an organization and optionally a school / department.
create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  role public.app_role not null,
  organization_id uuid references public.organizations(id) on delete cascade,
  school_id uuid references public.schools(id) on delete cascade,
  department_id uuid references public.departments(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((role = 'super_admin') = (organization_id is null)),
  check (role <> 'dean' or school_id is not null),
  check (role <> 'hod' or department_id is not null)
);
create unique index user_roles_unique_idx on public.user_roles
  (user_id, role, coalesce(organization_id, '00000000-0000-0000-0000-000000000000'::uuid),
   coalesce(school_id, '00000000-0000-0000-0000-000000000000'::uuid),
   coalesce(department_id, '00000000-0000-0000-0000-000000000000'::uuid));
create index user_roles_user_idx on public.user_roles(user_id);
create index user_roles_org_idx on public.user_roles(organization_id);

-- ---------------------------------------------------------------------
-- Design catalogue
-- ---------------------------------------------------------------------
create table public.design_themes (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid references public.organizations(id) on delete cascade, -- null = global
  key text not null check (key ~ '^[a-z0-9_]{2,60}$'),
  name text not null,
  description text,
  palette jsonb not null default '{}'::jsonb,
  compatible_layouts text[] not null default '{}',
  typography text[] not null default '{}',
  elements text[] not null default '{}',
  categories text[] not null default '{}',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index design_themes_key_idx on public.design_themes
  (coalesce(organization_id, '00000000-0000-0000-0000-000000000000'::uuid), key);

create table public.design_templates (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid references public.organizations(id) on delete cascade, -- null = global
  name text not null check (char_length(name) between 2 and 120),
  description text,
  theme_key text not null,
  layout_key text not null,
  typography_key text,
  format jsonb not null default '{"preset":"instagram_portrait","width":1080,"height":1350}'::jsonb,
  layers jsonb not null default '[]'::jsonb,
  thumbnail_url text,
  is_active boolean not null default true,
  created_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index design_templates_org_idx on public.design_templates(organization_id);

-- ---------------------------------------------------------------------
-- Posters
-- ---------------------------------------------------------------------
create table public.poster_projects (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  school_id uuid references public.schools(id) on delete set null,
  department_id uuid references public.departments(id) on delete set null,
  created_by uuid not null references public.users(id) on delete cascade,
  title text not null check (char_length(title) between 2 and 200),
  status public.poster_status not null default 'draft',
  category text,
  style_preference text not null default 'auto',
  format jsonb not null default '{"preset":"instagram_portrait","width":1080,"height":1350}'::jsonb,
  concept_count int not null default 4 check (concept_count in (4, 6, 8)),
  selected_design_id uuid,
  is_official boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index poster_projects_org_idx on public.poster_projects(organization_id, created_at desc);
create index poster_projects_dept_idx on public.poster_projects(department_id);
create index poster_projects_school_idx on public.poster_projects(school_id);
create index poster_projects_creator_idx on public.poster_projects(created_by);
create index poster_projects_status_idx on public.poster_projects(organization_id, status);

create table public.poster_content (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null unique references public.poster_projects(id) on delete cascade,
  poster_title text not null,
  person_name text not null,
  designation text,
  achievement_title text not null,
  achievement_description text,
  award_name text,
  event_name text,
  achievement_date date,
  organization_name text not null,
  school_name text,
  department_name text,
  additional_info text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.poster_generations (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.poster_projects(id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  requested_by uuid not null references public.users(id) on delete cascade,
  status public.generation_status not null default 'queued',
  progress int not null default 0 check (progress between 0 and 100),
  stage text not null default 'Queued',
  concept_count int not null check (concept_count between 1 and 8),
  mode text not null default 'ai' check (mode in ('ai', 'demo')),
  llm_provider text,
  image_provider text,
  category text,
  error text,
  warnings text[] not null default '{}',
  usage jsonb not null default '{}'::jsonb,
  cost_usd numeric(10, 4) not null default 0,
  attempts int not null default 0,
  started_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index poster_generations_project_idx on public.poster_generations(project_id, created_at desc);
create index poster_generations_org_idx on public.poster_generations(organization_id, created_at desc);

create table public.poster_designs (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.poster_projects(id) on delete cascade,
  generation_id uuid references public.poster_generations(id) on delete set null,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  concept_index int not null default 0,
  name text not null default 'Concept',
  design_spec jsonb not null default '{}'::jsonb,
  signature text not null,                -- theme|layout|typography — used to avoid repetition
  width int not null check (width between 200 and 10000),
  height int not null check (height between 200 and 10000),
  background_url text,
  artwork_source text not null default 'procedural'
    check (artwork_source in ('ai', 'procedural', 'procedural_fallback', 'demo', 'uploaded')),
  thumbnail_url text,
  thumbnail_path text,                    -- storage key of the cached thumbnail (for cleanup)
  version int not null default 1,
  download_count int not null default 0,
  created_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index poster_designs_project_idx on public.poster_designs(project_id, concept_index);
create index poster_designs_org_sig_idx on public.poster_designs(organization_id, created_at desc);

alter table public.poster_projects
  add constraint poster_projects_selected_design_fk
  foreign key (selected_design_id) references public.poster_designs(id) on delete set null;

create table public.poster_layers (
  id uuid primary key default gen_random_uuid(),
  design_id uuid not null references public.poster_designs(id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  layer_order int not null,
  type public.layer_type not null,
  name text not null,
  role text,                                 -- e.g. official_logo, person_photo, headline
  props jsonb not null default '{}'::jsonb,  -- geometry + style, renderer-agnostic
  locked boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index poster_layers_design_idx on public.poster_layers(design_id, layer_order);

create table public.uploaded_assets (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  project_id uuid references public.poster_projects(id) on delete set null,
  uploaded_by uuid references public.users(id) on delete set null,
  kind public.asset_kind not null,
  storage_path text not null unique,
  public_url text not null,
  mime_type text not null check (mime_type in ('image/png', 'image/jpeg', 'image/webp', 'image/svg+xml', 'application/pdf')),
  size_bytes bigint not null check (size_bytes > 0),
  width int,
  height int,
  original_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index uploaded_assets_org_idx on public.uploaded_assets(organization_id, created_at desc);
create index uploaded_assets_project_idx on public.uploaded_assets(project_id);

-- ---------------------------------------------------------------------
-- Approvals
-- ---------------------------------------------------------------------
create table public.approval_requests (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.poster_projects(id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  design_id uuid references public.poster_designs(id) on delete set null,
  requested_by uuid not null references public.users(id) on delete cascade,
  reviewer_id uuid references public.users(id) on delete set null,
  status public.approval_status not null default 'pending',
  note text,                              -- submitter's note to the reviewer
  decision_note text,
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index approval_requests_org_idx on public.approval_requests(organization_id, status);
create index approval_requests_project_idx on public.approval_requests(project_id, created_at desc);

create table public.approval_comments (
  id uuid primary key default gen_random_uuid(),
  approval_request_id uuid references public.approval_requests(id) on delete cascade,
  project_id uuid not null references public.poster_projects(id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  author_id uuid not null references public.users(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 4000),
  is_revision_request boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index approval_comments_project_idx on public.approval_comments(project_id, created_at);

-- ---------------------------------------------------------------------
-- Favourites, activity, AI settings, rate limits
-- ---------------------------------------------------------------------
create table public.favorites (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  design_id uuid not null references public.poster_designs(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, design_id)
);

create table public.activity_logs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid references public.organizations(id) on delete cascade,
  actor_id uuid references public.users(id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id uuid,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index activity_logs_org_idx on public.activity_logs(organization_id, created_at desc);
create index activity_logs_action_idx on public.activity_logs(action, created_at desc);

-- Provider *selection* only. API keys live in server environment variables
-- and are never stored in a client-reachable table.
create table public.ai_provider_settings (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid unique references public.organizations(id) on delete cascade, -- null = platform default
  llm_provider text not null default 'auto' check (llm_provider in ('auto', 'anthropic', 'openai', 'none')),
  llm_model text,
  image_provider text not null default 'auto' check (image_provider in ('auto', 'openai', 'stability', 'none')),
  image_model text,
  force_demo_mode boolean not null default false,
  max_concepts int not null default 8 check (max_concepts in (4, 6, 8)),
  monthly_budget_usd numeric(10, 2),
  generations_per_hour int not null default 30 check (generations_per_hour between 1 and 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index ai_provider_settings_platform_idx on public.ai_provider_settings ((organization_id is null)) where organization_id is null;

create table public.api_rate_limits (
  key text primary key,
  window_start timestamptz not null,
  count int not null default 0
);

alter table public.users
  add constraint users_default_org_fk foreign key (default_organization_id)
  references public.organizations(id) on delete set null;


-- updated_at triggers
do $$
declare t text;
begin
  foreach t in array array[
    'users','organizations','schools','departments','organization_members','user_roles',
    'design_themes','design_templates','poster_projects','poster_content','poster_generations',
    'poster_designs','poster_layers','uploaded_assets','approval_requests','approval_comments',
    'favorites','activity_logs','ai_provider_settings'
  ] loop
    execute format('create trigger %I_updated_at before update on public.%I for each row execute function public.set_updated_at()', t, t);
  end loop;
end $$;


-- ---------------------------------------------------------------------
-- Authorization predicates. The application authorizes every request in
-- code; list queries reuse these functions so visibility rules live in
-- exactly one place:  where public.can_view_project(p.id, $user_id)
-- ---------------------------------------------------------------------
create or replace function public.is_super_admin(uid uuid)
returns boolean language sql stable as $$
  select exists (select 1 from public.user_roles where user_id = uid and role = 'super_admin');
$$;

create or replace function public.is_org_member(org uuid, uid uuid)
returns boolean language sql stable as $$
  select public.is_super_admin(uid)
      or exists (select 1 from public.organization_members where organization_id = org and user_id = uid);
$$;

create or replace function public.has_org_role(org uuid, roles public.app_role[], uid uuid)
returns boolean language sql stable as $$
  select public.is_super_admin(uid)
      or exists (select 1 from public.user_roles
                 where user_id = uid and organization_id = org and role = any(roles));
$$;

-- Reviewer = university admin of the org, dean of the project's school, or HOD of its department.
create or replace function public.can_review_project(pid uuid, uid uuid)
returns boolean language sql stable as $$
  select public.is_super_admin(uid) or exists (
    select 1 from public.poster_projects p
    join public.user_roles r on r.user_id = uid and r.organization_id = p.organization_id
    where p.id = pid and (
      r.role = 'university_admin'
      or (r.role = 'dean' and r.school_id = p.school_id)
      or (r.role = 'hod' and r.department_id = p.department_id)
    )
  );
$$;

create or replace function public.can_view_project(pid uuid, uid uuid)
returns boolean language sql stable as $$
  select exists (
    select 1 from public.poster_projects p
    where p.id = pid and (
      p.created_by = uid
      or public.can_review_project(pid, uid)
      or public.has_org_role(p.organization_id, array['designer']::public.app_role[], uid)
      or (p.status in ('approved', 'published') and public.is_org_member(p.organization_id, uid))
    )
  );
$$;

create or replace function public.can_edit_project(pid uuid, uid uuid)
returns boolean language sql stable as $$
  select exists (
    select 1 from public.poster_projects p
    where p.id = pid and (
      p.created_by = uid
      or public.can_review_project(pid, uid)
      or (p.status in ('approved', 'published')
          and public.has_org_role(p.organization_id, array['designer']::public.app_role[], uid))
    )
  );
$$;

-- Atomic fixed-window rate limiter.
create or replace function public.check_rate_limit(p_key text, p_limit int, p_window_seconds int)
returns boolean language plpgsql as $$
declare current_count int;
begin
  insert into public.api_rate_limits as r (key, window_start, count)
  values (p_key, now(), 1)
  on conflict (key) do update set
    count = case when r.window_start < now() - make_interval(secs => p_window_seconds) then 1 else r.count + 1 end,
    window_start = case when r.window_start < now() - make_interval(secs => p_window_seconds) then now() else r.window_start end
  returning count into current_count;
  return current_count <= p_limit;
end $$;

-- ---------------------------------------------------------------------
-- Atomic editor save (authorization is checked by the API before calling).
-- Replaces a design's layers and bumps its version with optimistic locking.
-- ---------------------------------------------------------------------
create or replace function public.save_design_layers(p_design_id uuid, p_layers jsonb, p_expected_version int default null)
returns int language plpgsql as $$
declare
  v_org uuid;
  v_version int;
begin
  select organization_id, version into v_org, v_version
  from public.poster_designs where id = p_design_id for update;
  if v_org is null then
    raise exception 'Design not found' using errcode = 'P0002';
  end if;
  if p_expected_version is not null and p_expected_version <> v_version then
    raise exception 'Version conflict' using errcode = '40001';
  end if;

  delete from public.poster_layers where design_id = p_design_id;

  -- Layer ids stay stable across saves (the editor and the branding lock match on them);
  -- ids that are not UUIDs (layers created in the editor) get a fresh one.
  insert into public.poster_layers (id, design_id, organization_id, layer_order, type, name, role, props, locked)
  select case when e.value->>'id' ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
              then (e.value->>'id')::uuid else gen_random_uuid() end,
         p_design_id, v_org, (e.ordinality - 1)::int, (e.value->>'type')::public.layer_type,
         coalesce(e.value->>'name', 'Layer'), e.value->>'role',
         coalesce(e.value->'props', '{}'::jsonb), coalesce((e.value->>'locked')::boolean, false)
  from jsonb_array_elements(p_layers) with ordinality as e(value, ordinality);

  update public.poster_designs
     set version = version + 1,
         background_url = (select x.value->'props'->>'imageUrl' from jsonb_array_elements(p_layers) x
                           where x.value->>'type' = 'background' limit 1)
   where id = p_design_id
  returning version into v_version;

  return v_version;
end $$;


-- Housekeeping helper: run periodically (e.g. daily cron) to drop expired sessions and tokens.
create or replace function public.purge_expired_auth() returns void language sql as $$
  delete from public.sessions where expires_at < now();
  delete from public.auth_tokens where expires_at < now() - interval '7 days';
$$;
