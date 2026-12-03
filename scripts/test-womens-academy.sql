-- Shares only the disposable organization fixture's users and role definitions.
\ir ../docs/development/womens-academy.sql
set role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',false);
do $$begin
 if exists(select from public.rb_learning_classes) then raise exception 'undeclared reader received classes'; end if;
end$$;
insert into public.rb_learning_preferences values(auth.uid(),'female')
on conflict(user_id) do update set user_id=excluded.user_id, gender=excluded.gender;
do $$begin
 if (select count(*) from public.rb_learning_classes) <> 5 then raise exception 'eligible catalog incomplete'; end if;
end$$;
insert into public.rb_learning_projects(user_id,class_id,goal,work,next_step,finished,revision)
values(auth.uid(),'first-offer','Prints','18 minus 6 equals 12','Test at the fair',true,'00000000-0000-4000-8000-000000000001');
update public.rb_learning_projects set revision='00000000-0000-4000-8000-000000000002'
where class_id='first-offer' and revision='00000000-0000-4000-8000-000000000001';
do $$begin
 update public.rb_learning_projects set goal='stale' where revision='00000000-0000-4000-8000-000000000001';
 if found then raise exception 'stale project overwritten'; end if;
 begin
   update public.rb_learning_projects set work='' where class_id='first-offer';
   raise exception 'empty finished project accepted';
 exception when check_violation then null; end;
end$$;
select set_config('request.jwt.claim.sub','22222222-2222-4222-8222-222222222222',false);
insert into public.rb_learning_preferences values(auth.uid(),'female');
do $$begin
 if exists(select from public.rb_learning_projects) or (select count(*) from public.rb_learning_preferences) <> 1 then raise exception 'another learner visible'; end if;
 update public.rb_learning_projects set goal='unrelated';
 if found then raise exception 'another project changed'; end if;
 begin
   insert into public.rb_learning_projects(user_id,class_id,goal,work,next_step) values('11111111-1111-4111-8111-111111111111','cash-calendar','','','');
   raise exception 'another project created';
 exception when insufficient_privilege then null; end;
end$$;
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',false);
update public.rb_learning_preferences set gender='undisclosed';
do $$begin
 if exists(select from public.rb_learning_classes) or exists(select from public.rb_learning_projects) then raise exception 'withdrawn preference retained access'; end if;
 begin
  insert into public.rb_learning_projects(user_id,class_id,goal,work,next_step) values(auth.uid(),'cash-calendar','','','');
  raise exception 'unenrolled project accepted';
 exception when insufficient_privilege then null; end;
end$$;
update public.rb_learning_preferences set gender='male';
do $$begin
 if exists(select from public.rb_learning_classes) or exists(select from public.rb_learning_projects) then raise exception 'male preference retained access'; end if;
end$$;
update public.rb_learning_preferences set gender='nonbinary';
do $$begin
 if exists(select from public.rb_learning_classes) or exists(select from public.rb_learning_projects) then raise exception 'nonbinary preference retained access'; end if;
end$$;
update public.rb_learning_preferences set gender='female';
do $$begin
 if has_table_privilege(current_user,'public.rb_learning_classes','insert') or has_table_privilege(current_user,'public.rb_learning_classes','update') or has_table_privilege(current_user,'public.rb_learning_classes','delete') then raise exception 'learner can modify class catalog'; end if;
 if not exists(select 1 from public.rb_learning_projects where goal='Prints' and finished) then raise exception 'saved work lost on re-entry'; end if;
end$$;
reset role;
set role anon;
do $$begin
 if has_table_privilege(current_user,'public.rb_learning_classes','select') or
    has_table_privilege(current_user,'public.rb_learning_preferences','select') or
    has_table_privilege(current_user,'public.rb_learning_projects','select') then raise exception 'anonymous access'; end if;
end$$;
reset role;

