create unique index if not exists user_xp_ledger_source_event_unique
on public.user_xp_ledger(user_id,event_key,source_table,source_id)
where source_id is not null;

create index if not exists xp_event_queue_status_created_idx
on public.xp_event_queue(status,created_at);

create or replace function public.rb_apply_xp_queue_row(p_queue_id uuid)
returns jsonb
language plpgsql
security definer
set search_path=public,auth
as $$
declare
  q public.xp_event_queue%rowtype;
  e public.xp_events%rowtype;
  vx integer:=0; vc integer:=0; vp integer:=0;
  vt integer:=0; vl integer:=1; vcur integer:=0; vnext integer:=1000;
  vr text:='Rookie Builder';
begin
  select * into q from public.xp_event_queue where id=p_queue_id for update;
  if not found then return jsonb_build_object('ok',false,'reason','queue_not_found'); end if;
  if q.status='processed' then return jsonb_build_object('ok',true,'reason','already_processed'); end if;

  select * into e from public.xp_events
  where event_key=q.event_key and coalesce(is_active,true)=true limit 1;
  if not found then
    update public.xp_event_queue set status='failed',error_message='unknown_event',processed_at=now() where id=q.id;
    return jsonb_build_object('ok',false,'reason','unknown_event');
  end if;

  vx:=greatest(coalesce(e.xp_amount,0),0);
  vc:=greatest(coalesce(e.coins_amount,0),0);
  vp:=greatest(coalesce(e.rich_points_amount,vx,0),0);

  insert into public.user_xp_ledger(user_id,event_key,section,xp_amount,coins_amount,rich_points_amount,source_table,source_id,metadata)
  values(q.user_id,q.event_key,q.section,vx,vc,vp,q.source_table,q.source_id,jsonb_build_object('queue_id',q.id,'idempotency_key',q.idempotency_key))
  on conflict do nothing;

  if not found then
    update public.xp_event_queue set status='processed',error_message=null,processed_at=now() where id=q.id;
    return jsonb_build_object('ok',true,'reason','duplicate_ignored');
  end if;

  insert into public.user_levels(user_id,level,xp_total,xp_current,xp_next,rank_title,rich_points,coins,trust_score,metadata)
  values(q.user_id,1,0,0,1000,'Rookie Builder',0,0,0,'{}'::jsonb)
  on conflict(user_id) do nothing;

  update public.user_levels
  set xp_total=coalesce(xp_total,0)+vx,rich_points=coalesce(rich_points,0)+vp,coins=coalesce(coins,0)+vc,updated_at=now()
  where user_id=q.user_id returning xp_total into vt;

  vl:=greatest(1,floor(vt/1000.0)::integer+1);
  vcur:=mod(vt,1000);
  vnext:=vl*1000;
  vr:=public.rb_rank_for_level(vl);

  update public.user_levels set level=vl,xp_current=vcur,xp_next=vnext,rank_title=vr,updated_at=now() where user_id=q.user_id;

  insert into public.xp_section_progress(user_id,section,xp_total,level,current_streak,longest_streak,achievements,counters,last_event_at,updated_at)
  values(q.user_id,q.section,vx,greatest(1,floor(vx/1000.0)::integer+1),0,0,'[]'::jsonb,'{}'::jsonb,now(),now())
  on conflict(user_id,section) do update
  set xp_total=public.xp_section_progress.xp_total+excluded.xp_total,
      level=greatest(1,floor((public.xp_section_progress.xp_total+excluded.xp_total)/1000.0)::integer+1),
      last_event_at=now(),updated_at=now();

  update public.profiles set rich_points=coalesce(rich_points,0)+vp,rich_level=vl,rank_title=vr,updated_at=now() where id=q.user_id;
  update public.meta_avatars set xp=coalesce(xp,0)+vx,level=vl,rank=vr,updated_at=now() where user_id=q.user_id;
  update public.xp_event_queue set status='processed',error_message=null,processed_at=now() where id=q.id;

  return jsonb_build_object('ok',true,'xp',vx,'coins',vc,'points',vp,'level',vl,'rank',vr);
exception when others then
  update public.xp_event_queue set status='failed',error_message=left(sqlerrm,500),processed_at=now() where id=p_queue_id;
  return jsonb_build_object('ok',false,'reason','processor_error');
end;
$$;

create or replace function public.rb_process_xp_queue_trigger()
returns trigger
language plpgsql
security definer
set search_path=public,auth
as $$
begin
  perform public.rb_apply_xp_queue_row(new.id);
  return new;
end;
$$;

drop trigger if exists trg_process_xp_event_queue on public.xp_event_queue;
create trigger trg_process_xp_event_queue after insert on public.xp_event_queue
for each row execute function public.rb_process_xp_queue_trigger();

revoke all on function public.rb_apply_xp_queue_row(uuid) from public,anon,authenticated;
grant execute on function public.rb_apply_xp_queue_row(uuid) to service_role;
revoke all on function public.rb_process_xp_queue_trigger() from public,anon,authenticated;
revoke all on function public.rb_award_xp(text,text,text,uuid,integer) from public,anon,authenticated;
grant execute on function public.rb_award_xp(text,text,text,uuid,integer) to service_role;
revoke all on function public.rb_queue_bound_xp_event() from public,anon,authenticated;