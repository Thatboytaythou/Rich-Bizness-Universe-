begin;

create table if not exists public.game_save_history (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references public.games(id) on delete cascade,
  game_slug text not null,
  user_id uuid not null references public.profiles(id) on delete cascade,
  save_version integer not null default 2,
  checkpoint jsonb not null default '{}'::jsonb,
  checksum text,
  source text not null default 'canonical',
  created_at timestamptz not null default now()
);

create index if not exists game_save_history_user_game_created_idx
  on public.game_save_history(user_id, game_id, created_at desc);

alter table public.game_save_history enable row level security;
drop policy if exists "game save history owner read" on public.game_save_history;
create policy "game save history owner read" on public.game_save_history
  for select to authenticated using (user_id = auth.uid());

create or replace function public.rb_game_save_action(
  p_action text,
  p_game_slug text,
  p_payload jsonb default '{}'::jsonb
) returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_user uuid := auth.uid();
  v_game public.games%rowtype;
  v_progress public.game_player_progress%rowtype;
  v_checkpoint jsonb;
  v_envelope jsonb;
  v_version int := greatest(2, coalesce(nullif(p_payload->>'save_version','')::int, 2));
  v_checksum text;
  v_source text := left(coalesce(nullif(p_payload->>'source',''),'canonical-client'),80);
  v_now timestamptz := now();
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  select * into v_game from public.games where slug=p_game_slug and is_active=true and is_playable=true;
  if not found then raise exception 'Game unavailable'; end if;

  select * into v_progress from public.game_player_progress
    where game_id=v_game.id and user_id=v_user for update;

  if p_action='load' then
    if not found then
      return jsonb_build_object('ok',true,'game_id',v_game.id,'game_slug',v_game.slug,'save_version',2,'checkpoint','{}'::jsonb,'exists',false,'contract','rb-game-save-v2');
    end if;
    v_envelope := coalesce(v_progress.last_checkpoint,'{}'::jsonb);
    if coalesce(v_envelope->>'contract','') <> 'rb-game-save-v2' then
      v_envelope := jsonb_build_object(
        'contract','rb-game-save-v2','save_version',2,'game_slug',v_game.slug,
        'saved_at',coalesce(v_progress.updated_at,v_now),'source','legacy-cloud-migration',
        'checkpoint',coalesce(v_progress.last_checkpoint,'{}'::jsonb),
        'legacy',true
      );
    end if;
    return jsonb_build_object('ok',true,'game_id',v_game.id,'game_slug',v_game.slug,'exists',true,'save',v_envelope,'contract','rb-game-save-v2');

  elsif p_action='save' then
    v_checkpoint := coalesce(p_payload->'checkpoint','{}'::jsonb);
    if jsonb_typeof(v_checkpoint) <> 'object' then raise exception 'Checkpoint must be a JSON object'; end if;
    if pg_column_size(v_checkpoint) > 1048576 then raise exception 'Checkpoint exceeds 1 MB'; end if;
    v_checksum := encode(digest(convert_to(v_checkpoint::text,'UTF8'),'sha256'),'hex');
    v_envelope := jsonb_build_object(
      'contract','rb-game-save-v2','save_version',v_version,'game_slug',v_game.slug,
      'game_version',v_game.version,'saved_at',v_now,'source',v_source,
      'checksum',v_checksum,'checkpoint',v_checkpoint,
      'device',coalesce(p_payload->'device','{}'::jsonb),
      'metadata',coalesce(p_payload->'metadata','{}'::jsonb)
    );

    if found and coalesce(v_progress.last_checkpoint,'{}'::jsonb) <> '{}'::jsonb then
      insert into public.game_save_history(game_id,game_slug,user_id,save_version,checkpoint,checksum,source)
      values(v_game.id,v_game.slug,v_user,
        greatest(1,coalesce((v_progress.last_checkpoint->>'save_version')::int,1)),
        v_progress.last_checkpoint,
        v_progress.last_checkpoint->>'checksum',
        coalesce(v_progress.last_checkpoint->>'source','legacy'));
    end if;

    insert into public.game_player_progress(
      game_id,user_id,current_level,xp,best_score,progress,settings,inventory,achievements,last_checkpoint,total_play_seconds,last_played_at,updated_at
    ) values (
      v_game.id,v_user,1,0,0,'{}'::jsonb,'{}'::jsonb,'{}'::jsonb,'[]'::jsonb,v_envelope,0,v_now,v_now
    ) on conflict(game_id,user_id) do update set
      last_checkpoint=excluded.last_checkpoint,
      last_played_at=v_now,
      updated_at=v_now,
      progress=coalesce(public.game_player_progress.progress,'{}'::jsonb)
        || jsonb_build_object('save_contract','rb-game-save-v2','save_version',v_version,'last_saved_at',v_now);

    delete from public.game_save_history h
      where h.user_id=v_user and h.game_id=v_game.id
        and h.id not in (
          select id from public.game_save_history
          where user_id=v_user and game_id=v_game.id
          order by created_at desc limit 10
        );

    return jsonb_build_object('ok',true,'game_id',v_game.id,'game_slug',v_game.slug,'save_version',v_version,'checksum',v_checksum,'saved_at',v_now,'contract','rb-game-save-v2');

  elsif p_action='history' then
    return jsonb_build_object('ok',true,'history',coalesce((
      select jsonb_agg(jsonb_build_object('id',id,'save_version',save_version,'checksum',checksum,'source',source,'created_at',created_at) order by created_at desc)
      from (select * from public.game_save_history where user_id=v_user and game_id=v_game.id order by created_at desc limit 10) h
    ),'[]'::jsonb),'contract','rb-game-save-v2');
  else
    raise exception 'Unsupported save action';
  end if;
end;
$$;

revoke all on function public.rb_game_save_action(text,text,jsonb) from public;
grant execute on function public.rb_game_save_action(text,text,jsonb) to authenticated;

update public.games
set save_schema = jsonb_build_object(
  'contract','rb-game-save-v2',
  'version',2,
  'cloud_table','game_player_progress',
  'history_table','game_save_history',
  'local_key',concat('rb:game:',slug,':save:v2'),
  'legacy',coalesce(save_schema,'{}'::jsonb),
  'max_checkpoint_bytes',1048576,
  'history_limit',10
),
updated_at=now()
where is_active=true;

commit;