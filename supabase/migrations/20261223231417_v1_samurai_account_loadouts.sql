-- Private Samurai skill presets, separate from score, XP and checkpoint history.
begin;
create table public.rb_samurai_account_loadouts (
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  mode text not null check (mode in ('havoc','ascendant','private')),
  school text not null check (school in ('earth','water','air','fire','light','dark','necromancer','summoner')),
  skills integer not null check (skills between 0 and 1023),
  slot integer not null check (slot between -1 and 9),
  primary key (user_id,mode,school),
  constraint samurai_ascendant_budget check (mode <> 'ascendant' or bit_count(skills::bit(10)) <= 3),
  constraint samurai_prerequisites check (
    ((skills & 6)=0 or (skills & 1)=1)
    and ((skills & 24)=0 or (skills & 2)=2)
    and ((skills & 96)=0 or (skills & 4)=4)
    and ((skills & 128)=0 or (skills & 48)=48)
    and ((skills & 768)=0 or (skills & 72)=72)
  ),
  constraint samurai_slot_unlocked check (slot = -1 or (skills & (1 << slot)) <> 0)
);
alter table public.rb_samurai_account_loadouts enable row level security;
revoke all on public.rb_samurai_account_loadouts from public,anon,authenticated;
grant select,insert,update on public.rb_samurai_account_loadouts to authenticated;
create policy samurai_loadout_owner_read on public.rb_samurai_account_loadouts for select to authenticated
  using ((select auth.uid()) = user_id);
create policy samurai_loadout_owner_insert on public.rb_samurai_account_loadouts for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy samurai_loadout_owner_update on public.rb_samurai_account_loadouts for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
commit;
