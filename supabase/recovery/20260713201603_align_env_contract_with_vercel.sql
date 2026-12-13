update public.app_env_contract
set env_key = 'NEXT_PUBLIC_SUPABASE_URL',
    description = 'Supabase project URL exposed to the browser through the existing Vercel environment contract'
where env_key = 'VITE_SUPABASE_URL';

update public.app_env_contract
set env_key = 'NEXT_PUBLIC_SUPABASE_ANON_KEY',
    description = 'Supabase publishable browser key exposed through the existing Vercel environment contract'
where env_key = 'VITE_SUPABASE_PUBLISHABLE_KEY';

update public.app_env_contract
set required = true,
    description = 'LiveKit websocket URL used by the browser and injected by Vite from Vercel'
where env_key = 'LIVEKIT_URL';

insert into public.app_env_contract (env_key, scope, required, description)
values
  ('APP_URL', 'public', false, 'Canonical application URL; defaults to the Vercel production URL when omitted'),
  ('APP_NAME', 'public', false, 'Public application name'),
  ('APP_ENVIRONMENT', 'public', false, 'Public environment label; Vercel environment is used when omitted')
on conflict (env_key) do update
set scope = excluded.scope,
    required = excluded.required,
    description = excluded.description;