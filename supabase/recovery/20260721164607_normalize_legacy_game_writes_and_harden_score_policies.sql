create or replace function public.rb_normalize_game_session_write()
returns trigger
language plpgsql
security definer
set search_path to 'public','auth'
as $function$
declare
  v_game public.games%rowtype;
  v_profile public.profiles%rowtype;
begin
  if new.user_id is null then new.user_id:=auth.uid(); end if;
  if new.user_id is distinct from auth.uid() and auth.role()<>'service_role' then
    raise exception 'Invalid game session owner';
  end if;

  if new.game_id is not null then
    select * into v_game from public.games where id=new.game_id;
  elsif nullif(new.game_slug,'') is not null then
    select * into v_game from public.games where slug=new.game_slug;
  end if;
  if not found then raise exception 'Unknown game'; end if;

  new.game_id:=v_game.id;
  new.game_slug:=v_game.slug;
  new.platform_type:=left(coalesce(nullif(new.platform_type,''),'web'),40);
  new.duration_seconds:=greatest(coalesce(new.duration_seconds,0),0);
  new.score:=greatest(coalesce(new.score,0),0);
  new.metadata:=coalesce(new.metadata,'{}'::jsonb)||jsonb_build_object(
    'normalized_by','rb_normalize_game_session_write_v1'
  );

  select * into v_profile from public.profiles where id=new.user_id;
  new.username:=coalesce(nullif(new.username,''),v_profile.username);
  new.display_name:=coalesce(nullif(new.display_name,''),v_profile.display_name);
  return new;
end;
$function$;

drop trigger if exists rb_normalize_game_session_write on public.game_sessions;
create trigger rb_normalize_game_session_write
before insert or update on public.game_sessions
for each row execute function public.rb_normalize_game_session_write();

create or replace function public.rb_normalize_game_score_write()
returns trigger
language plpgsql
security definer
set search_path to 'public','auth'
as $function$
declare
  v_game public.games%rowtype;
  v_profile public.profiles%rowtype;
  v_canonical boolean;
begin
  if new.user_id is null then new.user_id:=auth.uid(); end if;
  if new.user_id is distinct from auth.uid() and auth.role()<>'service_role' then
    raise exception 'Invalid game score owner';
  end if;

  if new.game_id is not null then
    select * into v_game from public.games where id=new.game_id;
  elsif nullif(new.game_slug,'') is not null then
    select * into v_game from public.games where slug=new.game_slug;
  end if;
  if not found then raise exception 'Unknown game'; end if;

  new.game_id:=v_game.id;
  new.game_slug:=v_game.slug;
  new.score:=least(greatest(coalesce(new.score,0),0),2147483647);
  new.mode:=left(coalesce(nullif(new.mode,''),'standard'),40);
  new.platform_type:=left(coalesce(nullif(new.platform_type,''),'web'),40);
  new.metadata:=coalesce(new.metadata,'{}'::jsonb)||jsonb_build_object(
    'normalized_by','rb_normalize_game_score_write_v1'
  );

  select * into v_profile from public.profiles where id=new.user_id;
  new.username:=coalesce(nullif(new.username,''),v_profile.username);
  new.display_name:=coalesce(nullif(new.display_name,''),v_profile.display_name);

  v_canonical:=coalesce(new.metadata->>'contract','')='rb_game_action_v2'
    and nullif(new.metadata->>'session_key','') is not null;
  if not v_canonical then
    new.is_verified:=false;
    new.anti_cheat_status:='legacy_pending_review';
  end if;
  return new;
end;
$function$;

drop trigger if exists rb_normalize_game_score_write on public.game_scores;
create trigger rb_normalize_game_score_write
before insert or update on public.game_scores
for each row execute function public.rb_normalize_game_score_write();

create or replace function public.rb_normalize_game_progress_write()
returns trigger
language plpgsql
security definer
set search_path to 'public','auth'
as $function$
begin
  if new.user_id is null then new.user_id:=auth.uid(); end if;
  if new.user_id is distinct from auth.uid() and auth.role()<>'service_role' then
    raise exception 'Invalid game progress owner';
  end if;
  if not exists(select 1 from public.games where id=new.game_id and is_active=true) then
    raise exception 'Unknown game';
  end if;
  new.current_level:=greatest(coalesce(new.current_level,1),1);
  new.xp:=greatest(coalesce(new.xp,0),0);
  new.best_score:=greatest(coalesce(new.best_score,0),0);
  new.total_play_seconds:=greatest(coalesce(new.total_play_seconds,0),0);
  new.progress:=coalesce(new.progress,'{}'::jsonb)||jsonb_build_object('normalized_by','rb_normalize_game_progress_write_v1');
  new.settings:=coalesce(new.settings,'{}'::jsonb);
  new.inventory:=coalesce(new.inventory,'{}'::jsonb);
  new.achievements:=coalesce(new.achievements,'[]'::jsonb);
  new.last_checkpoint:=coalesce(new.last_checkpoint,'{}'::jsonb);
  new.updated_at:=now();
  return new;
end;
$function$;

drop trigger if exists rb_normalize_game_progress_write on public.game_player_progress;
create trigger rb_normalize_game_progress_write
before insert or update on public.game_player_progress
for each row execute function public.rb_normalize_game_progress_write();

drop policy if exists game_scores_owner_update on public.game_scores;
create policy game_scores_no_client_update
on public.game_scores
for update
to authenticated
using (false)
with check (false);

drop policy if exists game_sessions_owner_update on public.game_sessions;
create policy game_sessions_owner_update
on public.game_sessions
for update
to authenticated
using (user_id=auth.uid())
with check (user_id=auth.uid());