-- Private casual game room only. No shared XP, payment, or existing save mutation.
begin;
create table if not exists public.party_royale_rooms (
 code text primary key check (code ~ '^[A-F0-9]{12}$'),
 owner_id uuid not null unique references auth.users(id) on delete cascade,
 version bigint not null default 0 check (version >= 0),
 state jsonb not null check (jsonb_typeof(state) = 'object' and octet_length(state::text) <= 32000),
 expires_at timestamptz not null
);
alter table public.party_royale_rooms enable row level security;
revoke all on table public.party_royale_rooms from public, anon, authenticated, service_role;
grant select, insert, update on table public.party_royale_rooms to service_role;
commit;
