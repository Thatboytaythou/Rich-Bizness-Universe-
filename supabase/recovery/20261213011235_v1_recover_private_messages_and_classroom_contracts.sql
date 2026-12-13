-- Selective recovery of existing verified DM and classroom contracts at 735582c7585af05878f8c338daeebf4ad5b5d171. No historical data backfill.
DO $rb_guard$ BEGIN
IF to_regnamespace('rb_dm_private') IS NOT NULL OR to_regclass('public.rb_dm_private_assets') IS NOT NULL OR to_regclass('rb_learning_internal.classroom_calls') IS NOT NULL OR EXISTS(SELECT 1 FROM storage.buckets WHERE id='rich-dm-private') THEN RAISE EXCEPTION 'Existing private schema requires review'; END IF;
IF to_regclass('rb_learning_internal.mentor_consents') IS NULL OR to_regclass('public.rb_learning_review_requests') IS NULL THEN RAISE EXCEPTION 'Academy prerequisites missing'; END IF;
IF EXISTS(SELECT 1 FROM public.dm_threads) OR EXISTS(SELECT 1 FROM public.dm_thread_members) OR EXISTS(SELECT 1 FROM public.dm_call_sessions) OR EXISTS(SELECT 1 FROM public.dm_call_participants) OR EXISTS(SELECT 1 FROM public.dm_messages) OR EXISTS(SELECT 1 FROM public.dm_message_attachments) THEN RAISE EXCEPTION 'Existing DM history requires review before fresh admission'; END IF;
IF (SELECT count(*) FROM public.user_xp_ledger)<>489 OR (SELECT md5(string_agg(md5(to_jsonb(l)::text),',' ORDER BY id)) FROM public.user_xp_ledger l) IS DISTINCT FROM 'de9910983cc866afa6d844c46023fca1' THEN RAISE EXCEPTION 'Historical XP ledger changed'; END IF;
END $rb_guard$;
-- DEVELOPMENT PROPOSAL ONLY. Apply in an isolated Supabase environment after review.
-- Do not move, delete or expose legacy general-uploads objects automatically.

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('rich-dm-private','rich-dm-private',false,26214400,array['image/jpeg','image/png','image/webp','video/mp4','audio/mpeg','audio/mp4','audio/webm','audio/ogg','application/pdf','application/vnd.openxmlformats-officedocument.wordprocessingml.document'])
on conflict(id) do nothing;
do $$begin
 if not exists(select 1 from storage.buckets where id='rich-dm-private' and public=false and file_size_limit=26214400) then
   raise exception 'private DM bucket configuration mismatch';
 end if;
end$$;

-- New objects use <thread UUID>/<uploader UUID>/<random UUID>. No URL is persisted.
create table public.rb_dm_private_assets(
 id uuid primary key default gen_random_uuid(),
 thread_id uuid not null references public.dm_threads(id),
 message_id uuid not null unique references public.dm_messages(id),
 uploader_id uuid not null references auth.users(id),
 object_path text not null unique,
 file_name text not null,
 mime_type text not null,
 file_size bigint not null check(file_size between 1 and 26214400),
 created_at timestamptz not null default now()
);
alter table public.rb_dm_private_assets enable row level security;
revoke all on public.rb_dm_private_assets from public,anon,authenticated;
grant select on public.rb_dm_private_assets to authenticated;

create schema if not exists rb_dm_private;
revoke all on schema rb_dm_private from public,anon;
grant usage on schema rb_dm_private to authenticated;
-- Membership and call lifecycle must be server-owned; existing direct-create/read
-- SECURITY DEFINER RPCs remain available. Audit other clients before applying.
revoke insert,update,delete,truncate on public.dm_thread_members,public.dm_call_sessions,public.dm_call_participants from public,anon,authenticated;
-- Historical memberships may have been created under permissive policies. Do not
-- trust or backfill them automatically. An operator must reconcile each thread.
create table rb_dm_private.trusted_threads(thread_id uuid primary key references public.dm_threads(id), verified_at timestamptz not null default now());
revoke all on rb_dm_private.trusted_threads from public,anon,authenticated;
create function rb_dm_private.member(p_thread text) returns boolean
language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and coalesce(auth.jwt()->>'is_anonymous','false')='false' and exists(
 select 1 from public.dm_thread_members m join rb_dm_private.trusted_threads t on t.thread_id=m.thread_id where m.thread_id::text=p_thread and m.user_id=auth.uid() and m.status='active')
