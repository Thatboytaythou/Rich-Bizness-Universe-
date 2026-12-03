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
commit;
