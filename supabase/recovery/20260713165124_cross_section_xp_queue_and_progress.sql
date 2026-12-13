begin;
create table if not exists public.xp_rule_bindings (
  id uuid primary key default gen_random_uuid(),
  source_table text not null,
  source_action text not null default 'insert' check (source_action in ('insert','update','delete','rpc','system')),
  event_key text not null references public.xp_events(event_key) on delete cascade,
  section text not null,
  user_column text not null default 'user_id',
  award_strategy text not null default 'queue' check (award_strategy in ('queue','immediate','manual')),
  conditions jsonb not null default '{}'::jsonb,
  multiplier numeric not null default 1,
  cooldown_override_seconds integer,
  daily_limit_override integer,
  is_active boolean not null default true,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(source_table,source_action,event_key)
);

create table if not exists public.xp_event_queue (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  event_key text not null references public.xp_events(event_key) on delete cascade,
  section text not null,
  source_table text,
  source_id uuid,
  requested_xp integer,
  requested_coins integer,
  requested_rich_points integer,
  status text not null default 'queued' check (status in ('queued','processing','awarded','rejected','failed')),
  idempotency_key text not null unique,
  payload jsonb not null default '{}'::jsonb,
  error_message text,
  created_at timestamptz not null default now(),
  processed_at timestamptz
);

create table if not exists public.xp_section_progress (
  user_id uuid not null references public.profiles(id) on delete cascade,
  section text not null,
  xp_total bigint not null default 0,
  level integer not null default 1,
  current_streak integer not null default 0,
  longest_streak integer not null default 0,
  achievements jsonb not null default '[]'::jsonb,
  counters jsonb not null default '{}'::jsonb,
  last_event_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key(user_id,section)
);

alter table public.xp_rule_bindings enable row level security;
alter table public.xp_event_queue enable row level security;
alter table public.xp_section_progress enable row level security;

drop policy if exists "xp bindings public read" on public.xp_rule_bindings;
create policy "xp bindings public read" on public.xp_rule_bindings for select using (is_active = true);
drop policy if exists "xp queue owner read" on public.xp_event_queue;
create policy "xp queue owner read" on public.xp_event_queue for select using (auth.uid() = user_id);
drop policy if exists "xp section owner read" on public.xp_section_progress;
create policy "xp section owner read" on public.xp_section_progress for select using (auth.uid() = user_id);

insert into public.xp_rule_bindings(source_table,source_action,event_key,section,user_column)
values
 ('feed_posts','insert','feed_post_created','feed','user_id'),
 ('uploads','insert','upload_created','uploads','user_id'),
 ('music_tracks','insert','music_uploaded','music','user_id'),
 ('podcast_episodes','insert','music_drop','podcast','user_id'),
 ('radio_sessions','insert','radio_listen','radio','user_id'),
 ('live_streams','insert','live_stream_started','live','creator_id'),
 ('live_chat_messages','insert','live_chat','live','user_id'),
 ('game_sessions','insert','game_played','gaming','user_id'),
 ('game_scores','insert','game_score_submit','gaming','user_id'),
 ('sports_picks','insert','sports_pick_created','sports','user_id'),
 ('products','insert','store_product_created','store','seller_id'),
 ('store_orders','insert','purchase_made','store','buyer_id'),
 ('dm_messages','insert','dm_sent','messages','sender_id'),
 ('meta_visits','insert','meta_world_entered','meta','user_id')
on conflict do nothing;

create or replace function public.rb_queue_bound_xp_event()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
declare
  row_data jsonb;
  binding_record record;
  derived_user_id uuid;
  derived_source_id uuid;
  idem text;
begin
  row_data := to_jsonb(new);
  for binding_record in
    select * from public.xp_rule_bindings
    where source_table = tg_table_name
      and source_action = lower(tg_op)
      and is_active = true
  loop
    derived_user_id := nullif(row_data ->> binding_record.user_column,'')::uuid;
    derived_source_id := nullif(row_data ->> 'id','')::uuid;
    if derived_user_id is not null then
      idem := tg_table_name || ':' || coalesce(derived_source_id::text, gen_random_uuid()::text) || ':' || binding_record.event_key;
      insert into public.xp_event_queue(user_id,event_key,section,source_table,source_id,idempotency_key,payload)
      values(derived_user_id,binding_record.event_key,binding_record.section,tg_table_name,derived_source_id,idem,row_data)
      on conflict (idempotency_key) do nothing;
    end if;
  end loop;
  return new;
end;
$$;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'feed_posts','uploads','music_tracks','podcast_episodes','radio_sessions','live_streams',
    'live_chat_messages','game_sessions','game_scores','sports_picks','products','store_orders','dm_messages','meta_visits'
  ]
  LOOP
    EXECUTE format('drop trigger if exists %I on public.%I','rb_xp_queue_'||t,t);
    EXECUTE format('create trigger %I after insert on public.%I for each row execute function public.rb_queue_bound_xp_event()','rb_xp_queue_'||t,t);
  END LOOP;
END $$;

create index if not exists xp_queue_status_idx on public.xp_event_queue(status,created_at);
create index if not exists xp_queue_user_idx on public.xp_event_queue(user_id,created_at desc);
commit;