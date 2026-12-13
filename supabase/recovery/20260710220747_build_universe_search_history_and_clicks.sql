create table if not exists public.search_queries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete cascade,
  query text not null,
  result_count integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.search_clicks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete cascade,
  query text,
  result_type text not null,
  target_url text not null,
  target_title text,
  created_at timestamptz not null default now()
);

alter table public.search_queries enable row level security;
alter table public.search_clicks enable row level security;

drop policy if exists search_queries_owner_select on public.search_queries;
create policy search_queries_owner_select on public.search_queries for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists search_queries_owner_insert on public.search_queries;
create policy search_queries_owner_insert on public.search_queries for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists search_queries_owner_delete on public.search_queries;
create policy search_queries_owner_delete on public.search_queries for delete to authenticated using ((select auth.uid()) = user_id);

drop policy if exists search_clicks_owner_select on public.search_clicks;
create policy search_clicks_owner_select on public.search_clicks for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists search_clicks_owner_insert on public.search_clicks;
create policy search_clicks_owner_insert on public.search_clicks for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists search_clicks_owner_delete on public.search_clicks;
create policy search_clicks_owner_delete on public.search_clicks for delete to authenticated using ((select auth.uid()) = user_id);

create index if not exists search_queries_user_created_at_idx on public.search_queries(user_id, created_at desc);
create index if not exists search_queries_query_idx on public.search_queries(query);
create index if not exists search_clicks_user_created_at_idx on public.search_clicks(user_id, created_at desc);
create index if not exists search_clicks_result_type_idx on public.search_clicks(result_type);
