begin;
create table if not exists public.party_royale_tournaments(
 event_key text primary key check(event_key ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}-(solo|tag)$'),
 starts_at timestamptz not null,
 format text not null check(format in ('solo','tag') and event_key like '%-'||format),
 version bigint not null default 0 check(version>=0),
 state jsonb not null check(jsonb_typeof(state)='object' and octet_length(state::text)<=32000)
);
alter table public.party_royale_tournaments enable row level security;
revoke all on public.party_royale_tournaments from public,anon,authenticated,service_role;
grant select,insert,update on public.party_royale_tournaments to service_role;
alter table public.party_royale_rooms add column if not exists tournament_key text references public.party_royale_tournaments(event_key), add column if not exists tournament_stage text;
alter table public.party_royale_rooms drop constraint if exists party_royale_rooms_owner_id_key;
create unique index if not exists party_royale_casual_owner_unique on public.party_royale_rooms(owner_id) where tournament_key is null;
alter table public.party_royale_rooms add constraint party_royale_tournament_stage_pair check ((tournament_key is null and tournament_stage is null) or (tournament_key is not null and tournament_stage is not null and tournament_stage in ('heat-a','heat-b','final')));
alter table public.party_royale_rooms add constraint party_royale_tournament_stage_unique unique(tournament_key,tournament_stage);
commit;
