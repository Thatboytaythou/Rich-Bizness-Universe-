alter table public.upload_processing_queue
  add column if not exists locked_at timestamptz,
  add column if not exists locked_by text,
  add column if not exists started_at timestamptz,
  add column if not exists completed_at timestamptz,
  add column if not exists failed_at timestamptz,
  add column if not exists next_attempt_at timestamptz default now(),
  add column if not exists max_attempts integer not null default 4;

update public.upload_processing_queue
set next_attempt_at=coalesce(next_attempt_at,created_at,now()),
    max_attempts=greatest(coalesce(max_attempts,4),1),
    attempts=greatest(coalesce(attempts,0),0),
    status=coalesce(status,'queued');

create unique index if not exists upload_processing_queue_upload_uidx
  on public.upload_processing_queue(upload_id)
  where upload_id is not null;

create index if not exists upload_processing_queue_claim_idx
  on public.upload_processing_queue(status,next_attempt_at,created_at)
  where status in ('queued','retry');

create or replace function public.rb_upload_processing_claim(
  p_worker text,
  p_limit integer default 5
) returns setof public.upload_processing_queue
language plpgsql
security definer
set search_path='public'
as $$
begin
  if coalesce(trim(p_worker),'')='' then raise exception 'Worker identity required'; end if;
  return query
  with candidates as (
    select q.id
    from public.upload_processing_queue q
    where q.status in ('queued','retry')
      and coalesce(q.next_attempt_at,q.created_at,now())<=now()
      and coalesce(q.attempts,0)<greatest(coalesce(q.max_attempts,4),1)
    order by coalesce(q.next_attempt_at,q.created_at),q.created_at
    for update skip locked
    limit greatest(1,least(coalesce(p_limit,5),25))
  )
  update public.upload_processing_queue q
  set status='processing',
      attempts=coalesce(q.attempts,0)+1,
      locked_at=now(),
      locked_by=trim(p_worker),
      started_at=coalesce(q.started_at,now()),
      error_message=null,
      updated_at=now()
  from candidates c
  where q.id=c.id
  returning q.*;
end;
$$;

create or replace function public.rb_upload_processing_finish(
  p_job_id uuid,
  p_worker text,
  p_success boolean,
  p_result jsonb default '{}'::jsonb,
  p_error text default null
) returns public.upload_processing_queue
language plpgsql
security definer
set search_path='public'
as $$
declare
  v_job public.upload_processing_queue%rowtype;
  v_retry boolean;
begin
  select * into v_job
  from public.upload_processing_queue
  where id=p_job_id
  for update;
  if v_job.id is null then raise exception 'Processing job not found'; end if;
  if v_job.status<>'processing' then raise exception 'Processing job is not active'; end if;
  if coalesce(v_job.locked_by,'')<>coalesce(trim(p_worker),'') then raise exception 'Processing job belongs to another worker'; end if;

  if p_success then
    update public.upload_processing_queue
    set status='completed',result=coalesce(p_result,'{}'::jsonb),error_message=null,
        completed_at=now(),failed_at=null,locked_at=null,locked_by=null,updated_at=now()
    where id=p_job_id returning * into v_job;
    update public.uploads
    set processing_status='completed',processing_progress=100,failure_reason=null,
        metadata=coalesce(metadata,'{}'::jsonb)||jsonb_build_object('processing_result',coalesce(p_result,'{}'::jsonb),'processed_at',now()),updated_at=now()
    where id=v_job.upload_id;
  else
    v_retry:=coalesce(v_job.attempts,0)<greatest(coalesce(v_job.max_attempts,4),1);
    update public.upload_processing_queue
    set status=case when v_retry then 'retry' else 'failed' end,
        error_message=left(coalesce(nullif(trim(p_error),''),'Processing failed'),1000),
        result=coalesce(p_result,'{}'::jsonb),
        next_attempt_at=case when v_retry then now()+(interval '1 minute'*power(2,greatest(coalesce(v_job.attempts,1)-1,0))) else next_attempt_at end,
        failed_at=case when v_retry then null else now() end,
        locked_at=null,locked_by=null,updated_at=now()
    where id=p_job_id returning * into v_job;
    update public.uploads
    set processing_status=case when v_retry then 'queued' else 'failed' end,
        processing_progress=case when v_retry then least(90,greatest(5,coalesce(processing_progress,0))) else 0 end,
        failure_reason=left(coalesce(nullif(trim(p_error),''),'Processing failed'),1000),updated_at=now()
    where id=v_job.upload_id;
  end if;
  return v_job;
end;
$$;

create or replace function public.rb_upload_processing_recover_stale(
  p_timeout_minutes integer default 15
) returns integer
language plpgsql
security definer
set search_path='public'
as $$
declare v_count integer;
begin
  with recovered as (
    update public.upload_processing_queue
    set status=case when coalesce(attempts,0)<greatest(coalesce(max_attempts,4),1) then 'retry' else 'failed' end,
        error_message='Worker lease expired',
        next_attempt_at=now(),
        failed_at=case when coalesce(attempts,0)>=greatest(coalesce(max_attempts,4),1) then now() else null end,
        locked_at=null,locked_by=null,updated_at=now()
    where status='processing'
      and locked_at<now()-(greatest(1,least(coalesce(p_timeout_minutes,15),1440))*interval '1 minute')
    returning upload_id,status
  )
  select count(*) into v_count from recovered;

  update public.uploads u
  set processing_status=case when q.status='failed' then 'failed' else 'queued' end,
      processing_progress=case when q.status='failed' then 0 else least(90,greatest(5,coalesce(u.processing_progress,0))) end,
      failure_reason='Worker lease expired',updated_at=now()
  from public.upload_processing_queue q
  where q.upload_id=u.id and q.updated_at>=now()-interval '5 seconds' and q.error_message='Worker lease expired';
  return v_count;
end;
$$;

revoke all on function public.rb_upload_processing_claim(text,integer) from public,anon,authenticated;
revoke all on function public.rb_upload_processing_finish(uuid,text,boolean,jsonb,text) from public,anon,authenticated;
revoke all on function public.rb_upload_processing_recover_stale(integer) from public,anon,authenticated;
grant execute on function public.rb_upload_processing_claim(text,integer) to service_role;
grant execute on function public.rb_upload_processing_finish(uuid,text,boolean,jsonb,text) to service_role;
grant execute on function public.rb_upload_processing_recover_stale(integer) to service_role;