-- Explicit learner submission and trusted operator assignment, all synthetic.
\ir test-academy-xp-fixture.sql
\ir ../docs/development/academy-review-proposal.sql
set role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',false);
insert into public.rb_learning_review_requests(user_id,class_id,revision,goal,work,next_step)
select user_id,class_id,revision,goal,work,next_step from public.rb_learning_projects where class_id='first-offer';
do $test$begin
 if (select count(*) from public.rb_learning_review_requests)<>1 then raise exception 'review submission missing'; end if;
 begin
  insert into public.rb_learning_review_requests(user_id,class_id,revision,goal,work,next_step)
  values(auth.uid(),'first-offer',gen_random_uuid(),'Forged','Forged','Forged');
  raise exception 'forged snapshot submitted';
 exception when insufficient_privilege then null; end;
 if has_table_privilege(current_user,'public.rb_learning_certificates','insert') or has_table_privilege(current_user,'public.rb_learning_review_assignments','insert') then raise exception 'learner can issue or assign'; end if;
 begin
  perform public.rb_learning_approve_review(id) from public.rb_learning_review_requests;
  raise exception 'learner self-approved';
 exception when insufficient_privilege then null; end;
end$test$;
reset role;
insert into public.rb_learning_review_assignments(request_id,instructor_id)
select id,'22222222-2222-4222-8222-222222222222' from public.rb_learning_review_requests;
set role authenticated;
select set_config('request.jwt.claim.sub','33333333-3333-4333-8333-333333333333',false);
do $test$begin
 if exists(select from public.rb_learning_review_requests) or exists(select from public.rb_learning_certificates) then raise exception 'unassigned review disclosure'; end if;
end$test$;
select set_config('request.jwt.claim.sub','22222222-2222-4222-8222-222222222222',false);
do $test$declare first_id uuid; second_id uuid; req uuid;begin
 select id into req from public.rb_learning_review_requests;
 if req is null then raise exception 'assigned snapshot unavailable'; end if;
 first_id:=public.rb_learning_approve_review(req); second_id:=public.rb_learning_approve_review(req);
 if first_id is null or first_id<>second_id then raise exception 'certificate replay mismatch'; end if;
 if exists(select from public.rb_learning_certificates) then raise exception 'instructor sees private learner certificate'; end if;
end$test$;
reset role;
update public.rb_learning_review_assignments set active=false;
set role authenticated;
do $test$begin
 if exists(select from public.rb_learning_review_requests) then raise exception 'revoked assignment leaked snapshot'; end if;
end$test$;
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',false);
do $test$begin
 if (select count(*) from public.rb_learning_certificates)<>1 then raise exception 'certificate missing or duplicated'; end if;
end$test$;
reset role;
set role anon;
do $test$begin
 if has_function_privilege(current_user,'public.rb_learning_approve_review(uuid)','execute') or has_table_privilege(current_user,'public.rb_learning_certificates','select') then raise exception 'anonymous certificate privilege'; end if;
end$test$;
reset role;
\echo Academy review and certificate fixture passed

-- The existing certificate was issued while the Academy event was absent.
do $xp$begin
 if exists(select from public.xp_event_queue) or exists(select from public.user_xp_ledger) then raise exception 'unconfigured Academy event awarded XP'; end if;
end$xp$;
-- Fixture-only award amounts. No production event is registered by this proposal.
insert into public.xp_events values('academy_certificate_verified','academy',25,0,0,true,0,0);
update public.rb_learning_review_assignments set active=true;
set role authenticated;
select set_config('request.jwt.claim.sub','22222222-2222-4222-8222-222222222222',false);
select public.rb_learning_approve_review(id) from public.rb_learning_review_requests;
select public.rb_learning_approve_review(id) from public.rb_learning_review_requests;
do $xp$begin
 if has_function_privilege(current_user,'rb_learning_internal.enqueue_certificate(uuid)','execute') or has_table_privilege(current_user,'public.xp_event_queue','insert') then raise exception 'browser can enqueue rewards'; end if;
end$xp$;
reset role;
do $xp$begin
 if (select count(*) from public.xp_event_queue where status='awarded' and source_table='rb_learning_certificates')<>1 then raise exception 'canonical queue award missing or duplicated'; end if;
 if (select count(*) from public.user_xp_ledger)<>1 then raise exception 'duplicate ledger award'; end if;
 if not exists(select 1 from public.user_levels where user_id='11111111-1111-4111-8111-111111111111' and xp_total=25 and rich_points=0 and coins=0) then raise exception 'canonical level or currency isolation failure'; end if;
end$xp$;
-- Even a privileged duplicate queue row with a different idempotency key
-- must not duplicate the persisted-source award in the canonical processor.
insert into public.xp_event_queue(user_id,event_key,section,source_table,source_id,idempotency_key)
select user_id,event_key,section,source_table,source_id,'fixture-replay:'||source_id::text from public.xp_event_queue;
do $xp$begin
 if (select count(*) from public.user_xp_ledger)<>1 or (select xp_total from public.user_levels where user_id='11111111-1111-4111-8111-111111111111')<>25 then raise exception 'canonical source replay doubled XP'; end if;
