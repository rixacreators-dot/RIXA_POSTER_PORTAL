-- Person photos with the background removed (made during generation).
alter type public.asset_kind add value if not exists 'cutout';
