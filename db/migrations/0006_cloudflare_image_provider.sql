-- Allow Cloudflare Workers AI (free daily allowance) as an artwork image provider.
alter table ai_provider_settings drop constraint if exists ai_provider_settings_image_provider_check;
alter table ai_provider_settings
  add constraint ai_provider_settings_image_provider_check
  check (image_provider in ('auto', 'openai', 'stability', 'cloudflare', 'none'));