end$xp$;
\echo Academy certificate to canonical queue fixture passed

-- Verify projection parity after the actual certificate award and duplicate queue replay.
do $projection$begin
 if not exists(select 1 from public.profiles p join public.user_levels l on l.user_id=p.id
  where p.id='11111111-1111-4111-8111-111111111111' and p.rich_points=l.rich_points and p.rich_level=l.level and p.rank_title=l.rank_title
   and (p.metadata->>'xp_total')::int=l.xp_total and p.metadata->>'fixture_preserve'='profile') then raise exception 'profile canonical projection mismatch'; end if;
 if (select count(*) from public.meta_avatars a join public.user_levels l on l.user_id=a.user_id
  where a.user_id='11111111-1111-4111-8111-111111111111' and a.xp=l.xp_total and a.level=l.level and a.rank=l.rank_title and a.metadata->>'fixture_preserve'='avatar')<>2 then raise exception 'avatar canonical projection mismatch'; end if;
 if exists(select 1 from public.xp_event_queue where event_key='profile_updated') then raise exception 'XP projection recursively awarded Profile update'; end if;
 if exists(select 1 from public.user_levels where user_id<>'11111111-1111-4111-8111-111111111111') then raise exception 'cross-account progression mutation'; end if;
end$projection$;
-- A genuine user-facing edit must still award exactly once.
update public.profiles set display_name='Fixture learner' where id='11111111-1111-4111-8111-111111111111';
do $projection$begin
 if (select count(*) from public.xp_event_queue where event_key='profile_updated' and status='awarded')<>1 then raise exception 'genuine profile edit reward failed'; end if;
 if (select xp_total from public.user_levels where user_id='11111111-1111-4111-8111-111111111111')<>30 then raise exception 'profile edit reward duplicated'; end if;
 if exists(select 1 from public.meta_avatars a join public.user_levels l on l.user_id=a.user_id where a.xp<>l.xp_total or a.rank<>l.rank_title) then raise exception 'avatar projection drift after genuine edit'; end if;
 if (select count(*) from public.user_xp_ledger)<>2 then raise exception 'recursive or lost ledger reward'; end if;
end$projection$;
\echo Academy canonical Profile and Avatar projection fixture passed

-- Mentorship requires two independent consents on the current active assignment.
set role authenticated;
select set_config('request.jwt.claim.sub','22222222-2222-4222-8222-222222222222',false);
do $mentor$declare req uuid; result jsonb;begin
 select id into req from public.rb_learning_review_requests;
 result:=public.rb_learning_mentor_consent(req,true);
 if (result->>'instructor_accepted')::boolean or result->>'peer' is not null then raise exception 'instructor initiated unrequested mentorship'; end if;
end$mentor$;
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',false);
do $mentor$declare req uuid; result jsonb;begin
 select id into req from public.rb_learning_review_requests;
 result:=public.rb_learning_mentor_consent(req,true);
 if not (result->>'learner_accepted')::boolean or result->>'peer' is not null then raise exception 'unilateral learner request disclosed contact'; end if;
end$mentor$;
select set_config('request.jwt.claim.sub','22222222-2222-4222-8222-222222222222',false);
do $mentor$declare req uuid; result jsonb;begin
 select id into req from public.rb_learning_review_requests;
 result:=public.rb_learning_mentor_consent(req,true);
 if result->>'peer' is distinct from '11111111-1111-4111-8111-111111111111' then raise exception 'mutual consent not recognized'; end if;
end$mentor$;
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',false);
do $mentor$declare req uuid; result jsonb;begin
 select id into req from public.rb_learning_review_requests;
 result:=public.rb_learning_mentor_consent(req);
 if result->>'peer' is distinct from '22222222-2222-4222-8222-222222222222' then raise exception 'learner missing mutual contact'; end if;
 result:=public.rb_learning_mentor_consent(req,false);
 if result->>'peer' is not null or (result->>'instructor_accepted')::boolean then raise exception 'withdrawn consent retained'; end if;
 result:=public.rb_learning_mentor_consent(req,true);
 if result->>'peer' is not null then raise exception 'old acceptance reused after withdrawal'; end if;
