create table if not exists public.creator_dimension_access (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  dimension_key text not null check (dimension_key in ('on_the_go','dash_businesses','private_world','movies')),
  status text not null default 'pending' check (status in ('pending','active','expired','revoked','denied')),
  fee_cents integer not null default 0 check (fee_cents >= 0),
  currency text not null default 'usd',
  payment_provider text,
  payment_reference text,
  approved_by uuid references public.profiles(id) on delete set null,
  approved_at timestamptz,
  starts_at timestamptz,
  expires_at timestamptz,
  revoked_at timestamptz,
  notes text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(user_id, dimension_key)
);

create index if not exists creator_dimension_access_user_status_idx on public.creator_dimension_access(user_id, status);
create index if not exists creator_dimension_access_dimension_status_idx on public.creator_dimension_access(dimension_key, status);

alter table public.creator_dimension_access enable row level security;

drop policy if exists creator_dimension_access_select_own_or_admin on public.creator_dimension_access;
create policy creator_dimension_access_select_own_or_admin on public.creator_dimension_access
for select using (
  user_id = auth.uid()
  or exists (
    select 1 from public.admin_roles ar
    where ar.user_id = auth.uid() and ar.is_active = true and ar.permission_level >= 1
  )
);

drop policy if exists creator_dimension_access_insert_own_pending on public.creator_dimension_access;
create policy creator_dimension_access_insert_own_pending on public.creator_dimension_access
for insert with check (
  user_id = auth.uid() and status = 'pending'
);

drop policy if exists creator_dimension_access_admin_update on public.creator_dimension_access;
create policy creator_dimension_access_admin_update on public.creator_dimension_access
for update using (
  exists (
    select 1 from public.admin_roles ar
    where ar.user_id = auth.uid() and ar.is_active = true and ar.can_manage_platform = true
  )
) with check (
  exists (
    select 1 from public.admin_roles ar
    where ar.user_id = auth.uid() and ar.is_active = true and ar.can_manage_platform = true
  )
);

drop policy if exists creator_dimension_access_admin_delete on public.creator_dimension_access;
create policy creator_dimension_access_admin_delete on public.creator_dimension_access
for delete using (
  exists (
    select 1 from public.admin_roles ar
    where ar.user_id = auth.uid() and ar.is_active = true and ar.can_manage_platform = true
  )
);

insert into public.route_access_rules(route_key, route_path, gate, entry_cost_cents, required_role, is_active, metadata, created_at, updated_at)
values
  ('dimension_on_the_go','/creator-dimensions.html?dimension=on_the_go','paid_admin',5000,'creator',true,'{"label":"On The Go","future_host":"dimensions.rich-bizness.com"}'::jsonb,now(),now()),
  ('dimension_dash_businesses','/creator-dimensions.html?dimension=dash_businesses','paid_admin',7500,'creator',true,'{"label":"Dash Businesses","future_host":"dimensions.rich-bizness.com"}'::jsonb,now(),now()),
  ('dimension_private_world','/creator-dimensions.html?dimension=private_world','paid_admin',10000,'creator',true,'{"label":"Private World","future_host":"dimensions.rich-bizness.com"}'::jsonb,now(),now()),
  ('dimension_movies','/creator-dimensions.html?dimension=movies','paid_admin',12500,'creator',true,'{"label":"Movies","future_host":"dimensions.rich-bizness.com"}'::jsonb,now(),now())
on conflict (route_key) do update set
  route_path = excluded.route_path,
  gate = excluded.gate,
  entry_cost_cents = excluded.entry_cost_cents,
  required_role = excluded.required_role,
  is_active = excluded.is_active,
  metadata = coalesce(public.route_access_rules.metadata,'{}'::jsonb) || excluded.metadata,
  updated_at = now();

create or replace function public.rb_creator_dimension_snapshot()
returns jsonb
language sql
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'rules', coalesce((select jsonb_agg(to_jsonb(r) order by r.entry_cost_cents) from public.route_access_rules r where r.route_key like 'dimension_%' and r.is_active = true), '[]'::jsonb),
    'access', coalesce((select jsonb_agg(to_jsonb(a) order by a.dimension_key) from public.creator_dimension_access a where a.user_id = auth.uid()), '[]'::jsonb),
    'profile', coalesce((select jsonb_build_object('id',p.id,'is_creator',p.is_creator,'secret_access_level',p.secret_access_level,'vault_unlocked',p.vault_unlocked,'secret_room_keys',p.secret_room_keys,'rb_secret_rank',p.rb_secret_rank) from public.profiles p where p.id = auth.uid()), '{}'::jsonb)
  );
$$;

revoke all on function public.rb_creator_dimension_snapshot() from public;
grant execute on function public.rb_creator_dimension_snapshot() to authenticated;