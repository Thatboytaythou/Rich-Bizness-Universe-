create or replace function public.rb_claim_upload_jobs(p_worker text, p_limit integer default 5)
returns setof public.upload_processing_queue
language plpgsql
security definer
set search_path='public'
as $$
begin
  if coalesce(trim(p_worker),'')='' then raise exception 'Worker required'; end if;
  return query
  with picked as (
    select q.id
    from public.upload_processing_queue q
    where q.status in ('queued','retry')
      and coalesce(q.next_attempt_at,now())<=now()
      and coalesce(q.attempts,0)<coalesce(q.max_attempts,4)
    order by q.created_at
    for update skip locked
    limit greatest(1,least(coalesce(p_limit,5),25))
  )
  update public.upload_processing_queue q
  set status='processing',
      attempts=coalesce(q.attempts,0)+1,
      locked_at=now(),
      locked_by=p_worker,
      started_at=coalesce(q.started_at,now()),
      error_message=null,
      updated_at=now()
  from picked
  where q.id=picked.id
  returning q.*;
end;
$$;

create or replace function public.rb_finish_upload_job(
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
  if v_job.id is null then raise exception 'Job not found'; end if;
  if v_job.status<>'processing' or v_job.locked_by is distinct from p_worker then raise exception 'Job lock mismatch'; end if;

  if p_success then
    update public.upload_processing_queue
    set status='completed',result=coalesce(p_result,'{}'::jsonb),error_message=null,
        completed_at=now(),failed_at=null,locked_at=null,locked_by=null,updated_at=now()
    where id=p_job_id returning * into v_job;
    update public.uploads
    set processing_status='completed',processing_progress=100,error_message=null,
        metadata=coalesce(metadata,'{}'::jsonb)||jsonb_build_object('processing_result',coalesce(p_result,'{}'::jsonb)),updated_at=now()
    where id=v_job.upload_id;
  else
    v_retry:=coalesce(v_job.attempts,0)<coalesce(v_job.max_attempts,4);
    update public.upload_processing_queue
    set status=case when v_retry then 'retry' else 'failed' end,
        error_message=left(coalesce(p_error,'Processing failed'),2000),
        failed_at=case when v_retry then null else now() end,
        next_attempt_at=case when v_retry then now()+make_interval(secs=>least(3600,30*power(2,greatest(coalesce(v_job.attempts,1)-1,0))::int)) else next_attempt_at end,
        locked_at=null,locked_by=null,updated_at=now()
    where id=p_job_id returning * into v_job;
    update public.uploads
    set processing_status=case when v_retry then 'queued' else 'failed' end,
        processing_progress=case when v_retry then greatest(coalesce(processing_progress,0),5) else coalesce(processing_progress,0) end,
        error_message=left(coalesce(p_error,'Processing failed'),2000),updated_at=now()
    where id=v_job.upload_id;
  end if;
  return v_job;
end;
$$;

create or replace function public.rb_recover_stale_upload_jobs(p_stale_after interval default interval '15 minutes')
returns integer
language plpgsql
security definer
set search_path='public'
as $$
declare v_count integer;
begin
  with recovered as (
    update public.upload_processing_queue
    set status=case when coalesce(attempts,0)<coalesce(max_attempts,4) then 'retry' else 'failed' end,
        error_message='Worker lease expired',
        failed_at=case when coalesce(attempts,0)>=coalesce(max_attempts,4) then now() else null end,
        next_attempt_at=now(),locked_at=null,locked_by=null,updated_at=now()
    where status='processing' and locked_at<now()-p_stale_after
    returning upload_id,status
  )
  select count(*) into v_count from recovered;
  update public.uploads u
  set processing_status=case when q.status='failed' then 'failed' else 'queued' end,
      error_message='Worker lease expired',updated_at=now()
  from public.upload_processing_queue q
  where q.upload_id=u.id and q.error_message='Worker lease expired' and q.updated_at>now()-interval '1 minute';
  return v_count;
end;
$$;

revoke all on function public.rb_claim_upload_jobs(text,integer) from public,anon,authenticated;
revoke all on function public.rb_finish_upload_job(uuid,text,boolean,jsonb,text) from public,anon,authenticated;
revoke all on function public.rb_recover_stale_upload_jobs(interval) from public,anon,authenticated;
grant execute on function public.rb_claim_upload_jobs(text,integer) to service_role;
grant execute on function public.rb_finish_upload_job(uuid,text,boolean,jsonb,text) to service_role;
grant execute on function public.rb_recover_stale_upload_jobs(interval) to service_role;