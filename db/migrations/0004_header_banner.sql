-- Official header banner (e.g. the university + accreditation lockup) placed across the top of every poster.
alter table public.organizations add column if not exists header_url text;

alter type public.asset_kind add value if not exists 'header';