end$mentor$;
reset role;
do $mentor$declare req uuid;begin
 select id into req from public.rb_learning_review_requests;
 perform set_config('request.jwt.claim.sub','33333333-3333-4333-8333-333333333333',false);
 if (public.rb_learning_mentor_consent(req,true)->>'available')::boolean then raise exception 'unrelated account admitted'; end if;
end$mentor$;
update public.rb_learning_review_assignments set active=false;
set role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',false);
do $mentor$declare req uuid;begin
 select id into req from public.rb_learning_review_requests;
 if (public.rb_learning_mentor_consent(req)->>'available')::boolean then raise exception 'revoked assignment retained mentorship access'; end if;
end$mentor$;
reset role;
set role anon;
do $mentor$begin
 if has_function_privilege(current_user,'public.rb_learning_mentor_consent(uuid,boolean)','execute') then raise exception 'anonymous mentorship RPC'; end if;
end$mentor$;
reset role;
\echo Academy mutual mentorship consent fixture passed

-- Re-enabling a previously revoked assignment must not restore old consent.
update public.rb_learning_review_assignments set active=true;
set role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',false);
do $mentor$declare req uuid; result jsonb;begin
 select request_id into req from public.rb_learning_certificates;
 result:=public.rb_learning_mentor_consent(req);
 if result->>'learner_accepted' is distinct from 'false' or result->>'instructor_accepted' is distinct from 'false' or result->>'peer' is not null then raise exception 'revoked consent resurrected after reactivation';end if;
end$mentor$;
reset role;
\echo Academy post-certificate consent reset fixture passed

