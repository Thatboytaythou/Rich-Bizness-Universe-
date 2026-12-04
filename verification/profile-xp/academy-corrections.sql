\set ON_ERROR_STOP on
begin;
DO $$BEGIN IF current_database() <> 'rb_academy_combined_fixture' OR current_user <> 'postgres' OR inet_server_addr() IS NOT NULL THEN RAISE EXCEPTION 'Disposable Academy fixture required'; END IF; END$$;
-- Fixture-only candidate changes: existing canonical processor, initial certificate issuance only, explicit classroom roles.
\ir canonical-processor.sql
create or replace function rb_learning_internal.approve_review(p_request uuid) returns uuid
language plpgsql security definer set search_path='' as $review$
declare v_review public.rb_learning_review_requests%rowtype; v_instructor uuid:=auth.uid(); v_cert uuid;
begin
 if v_instructor is null or coalesce(auth.jwt()->>'is_anonymous','false')<>'false' then
  raise exception 'review_not_authorized' using errcode='42501';
 end if;
 select r.* into v_review from public.rb_learning_review_requests r
 join public.rb_learning_review_assignments a on a.request_id=r.id
 where r.id=p_request and a.active and a.instructor_id=v_instructor and r.user_id<>v_instructor
 for update of r,a;
 if not found then raise exception 'review_not_authorized' using errcode='42501'; end if;
 insert into public.rb_learning_certificates(request_id,user_id,class_id,instructor_id)
 values(v_review.id,v_review.user_id,v_review.class_id,v_instructor)
 on conflict(user_id,class_id) do nothing returning id into v_cert;
 if v_cert is null then
  select id into v_cert from public.rb_learning_certificates where user_id=v_review.user_id and class_id=v_review.class_id;
 else
  -- Only newly issued certificates can earn XP. Never backfill on replay.
  perform rb_learning_internal.enqueue_certificate(v_cert);
 end if;
 return v_cert;
end
$review$;
create or replace function rb_learning_internal.provision_classroom(p_request uuid,p_thread uuid) returns uuid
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
commit;
