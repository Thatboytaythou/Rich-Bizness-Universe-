-- Development proposal only. Apply after womens-academy.sql in a disposable database.
-- Review submission is explicit consent to share this particular workbook snapshot
-- with an assigned instructor. No public directory or automatic disclosure.
begin;
create table public.rb_learning_review_requests (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id),
 class_id text not null references public.rb_learning_classes(id),
 revision uuid not null,
 goal text not null check(length(goal) between 1 and 2000),
 work text not null check(length(work) between 1 and 2000),
 next_step text not null check(length(next_step) between 1 and 2000),
 created_at timestamptz not null default now(),
 unique(user_id,class_id,revision)
);
create table public.rb_learning_review_assignments (
 request_id uuid primary key references public.rb_learning_review_requests(id),
 instructor_id uuid not null references auth.users(id),
 active boolean not null default true
);
create table public.rb_learning_certificates (
 id uuid primary key default gen_random_uuid(),
 request_id uuid not null unique references public.rb_learning_review_requests(id),
 user_id uuid not null references auth.users(id),
 class_id text not null references public.rb_learning_classes(id),
 instructor_id uuid not null references auth.users(id),
 issued_at timestamptz not null default now(),
 unique(user_id,class_id),
 check(user_id<>instructor_id)
);
alter table public.rb_learning_review_requests enable row level security;
alter table public.rb_learning_review_assignments enable row level security;
alter table public.rb_learning_certificates enable row level security;
revoke all on public.rb_learning_review_requests,public.rb_learning_review_assignments,public.rb_learning_certificates from public,anon,authenticated;
grant select,insert(user_id,class_id,revision,goal,work,next_step) on public.rb_learning_review_requests to authenticated;
grant select on public.rb_learning_review_assignments,public.rb_learning_certificates to authenticated;
create policy learning_assignment_instructor on public.rb_learning_review_assignments for select to authenticated
 using(active and instructor_id=(select auth.uid()));
create policy learning_review_read on public.rb_learning_review_requests for select to authenticated
 using(user_id=(select auth.uid()) or exists(select 1 from public.rb_learning_review_assignments a where a.request_id=id and a.active and a.instructor_id=(select auth.uid())));
create policy learning_review_submit on public.rb_learning_review_requests for insert to authenticated
 with check(user_id=(select auth.uid()) and exists(
  select 1 from public.rb_learning_projects p where p.user_id=rb_learning_review_requests.user_id
   and p.class_id=rb_learning_review_requests.class_id and p.revision=rb_learning_review_requests.revision
   and p.finished and p.goal=rb_learning_review_requests.goal and p.work=rb_learning_review_requests.work and p.next_step=rb_learning_review_requests.next_step));
create policy learning_certificate_owner on public.rb_learning_certificates for select to authenticated
 using(user_id=(select auth.uid()));
-- An assigned instructor can approve only the submitted snapshot, never their own.
-- The internal function has an explicit identity check and is not exposed as a public API.
create schema rb_learning_internal;
revoke all on schema rb_learning_internal from public,anon;
grant usage on schema rb_learning_internal to authenticated;
-- Existing canonical processor owns all progression writes. The helper is internal
-- and cannot be called by browser roles. Absence of an approved event is not a reward.
create function rb_learning_internal.enqueue_certificate(p_certificate uuid) returns void
language sql security invoker set search_path='' as $queue$
 insert into public.xp_event_queue(user_id,event_key,section,source_table,source_id,status,idempotency_key,payload)
 select c.user_id,e.event_key,e.section,'rb_learning_certificates',c.id,'queued',
        'rb_learning_certificates:'||c.id::text||':academy_certificate_verified','{}'::jsonb
 from public.rb_learning_certificates c
 join public.xp_events e on e.event_key='academy_certificate_verified'
 where c.id=p_certificate and e.is_active=true and e.section='academy'
   and e.xp_amount>0 and e.coins_amount=0 and e.rich_points_amount=0
 on conflict(idempotency_key) do nothing
$queue$;
revoke all on function rb_learning_internal.enqueue_certificate(uuid) from public,anon,authenticated;
create function rb_learning_internal.approve_review(p_request uuid) returns uuid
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
 end if;
 perform rb_learning_internal.enqueue_certificate(v_cert);
 return v_cert;
end
$review$;
revoke all on function rb_learning_internal.approve_review(uuid) from public,anon,authenticated;
grant execute on function rb_learning_internal.approve_review(uuid) to authenticated;
create function public.rb_learning_approve_review(p_request uuid) returns uuid
language sql security invoker set search_path='' as $review$
 select rb_learning_internal.approve_review(p_request)