-- Restore the synthetic reviewed DM fixture. No real rooms or tokens are minted.
create role service_role nologin;
\ir ../docs/development/academy-classroom-proposal.sql
insert into rb_dm_private.trusted_threads(thread_id) values('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
update public.dm_call_sessions set call_type='video',call_status='active',ended_at=null;
insert into rb_learning_internal.classroom_calls(call_id,request_id)
select 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',id from public.rb_learning_review_requests;
set role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',false);
do $classroom$declare req uuid;begin
 select request_id into req from public.rb_learning_certificates;
 if public.rb_learning_classroom_access(req) is not null or public.rb_dm_authorize_call_v2('dddddddd-dddd-4ddd-8ddd-dddddddddddd') is not null then raise exception 'classroom admitted without renewed consent';end if;
 perform public.rb_learning_mentor_consent(req,true);
 if public.rb_learning_classroom_access(req) is not null then raise exception 'unilateral classroom admission';end if;
end$classroom$;
select set_config('request.jwt.claim.sub','22222222-2222-4222-8222-222222222222',false);
do $classroom$declare req uuid;begin
 select id into req from public.rb_learning_review_requests;
 perform public.rb_learning_mentor_consent(req,true);
 if public.rb_learning_classroom_access(req)->>'call_id' is distinct from 'dddddddd-dddd-4ddd-8ddd-dddddddddddd' then raise exception 'verified instructor classroom denied';end if;
end$classroom$;
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',false);
do $classroom$declare req uuid;begin
 select request_id into req from public.rb_learning_certificates;
 if public.rb_learning_classroom_access(req)->>'call_id' is distinct from 'dddddddd-dddd-4ddd-8ddd-dddddddddddd' then raise exception 'verified learner classroom denied';end if;
end$classroom$;
reset role;
-- Extra active thread member must deny even the original pair.
insert into public.dm_thread_members values('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','33333333-3333-4333-8333-333333333333','active');
set role authenticated;
do $classroom$begin
 if public.rb_dm_authorize_call_v2('dddddddd-dddd-4ddd-8ddd-dddddddddddd') is not null then raise exception 'extra member permitted in paired classroom';end if;
end$classroom$;
reset role;
delete from public.dm_thread_members where user_id='33333333-3333-4333-8333-333333333333';
set role authenticated;
do $classroom$declare req uuid;begin
 select request_id into req from public.rb_learning_certificates;
 perform public.rb_learning_mentor_consent(req,false);
 if public.rb_learning_classroom_access(req) is not null or public.rb_dm_authorize_call_v2('dddddddd-dddd-4ddd-8ddd-dddddddddddd') is not null then raise exception 'withdrawn consent still authorizes token';end if;
end$classroom$;
reset role;
\echo Academy verified classroom authorization fixture passed

-- Revocation permanently retires the old call and records server cleanup work.
do $provision$declare req uuid;begin
 select id into req from public.rb_learning_review_requests;
 if not exists(select 1 from rb_learning_internal.classroom_revocations where call_id='dddddddd-dddd-4ddd-8ddd-dddddddddddd' and processed_at is null) then raise exception 'revocation work not persisted'; end if;
 if exists(select 1 from rb_learning_internal.classroom_calls where request_id=req and active) then raise exception 'old classroom still active';end if;
 begin perform rb_learning_internal.provision_classroom(req,'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');raise exception 'provisioned without consent';exception when insufficient_privilege then null;end;
end$provision$;
set role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',false);
do $provision$declare req uuid;begin
 select request_id into req from public.rb_learning_certificates;
 perform public.rb_learning_mentor_consent(req,true);
 if has_function_privilege(current_user,'rb_learning_internal.provision_classroom(uuid,uuid)','execute') then raise exception 'client can provision rooms'; end if;
end$provision$;
select set_config('request.jwt.claim.sub','22222222-2222-4222-8222-222222222222',false);
select public.rb_learning_mentor_consent(id,true) from public.rb_learning_review_requests;
reset role;
do $provision$declare req uuid; first_call uuid; second_call uuid;begin
 select id into req from public.rb_learning_review_requests;
 first_call:=rb_learning_internal.provision_classroom(req,'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
 second_call:=rb_learning_internal.provision_classroom(req,'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
 if first_call is null or first_call= 'dddddddd-dddd-4ddd-8ddd-dddddddddddd' or first_call is distinct from second_call then raise exception 'fresh provisioning or replay failed';end if;
 if (select count(*) from public.dm_call_participants where call_id=first_call)<>2 then raise exception 'wrong pair provisioned';end if;
end$provision$;
set role authenticated;
do $provision$declare req uuid;begin
 select id into req from public.rb_learning_review_requests;
 if public.rb_learning_classroom_access(req) is null then raise exception 'new provisioned classroom unavailable';end if;
 if public.rb_dm_authorize_call_v2('dddddddd-dddd-4ddd-8ddd-dddddddddddd') is not null then raise exception 'old room reauthorized';end if;
end$provision$;
reset role;
\echo Academy verified provisioning and durable revocation fixture passed

set role authenticated;
do $cleanup$begin
 if has_function_privilege(current_user,'public.rb_classroom_pending_revocations()','execute') or has_function_privilege(current_user,'public.rb_classroom_ack_revocation(uuid,text)','execute') then raise exception 'browser cleanup privilege'; end if;
end$cleanup$;
reset role;
-- The scoped service query uses the stored review and former call participants.
select set_config('fixture.review_request',(select id::text from public.rb_learning_review_requests limit 1),false);
set role authenticated;
do $delivery$begin
 if has_function_privilege(current_user,'public.rb_classroom_participant_revocations(uuid,uuid)','execute') then raise exception 'browser scoped cleanup privilege'; end if;
end$delivery$;
reset role;
set role service_role;
do $delivery$declare req uuid:=current_setting('fixture.review_request')::uuid;begin
 if (select count(*) from public.rb_classroom_participant_revocations(req,'11111111-1111-4111-8111-111111111111'))<>1 then raise exception 'former participant cleanup unavailable'; end if;
 if exists(select from public.rb_classroom_participant_revocations(req,'33333333-3333-4333-8333-333333333333')) then raise exception 'outsider cleanup scope'; end if;
 if exists(select from public.rb_classroom_participant_revocations(gen_random_uuid(),'11111111-1111-4111-8111-111111111111')) then raise exception 'wrong review cleanup scope'; end if;
end$delivery$;
do $cleanup$begin
 if (select count(*) from public.rb_classroom_pending_revocations())<>1 then raise exception 'pending retired room not returned';end if;
 if public.rb_classroom_ack_revocation('dddddddd-dddd-4ddd-8ddd-dddddddddddd','wrong-room') then raise exception 'wrong room acknowledged';end if;
 if not public.rb_classroom_ack_revocation('dddddddd-dddd-4ddd-8ddd-dddddddddddd','rich-call-fixture') then raise exception 'valid cleanup not acknowledged';end if;
 if exists(select from public.rb_classroom_pending_revocations()) then raise exception 'acknowledged room still pending';end if;
 if not public.rb_classroom_ack_revocation('dddddddd-dddd-4ddd-8ddd-dddddddddddd','rich-call-fixture') then raise exception 'ack replay failed';end if;
end$cleanup$;
reset role;
\echo Academy restricted cleanup queue fixture passed
