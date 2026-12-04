-- DEVELOPMENT PROPOSAL ONLY. Requires reviewed DM and Academy proposals.
-- Trusted operator maps a verified call to a specific review; no browser can
-- create mappings, grant consent to another participant or choose a room name.
begin;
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
 insert into public.dm_call_participants(call_id,user_id,status) values(new_call,learner,'invited'),(new_call,instructor,'invited');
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
commit;