$$;
revoke all on function rb_dm_private.member(text) from public,anon;
grant execute on function rb_dm_private.member(text) to authenticated;
create policy rb_dm_private_asset_member_read on public.rb_dm_private_assets for select to authenticated
using (rb_dm_private.member(thread_id::text));

create function rb_dm_private.can_upload(p_path text) returns boolean
language sql stable security definer set search_path='' as $$
 select p_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9a-f-]{36}$'
 and split_part(p_path,'/',2)=auth.uid()::text
 and rb_dm_private.member(split_part(p_path,'/',1))
$$;
create function rb_dm_private.can_read(p_path text) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.rb_dm_private_assets a join public.dm_messages m on m.id=a.message_id
 where a.object_path=p_path and m.thread_id=a.thread_id and coalesce(m.is_deleted,false)=false and rb_dm_private.member(a.thread_id::text))
$$;
revoke all on function rb_dm_private.can_upload(text),rb_dm_private.can_read(text) from public,anon;
grant execute on function rb_dm_private.can_upload(text),rb_dm_private.can_read(text) to authenticated;
-- Permissive grants plus restrictive guards prevent existing broad storage policies
-- from bypassing this bucket's membership checks. Anonymous has no grant.
create policy rb_dm_private_upload on storage.objects for insert to authenticated
with check(bucket_id='rich-dm-private' and rb_dm_private.can_upload(name) and owner_id=auth.uid()::text);
create policy rb_dm_private_read on storage.objects for select to authenticated
using(bucket_id='rich-dm-private' and rb_dm_private.can_read(name));
create policy rb_dm_private_read_guard on storage.objects as restrictive for select to authenticated
using(bucket_id<>'rich-dm-private' or rb_dm_private.can_read(name));
create policy rb_dm_private_upload_guard on storage.objects as restrictive for insert to authenticated
with check(bucket_id<>'rich-dm-private' or (rb_dm_private.can_upload(name) and owner_id=auth.uid()::text));
create policy rb_dm_private_anon_guard on storage.objects as restrictive for all to anon
using(bucket_id<>'rich-dm-private') with check(bucket_id<>'rich-dm-private');
create policy rb_dm_private_no_replace on storage.objects as restrictive for update to authenticated
using(bucket_id<>'rich-dm-private') with check(bucket_id<>'rich-dm-private');
create policy rb_dm_private_no_delete on storage.objects as restrictive for delete to authenticated
using(bucket_id<>'rich-dm-private');

-- Finalize only an uploaded, caller-owned object. Verify metadata from Storage, not caller size/URL.
create function public.rb_dm_finalize_private_asset(p_thread_id uuid,p_object_path text,p_file_name text)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_user uuid:=auth.uid(); v_id uuid; v_size bigint; v_mime text; v_name text;
begin
 if not coalesce(rb_dm_private.can_upload(p_object_path),false) or split_part(p_object_path,'/',1)<>p_thread_id::text then
  raise exception 'not_authorized' using errcode='42501';
 end if;
 perform 1 from public.dm_thread_members where thread_id=p_thread_id and user_id=v_user and status='active' for update;
 if not found then raise exception 'not_authorized' using errcode='42501'; end if;
 select case when metadata->>'size' ~ '^[0-9]{1,10}$' then (metadata->>'size')::bigint else 0 end,metadata->>'mimetype'
 into v_size,v_mime from storage.objects where bucket_id='rich-dm-private' and name=p_object_path and owner_id=v_user::text for update;
 if not found or v_size is null or v_size not between 1 and 26214400 or v_mime is null or v_mime not in
 ('image/jpeg','image/png','image/webp','video/mp4','audio/mpeg','audio/mp4','audio/webm','audio/ogg','application/pdf','application/vnd.openxmlformats-officedocument.wordprocessingml.document') then
  raise exception 'invalid_private_object' using errcode='22023';
 end if;
 select message_id into v_id from public.rb_dm_private_assets where object_path=p_object_path and uploader_id=v_user;
 if found then return v_id; end if;
 v_name:=left(coalesce(nullif(btrim(p_file_name),''),'Attachment'),255);
 insert into public.dm_messages(thread_id,sender_id,body,message_type,metadata)
 values(p_thread_id,v_user,v_name,'file',jsonb_build_object('source','rich-dm-private')) returning id into v_id;
 insert into public.rb_dm_private_assets(thread_id,message_id,uploader_id,object_path,file_name,mime_type,file_size)
 values(p_thread_id,v_id,v_user,p_object_path,v_name,v_mime,v_size);
 update public.dm_threads set last_message='Private attachment',last_message_at=now(),last_message_user_id=v_user,updated_at=now() where id=p_thread_id;
 return v_id;
