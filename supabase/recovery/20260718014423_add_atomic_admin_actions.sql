create or replace function public.rb_admin_action(p_action text,p_target_id uuid,p_value jsonb default '{}'::jsonb)
returns jsonb
language plpgsql
security definer
set search_path='public','pg_temp'
as $$
declare
  v_user uuid:=auth.uid();
  v_role public.admin_roles%rowtype;
  v_status text;
  v_enabled boolean;
  v_target_table text;
  v_severity text:='normal';
begin
  if v_user is null or not public.rb_is_admin(1) then raise exception 'Admin access required'; end if;
  select * into v_role from public.admin_roles where user_id=v_user and is_active=true;
  if not found then raise exception 'Active admin role required'; end if;

  if p_action='review_decision' then
    if not (coalesce(v_role.can_moderate,false) or coalesce(v_role.permission_level,0)>=3) then raise exception 'Moderation permission required'; end if;
    v_status:=lower(coalesce(p_value->>'status',''));
    if v_status not in ('approved','rejected','hidden','escalated') then raise exception 'Invalid review status'; end if;
    update public.content_review_queue
       set status=v_status,reviewed_by=v_user,reviewed_at=now(),admin_note=left(nullif(trim(p_value->>'note'),''),1000),updated_at=now()
     where id=p_target_id;
    if not found then raise exception 'Review not found'; end if;
    v_target_table:='content_review_queue';
    v_severity:=case when v_status in ('rejected','hidden','escalated') then 'high' else 'normal' end;
  elsif p_action='feature_flag' then
    if not (coalesce(v_role.can_manage_platform,false) or coalesce(v_role.permission_level,0)>=7) then raise exception 'Platform permission required'; end if;
    v_enabled:=coalesce((p_value->>'enabled')::boolean,false);
    update public.feature_flags
       set is_enabled=v_enabled,updated_at=now(),metadata=coalesce(metadata,'{}'::jsonb)||jsonb_build_object('last_changed_by',v_user,'last_changed_at',now())
     where id=p_target_id;
    if not found then raise exception 'Feature flag not found'; end if;
    v_target_table:='feature_flags';
    v_severity:='high';
  else
    raise exception 'Unsupported admin action';
  end if;

  insert into public.admin_audit_logs(admin_id,action,target_table,target_id,severity,metadata)
  values(v_user,p_action,v_target_table,p_target_id,v_severity,coalesce(p_value,'{}'::jsonb)||jsonb_build_object('role_key',v_role.role_key,'permission_level',v_role.permission_level));

  return jsonb_build_object('ok',true,'action',p_action,'target_id',p_target_id,'updated_at',now());
end;
$$;
grant execute on function public.rb_admin_action(text,uuid,jsonb) to authenticated;
create index if not exists content_review_queue_status_created_idx on public.content_review_queue(status,created_at desc);
create index if not exists moderation_reports_status_created_idx on public.moderation_reports(status,created_at desc);
create index if not exists admin_audit_logs_created_idx on public.admin_audit_logs(created_at desc);
create index if not exists api_jobs_status_created_idx on public.api_jobs(status,created_at desc);
create index if not exists api_webhook_events_status_created_idx on public.api_webhook_events(status,created_at desc);