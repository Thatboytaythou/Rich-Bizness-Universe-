-- Isolated verification only. Never apply directly to production.
begin;
DO $$BEGIN IF current_database()<>'rb_dm_admission_fixture' OR inet_server_addr() IS NOT NULL OR current_user<>'postgres' THEN RAISE EXCEPTION 'Disposable fixture only'; END IF; END$$;
CREATE OR REPLACE FUNCTION public.rb_create_direct_thread(p_other_user uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions', 'auth', 'storage', 'pg_temp'
AS $function$
declare
  v_me uuid := auth.uid();
  v_thread uuid;
  v_title text;
  v_dm_privacy text;
  v_allow_messages boolean;
begin
  if v_me is null or coalesce(auth.jwt()->>'is_anonymous','false')<>'false' then raise exception 'Authentication required' using errcode='42501'; end if;
  if p_other_user is null or p_other_user=v_me then raise exception 'Invalid recipient'; end if;
  -- Serialize creation of the same pair in either direction.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('rb-dm-pair:'||least(v_me,p_other_user)::text||':'||greatest(v_me,p_other_user)::text,0));
  if not exists(select 1 from public.profiles where id=v_me and coalesce(account_status,'active')='active') then raise exception 'Sender unavailable' using errcode='42501'; end if;
  if not exists(select 1 from public.profiles where id=p_other_user and coalesce(account_status,'active')='active') then raise exception 'Recipient unavailable'; end if;

  select
    coalesce((p.privacy_config->>'allow_messages')::boolean, true),
    coalesce(us.dm_privacy, 'followers')
  into v_allow_messages, v_dm_privacy
  from public.profiles p
  left join public.user_settings us on us.user_id=p.id
  where p.id=p_other_user;

  if not coalesce(v_allow_messages,true) then raise exception 'Recipient is not accepting messages'; end if;
  if v_dm_privacy not in ('everyone','followers') then raise exception 'Recipient is not accepting messages'; end if;
  if v_dm_privacy='followers' and not exists(
    select 1 from public.followers
    where follower_id=v_me and following_id=p_other_user
  ) then
    raise exception 'Follow this member before starting a message';
  end if;

  select t.id into v_thread
  from public.dm_threads t
  where t.thread_type='direct'
    and exists(select 1 from public.dm_thread_members m where m.thread_id=t.id and m.user_id=v_me and m.status='active')
    and exists(select 1 from public.dm_thread_members m where m.thread_id=t.id and m.user_id=p_other_user and m.status='active')
    and 2=(select count(*) from public.dm_thread_members m where m.thread_id=t.id and m.status='active')
  limit 1;

  if v_thread is not null then
    if not exists(select 1 from rb_dm_private.trusted_threads where thread_id=v_thread) then raise exception 'Existing thread requires review' using errcode='42501'; end if;
    return v_thread;
  end if;

  select coalesce(display_name,username,'Rich Member') into v_title from public.profiles where id=p_other_user;
  insert into public.dm_threads(title,thread_type,created_by,last_message,last_message_at)
  values(v_title,'direct',v_me,'Conversation started',now()) returning id into v_thread;

  insert into public.dm_thread_members(thread_id,user_id,role,status)
  values(v_thread,v_me,'owner','active'),(v_thread,p_other_user,'member','active');
  insert into rb_dm_private.trusted_threads(thread_id) values(v_thread);
  return v_thread;
end;
$function$;
CREATE OR REPLACE FUNCTION public.rb_dm_start_call(p_thread_id uuid, p_call_type text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions', 'auth', 'storage', 'pg_temp'
AS $function$
declare v_user uuid:=auth.uid(); v_type text:=lower(trim(coalesce(p_call_type,'audio'))); v_call uuid; v_room text; v_other uuid; v_privacy text; v_allow boolean;
begin
 if not coalesce(rb_dm_private.member(p_thread_id::text),false) then raise exception 'Thread unavailable' using errcode='42501'; end if;
 perform 1 from public.dm_threads where id=p_thread_id and thread_type='direct' for no key update;
 if not found then raise exception 'Direct thread required' using errcode='42501'; end if;
 if (select count(*) from public.dm_thread_members where thread_id=p_thread_id and status='active')<>2 then raise exception 'Active pair required' using errcode='42501'; end if;
 select user_id into strict v_other from public.dm_thread_members where thread_id=p_thread_id and status='active' and user_id<>v_user;
 if not exists(select 1 from public.profiles where id=v_user and coalesce(account_status,'active')='active') then raise exception 'Sender unavailable' using errcode='42501'; end if;
 select coalesce(us.dm_privacy,'followers'),coalesce((p.privacy_config->>'allow_messages')::boolean,true)
 into v_privacy,v_allow from public.profiles p left join public.user_settings us on us.user_id=p.id where p.id=v_other and coalesce(p.account_status,'active')='active';
 if not found or not v_allow or v_privacy not in ('everyone','followers') or (v_privacy='followers' and not exists(select 1 from public.followers where follower_id=v_user and following_id=v_other)) then raise exception 'Recipient unavailable' using errcode='42501'; end if;
 if exists(select 1 from public.dm_call_sessions where thread_id=p_thread_id and ended_at is null and call_status in ('ringing','active')) then raise exception 'Existing call requires resolution' using errcode='42501'; end if;
 if v_type not in ('audio','video') then raise exception 'Unsupported call type'; end if;
 v_room:='rich-call-'||left(replace(gen_random_uuid()::text,'-',''),16);
 insert into public.dm_call_sessions(thread_id,started_by,call_type,call_status,livekit_room_name,call_theme,visual_style,metadata)
 values(p_thread_id,v_user,v_type,'ringing',v_room,'Rich Call','smoke-cloud',jsonb_build_object('source','rich-dm-rpc')) returning id into v_call;
 insert into public.dm_call_participants(call_id,user_id,role,status,audio_enabled,video_enabled,joined_at,metadata)
 select v_call,m.user_id,case when m.user_id=v_user then 'host' else 'participant' end,case when m.user_id=v_user then 'joined' else 'invited' end,true,v_type='video',case when m.user_id=v_user then now() else null end,jsonb_build_object('source','rich-dm-rpc')
 from public.dm_thread_members m where m.thread_id=p_thread_id and m.status='active';
 insert into rb_dm_private.trusted_calls(call_id) values(v_call);
 return jsonb_build_object('call_id',v_call,'room_name',v_room,'call_type',v_type);
end $function$;
REVOKE ALL ON FUNCTION public.rb_create_direct_thread(uuid),public.rb_dm_start_call(uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.rb_create_direct_thread(uuid),public.rb_dm_start_call(uuid,text) TO authenticated,service_role;
-- Restrict thread identity mutations as well as membership and call mutations.
REVOKE INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN ON public.dm_threads FROM PUBLIC,anon,authenticated;
commit;