end$$;
revoke all on function public.rb_dm_finalize_private_asset(uuid,text,text) from public,anon;
grant execute on function public.rb_dm_finalize_private_asset(uuid,text,text) to authenticated;
-- Disable the legacy caller-supplied public URL path only when this proposal is actually approved/applied.
revoke execute on function public.rb_dm_finalize_attachment(uuid,text,text,text,bigint,text) from public,anon,authenticated;
-- This endpoint grants only verified active calls. The legacy room RPC is not
-- used by the new Vercel DM token branch. Calls also require operator review.
create table rb_dm_private.trusted_calls(call_id uuid primary key references public.dm_call_sessions(id), verified_at timestamptz not null default now());
revoke all on rb_dm_private.trusted_calls from public,anon,authenticated;
create function public.rb_dm_authorize_call_v2(p_call_id uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('allowed',true,'room',c.livekit_room_name,'call_type',c.call_type,'role',case when c.started_by=auth.uid() then 'host' else 'participant' end)
 from public.dm_call_sessions c join rb_dm_private.trusted_calls t on t.call_id=c.id
 where c.id=p_call_id and c.ended_at is null and c.call_status in ('ringing','active') and c.call_type in ('audio','video')
 and c.livekit_room_name ~ '^rich-call-[A-Za-z0-9_-]{3,100}$'
 and rb_dm_private.member(c.thread_id::text) and exists(select 1 from public.dm_call_participants p where p.call_id=c.id and p.user_id=auth.uid() and p.status in ('invited','joined'))
$$;
revoke all on function public.rb_dm_authorize_call_v2(uuid) from public,anon;
grant execute on function public.rb_dm_authorize_call_v2(uuid) to authenticated;
create function public.rb_dm_list_verified_calls_v2(p_thread_id uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',c.id,'call_type',c.call_type,'call_status',c.call_status)), '[]'::jsonb)
 from public.dm_call_sessions c where c.thread_id=p_thread_id and public.rb_dm_authorize_call_v2(c.id) is not null
$$;
revoke all on function public.rb_dm_list_verified_calls_v2(uuid) from public,anon;
grant execute on function public.rb_dm_list_verified_calls_v2(uuid) to authenticated;
create function public.rb_dm_private_storage_ready_v2(p_thread_id uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select rb_dm_private.member(p_thread_id::text) and exists(select 1 from storage.buckets where id='rich-dm-private' and public=false and file_size_limit=26214400)
$$;
revoke all on function public.rb_dm_private_storage_ready_v2(uuid) from public,anon;
grant execute on function public.rb_dm_private_storage_ready_v2(uuid) to authenticated;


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
-- DEVELOPMENT PROPOSAL ONLY. Requires reviewed DM and Academy proposals.
-- Trusted operator maps a verified call to a specific review; no browser can
-- create mappings, grant consent to another participant or choose a room name.

create table rb_learning_internal.classroom_calls(
 call_id uuid primary key references public.dm_call_sessions(id),
 request_id uuid not null references public.rb_learning_review_requests(id),
 active boolean not null default true
);
revoke all on rb_learning_internal.classroom_calls from public,anon,authenticated;
-- Ordinary private DM calls remain governed by the original verified guard.
-- Mapped classroom calls additionally require current mutual consent, exact
-- active pair membership and participation, and the existing trusted call.
create function rb_learning_internal.classroom_allowed(p_call uuid) returns boolean
language sql stable security invoker set search_path='' as $classroom$
 select not exists(select 1 from rb_learning_internal.classroom_calls where call_id=p_call)
 or exists(
  select 1 from rb_learning_internal.classroom_calls x
  join public.rb_learning_review_requests r on r.id=x.request_id
  join public.rb_learning_review_assignments a on a.request_id=r.id
  join rb_learning_internal.mentor_consents m on m.request_id=r.id and m.instructor_id=a.instructor_id
  join public.dm_call_sessions c on c.id=x.call_id
  where x.call_id=p_call and x.active and a.active and r.user_id<>a.instructor_id
   and m.learner_accepted and m.instructor_accepted and c.call_type='video'
   and auth.uid() in (r.user_id,a.instructor_id) and c.started_by in (r.user_id,a.instructor_id)
   and (select count(*) from public.dm_thread_members t where t.thread_id=c.thread_id and t.status='active')=2
   and (select count(*) from public.dm_thread_members t where t.thread_id=c.thread_id and t.status='active' and t.user_id in (r.user_id,a.instructor_id))=2
   and (select count(*) from public.dm_call_participants p where p.call_id=c.id and p.status in ('invited','joined'))=2
   and (select count(*) from public.dm_call_participants p where p.call_id=c.id and p.status in ('invited','joined') and p.user_id in (r.user_id,a.instructor_id))=2
 )
$classroom$;
revoke all on function rb_learning_internal.classroom_allowed(uuid) from public,anon,authenticated;
create or replace function public.rb_dm_authorize_call_v2(p_call_id uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('allowed',true,'room',c.livekit_room_name,'call_type',c.call_type,'role',case when c.started_by=auth.uid() then 'host' else 'participant' end)
 from public.dm_call_sessions c join rb_dm_private.trusted_calls t on t.call_id=c.id
 where c.id=p_call_id and c.ended_at is null and c.call_status in ('ringing','active') and c.call_type in ('audio','video')
 and c.livekit_room_name ~ '^rich-call-[A-Za-z0-9_-]{3,100}$'
 and rb_learning_internal.classroom_allowed(c.id)
 and rb_dm_private.member(c.thread_id::text) and exists(select 1 from public.dm_call_participants p where p.call_id=c.id and p.user_id=auth.uid() and p.status in ('invited','joined'))
$$;

revoke all on function public.rb_dm_authorize_call_v2(uuid) from public,anon;
grant execute on function public.rb_dm_authorize_call_v2(uuid) to authenticated;
create function rb_learning_internal.classroom_access(p_request uuid) returns jsonb
language sql stable security definer set search_path='' as $classroom$
 select jsonb_build_object('call_id',x.call_id,'thread_id',c.thread_id)
 from rb_learning_internal.classroom_calls x join public.dm_call_sessions c on c.id=x.call_id
 where x.request_id=p_request and x.active and auth.uid() is not null
 and public.rb_dm_authorize_call_v2(x.call_id) is not null
 order by x.call_id limit 1
$classroom$;
revoke all on function rb_learning_internal.classroom_access(uuid) from public,anon,authenticated;
grant execute on function rb_learning_internal.classroom_access(uuid) to authenticated;
create function public.rb_learning_classroom_access(p_request uuid) returns jsonb
language sql stable security invoker set search_path='' as $classroom$
 select rb_learning_internal.classroom_access(p_request)
$classroom$;
revoke all on function public.rb_learning_classroom_access(uuid) from public,anon,authenticated;
grant execute on function public.rb_learning_classroom_access(uuid) to authenticated;
-- Operator-only provisioning on a previously reviewed two-member DM thread.
-- A fresh call and room identifier are created in the same transaction.
create unique index rb_one_active_classroom on rb_learning_internal.classroom_calls(request_id) where active;
create function rb_learning_internal.provision_classroom(p_request uuid,p_thread uuid) returns uuid
language plpgsql security invoker set search_path='' as $provision$
declare learner uuid; instructor uuid; new_call uuid; existing_call uuid;
begin
 select r.user_id,a.instructor_id into learner,instructor
 from public.rb_learning_review_requests r join public.rb_learning_review_assignments a on a.request_id=r.id
 join rb_learning_internal.mentor_consents m on m.request_id=r.id and m.instructor_id=a.instructor_id
 where r.id=p_request and a.active and m.learner_accepted and m.instructor_accepted and r.user_id<>a.instructor_id
 for update of r,a,m;
 if not found then raise exception 'classroom_consent_required' using errcode='42501'; end if;
 if not exists(select 1 from rb_dm_private.trusted_threads where thread_id=p_thread)
 or (select count(*) from public.dm_thread_members where thread_id=p_thread and status='active')<>2
 or (select count(*) from public.dm_thread_members where thread_id=p_thread and status='active' and user_id in (learner,instructor))<>2
 then raise exception 'verified_pair_required' using errcode='42501'; end if;
 select x.call_id into existing_call from rb_learning_internal.classroom_calls x join public.dm_call_sessions c on c.id=x.call_id
 where x.request_id=p_request and x.active and c.thread_id=p_thread and c.ended_at is null and c.call_status in ('ringing','active');
 if existing_call is not null then return existing_call; end if;
 if exists(select 1 from rb_learning_internal.classroom_calls where request_id=p_request and active) then
  raise exception 'existing_classroom_requires_review';
 end if;
 new_call:=gen_random_uuid();
 insert into public.dm_call_sessions(id,thread_id,started_by,call_type,call_status,livekit_room_name)
 values(new_call,p_thread,instructor,'video','ringing','rich-call-'||replace(new_call::text,'-',''));
 insert into public.dm_call_participants(call_id,user_id,role,status,audio_enabled,video_enabled) values(new_call,learner,'participant','invited',true,true),(new_call,instructor,'host','invited',true,true);
 insert into rb_dm_private.trusted_calls(call_id) values(new_call);
 insert into rb_learning_internal.classroom_calls(call_id,request_id) values(new_call,p_request);
 return new_call;
end
$provision$;
revoke all on function rb_learning_internal.provision_classroom(uuid,uuid) from public,anon,authenticated;
-- Durable revocation record for a future server-side media cleanup consumer.
-- No room name or administrative credential is supplied by a client.
create table rb_learning_internal.classroom_revocations(
 call_id uuid primary key references public.dm_call_sessions(id),
 room_name text not null,
 requested_at timestamptz not null default now(),
 processed_at timestamptz
);
revoke all on rb_learning_internal.classroom_revocations from public,anon,authenticated;
create function rb_learning_internal.close_revoked_classrooms() returns trigger
language plpgsql security definer set search_path='' as $revoke$
begin
 if new.learner_accepted and new.instructor_accepted then return new; end if;
 insert into rb_learning_internal.classroom_revocations(call_id,room_name)
 select c.id,c.livekit_room_name from public.dm_call_sessions c
 join rb_learning_internal.classroom_calls x on x.call_id=c.id
 where x.request_id=new.request_id and x.active
 on conflict(call_id) do nothing;
 update public.dm_call_sessions c set call_status='ended',ended_at=coalesce(c.ended_at,now())
 from rb_learning_internal.classroom_calls x where x.call_id=c.id and x.request_id=new.request_id and x.active;
 update rb_learning_internal.classroom_calls set active=false where request_id=new.request_id and active;
 return new;
end
$revoke$;
revoke all on function rb_learning_internal.close_revoked_classrooms() from public,anon,authenticated;
create trigger rb_learning_close_revoked_classrooms after update of learner_accepted,instructor_accepted on rb_learning_internal.mentor_consents for each row
 when (old.learner_accepted and old.instructor_accepted and (not new.learner_accepted or not new.instructor_accepted))
 execute function rb_learning_internal.close_revoked_classrooms();
-- The server worker reads only retired classroom work. No client-supplied room names.
create function public.rb_classroom_pending_revocations() returns table(call_id uuid,room_name text)
language sql stable security definer set search_path='' as $cleanup$
 select q.call_id,q.room_name from rb_learning_internal.classroom_revocations q
 join rb_learning_internal.classroom_calls x on x.call_id=q.call_id
 join public.dm_call_sessions c on c.id=q.call_id
 where q.processed_at is null and not x.active and c.ended_at is not null
 and c.call_status='ended' and c.livekit_room_name=q.room_name
 and q.room_name ~ '^rich-call-[A-Za-z0-9_-]{3,100}$'
 order by q.requested_at,q.call_id limit 20
$cleanup$;
revoke all on function public.rb_classroom_pending_revocations() from public,anon,authenticated;
grant execute on function public.rb_classroom_pending_revocations() to service_role;
create function public.rb_classroom_ack_revocation(p_call uuid,p_room text) returns boolean
language sql security definer set search_path='' as $cleanup$
 with done as (
 update rb_learning_internal.classroom_revocations q set processed_at=coalesce(q.processed_at,now())
 from rb_learning_internal.classroom_calls x,public.dm_call_sessions c
 where q.call_id=p_call and q.room_name=p_room and x.call_id=q.call_id and not x.active
 and c.id=q.call_id and c.ended_at is not null and c.call_status='ended' and c.livekit_room_name=q.room_name
 returning q.call_id
 ) select exists(select 1 from done)
$cleanup$;
revoke all on function public.rb_classroom_ack_revocation(uuid,text) from public,anon,authenticated;
grant execute on function public.rb_classroom_ack_revocation(uuid,text) to service_role;
-- Participant-triggered delivery is scoped by the server-verified Rich ID.
-- Only service_role may call this function; browser roles cannot list room names.
create function public.rb_classroom_participant_revocations(p_request uuid,p_user uuid) returns table(call_id uuid,room_name text)
language sql stable security definer set search_path='' as $delivery$
 select q.call_id,q.room_name from rb_learning_internal.classroom_revocations q
 join rb_learning_internal.classroom_calls x on x.call_id=q.call_id
 join public.dm_call_sessions c on c.id=q.call_id
 where x.request_id=p_request and q.processed_at is null and not x.active
 and c.ended_at is not null and c.call_status='ended' and c.livekit_room_name=q.room_name
 and q.room_name ~ '^rich-call-[A-Za-z0-9_-]{3,100}$'
 and exists(select 1 from public.dm_call_participants p where p.call_id=q.call_id and p.user_id=p_user)
 order by q.requested_at,q.call_id limit 20
$delivery$;
revoke all on function public.rb_classroom_participant_revocations(uuid,uuid) from public,anon,authenticated;
grant execute on function public.rb_classroom_participant_revocations(uuid,uuid) to service_role;


ALTER TABLE rb_dm_private.trusted_threads ENABLE ROW LEVEL SECURITY;
ALTER TABLE rb_dm_private.trusted_calls ENABLE ROW LEVEL SECURITY;
ALTER TABLE rb_learning_internal.classroom_calls ENABLE ROW LEVEL SECURITY;
ALTER TABLE rb_learning_internal.classroom_revocations ENABLE ROW LEVEL SECURITY;
DO $rb_verify$ BEGIN
IF (SELECT count(*) FROM public.user_xp_ledger)<>489 OR (SELECT md5(string_agg(md5(to_jsonb(l)::text),',' ORDER BY id)) FROM public.user_xp_ledger l) IS DISTINCT FROM 'de9910983cc866afa6d844c46023fca1' THEN RAISE EXCEPTION 'Historical XP ledger changed'; END IF;
IF NOT EXISTS(SELECT 1 FROM storage.buckets WHERE id='rich-dm-private' AND public=false AND file_size_limit=26214400) THEN RAISE EXCEPTION 'Private bucket missing'; END IF;
IF (SELECT count(*) FROM pg_policies WHERE schemaname='storage' AND tablename='objects' AND policyname LIKE 'rb_dm_private%')<>7 THEN RAISE EXCEPTION 'Storage policy mismatch'; END IF;
IF EXISTS(SELECT 1 FROM unnest(ARRAY['dm_threads','dm_thread_members','dm_call_sessions','dm_call_participants']) AS n(name) WHERE has_table_privilege('authenticated','public.'||n.name,'INSERT') OR has_table_privilege('authenticated','public.'||n.name,'UPDATE') OR has_table_privilege('anon','public.'||n.name,'INSERT')) THEN RAISE EXCEPTION 'Client direct call admission remains writable'; END IF;
IF has_function_privilege('authenticated','public.rb_dm_finalize_attachment(uuid,text,text,text,bigint,text)','EXECUTE') OR has_function_privilege('anon','public.rb_dm_authorize_call_v2(uuid)','EXECUTE') OR has_function_privilege('authenticated','public.rb_classroom_pending_revocations()','EXECUTE') OR NOT has_function_privilege('service_role','public.rb_classroom_pending_revocations()','EXECUTE') THEN RAISE EXCEPTION 'Private call authorization boundary mismatch'; END IF;
END $rb_verify$;