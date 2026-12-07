-- Institutional poster format (admission and achievement posters in one house style).

-- Organization contact details and the official QR code shown in the poster footer.
alter table public.organizations
  add column if not exists contact_phone text check (contact_phone is null or char_length(contact_phone) <= 40),
  add column if not exists qr_url text;

-- QR code images uploaded in Branding.
alter type public.asset_kind add value if not exists 'qr';

-- Poster type and admission fields. Admission posters have no person or achievement.
alter table public.poster_content
  add column if not exists poster_type text not null default 'achievement' check (poster_type in ('achievement', 'admission')),
  add column if not exists programme_title text,
  add column if not exists programme_subtitle text,
  add column if not exists highlights text[] not null default '{}',
  add column if not exists tagline text,
  add column if not exists academic_year text,
  add column if not exists contact_phone text,
  add column if not exists website text;

alter table public.poster_content alter column person_name drop not null;
alter table public.poster_content alter column achievement_title drop not null;