$review$;
revoke all on function public.rb_learning_approve_review(uuid) from public,anon,authenticated;
grant execute on function public.rb_learning_approve_review(uuid) to authenticated;
-- No production XP event registration or direct ledger writes. The trusted event
-- catalog must be configured and active before this contract can enqueue rewards.
-- Mutual mentorship consent is independent of certificate approval. Neither
-- consenting nor reading status creates a DM, grants a call, or sends coursework.
create table rb_learning_internal.mentor_consents (
 request_id uuid primary key references public.rb_learning_review_requests(id),
 instructor_id uuid not null references auth.users(id),
 learner_accepted boolean not null default false,
 instructor_accepted boolean not null default false
);
revoke all on rb_learning_internal.mentor_consents from public,anon,authenticated;
-- A revoked or reassigned review cannot inherit an earlier consent.
create function rb_learning_internal.reset_mentor_consent() returns trigger
language plpgsql security invoker set search_path='' as $reset$
begin
 if old.instructor_id is distinct from new.instructor_id or old.active is distinct from new.active then
  update rb_learning_internal.mentor_consents set learner_accepted=false,instructor_accepted=false where request_id=old.request_id;
 end if;
 return new;
end
$reset$;
revoke all on function rb_learning_internal.reset_mentor_consent() from public,anon,authenticated;
create trigger rb_learning_reset_mentor_consent after update of instructor_id,active on public.rb_learning_review_assignments for each row execute function rb_learning_internal.reset_mentor_consent();
create function rb_learning_internal.mentor_consent(p_request uuid,p_accept boolean default null) returns jsonb
language plpgsql security definer set search_path='' as $mentor$
declare v_user uuid:=auth.uid(); v_learner uuid; v_instructor uuid; v_consent rb_learning_internal.mentor_consents%rowtype; v_is_learner boolean;
begin
 if v_user is null or coalesce(auth.jwt()->>'is_anonymous','false')<>'false' then
  raise exception 'mentorship_not_authorized' using errcode='42501';
 end if;
 select r.user_id,a.instructor_id into v_learner,v_instructor
 from public.rb_learning_review_requests r join public.rb_learning_review_assignments a on a.request_id=r.id
 where r.id=p_request and a.active and r.user_id<>a.instructor_id and v_user in (r.user_id,a.instructor_id)
 for update of r,a;
 if not found then return jsonb_build_object('available',false); end if;
 v_is_learner:=v_user=v_learner;
 select * into v_consent from rb_learning_internal.mentor_consents where request_id=p_request and instructor_id=v_instructor;
 if p_accept is not null then
  if v_is_learner then
   insert into rb_learning_internal.mentor_consents(request_id,instructor_id,learner_accepted,instructor_accepted)
   values(p_request,v_instructor,p_accept,false)
   on conflict(request_id) do update set instructor_id=excluded.instructor_id,learner_accepted=excluded.learner_accepted,
    instructor_accepted=case when mentor_consents.instructor_id=excluded.instructor_id and excluded.learner_accepted then mentor_consents.instructor_accepted else false end;
  else
   update rb_learning_internal.mentor_consents set instructor_accepted=p_accept
   where request_id=p_request and instructor_id=v_instructor and learner_accepted;
  end if;
  select * into v_consent from rb_learning_internal.mentor_consents where request_id=p_request and instructor_id=v_instructor;
 end if;
 return jsonb_build_object('available',true,'learner_accepted',coalesce(v_consent.learner_accepted,false),
   'instructor_accepted',coalesce(v_consent.instructor_accepted,false),
   'peer',case when v_consent.learner_accepted and v_consent.instructor_accepted then case when v_is_learner then v_instructor else v_learner end else null end);
end
$mentor$;
revoke all on function rb_learning_internal.mentor_consent(uuid,boolean) from public,anon,authenticated;
grant execute on function rb_learning_internal.mentor_consent(uuid,boolean) to authenticated;
create function public.rb_learning_mentor_consent(p_request uuid,p_accept boolean default null) returns jsonb
language sql security invoker set search_path='' as $mentor$
 select rb_learning_internal.mentor_consent(p_request,p_accept)
$mentor$;
revoke all on function public.rb_learning_mentor_consent(uuid,boolean) from public,anon,authenticated;
grant execute on function public.rb_learning_mentor_consent(uuid,boolean) to authenticated;
commit;
