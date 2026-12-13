create or replace function public.rb_admin_snapshot(p_limit integer default 100)
returns jsonb
language plpgsql
security definer
set search_path='public','pg_temp'
as $$
declare
  v_user uuid := auth.uid();
  v_limit integer := greatest(10,least(coalesce(p_limit,100),200));
  v_role public.admin_roles%rowtype;
begin
  if v_user is null or not public.rb_is_admin(1) then raise exception 'Admin access required'; end if;
  select * into v_role from public.admin_roles where user_id=v_user and is_active=true;
  if not found then raise exception 'Active admin role required'; end if;
  return jsonb_build_object(
    'role',to_jsonb(v_role)-'metadata',
    'permissions',jsonb_build_object('moderate',coalesce(v_role.can_moderate,false) or coalesce(v_role.permission_level,0)>=3,'users',coalesce(v_role.can_manage_users,false) or coalesce(v_role.permission_level,0)>=6,'platform',coalesce(v_role.can_manage_platform,false) or coalesce(v_role.permission_level,0)>=7,'money',coalesce(v_role.can_manage_money,false) or coalesce(v_role.permission_level,0)>=8),
    'reviews',coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at desc) from (select * from public.content_review_queue order by created_at desc limit v_limit)x),'[]'::jsonb),
    'reports',coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at desc) from (select * from public.moderation_reports order by created_at desc limit v_limit)x),'[]'::jsonb),
    'health',coalesce((select jsonb_agg(to_jsonb(x) order by x.checked_at desc) from (select * from public.system_health_checks order by checked_at desc limit v_limit)x),'[]'::jsonb),
    'jobs',coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at desc) from (select * from public.api_jobs order by created_at desc limit v_limit)x),'[]'::jsonb),
    'requests',coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at desc) from (select * from public.api_request_logs order by created_at desc limit v_limit)x),'[]'::jsonb),
    'webhooks',coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at desc) from (select * from public.api_webhook_events order by created_at desc limit v_limit)x),'[]'::jsonb),
    'flags',coalesce((select jsonb_agg(to_jsonb(x) order by x.section,x.flag_key) from public.feature_flags x),'[]'::jsonb),
    'announcements',coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at desc) from (select * from public.platform_announcements order by created_at desc limit v_limit)x),'[]'::jsonb),
    'audits',coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at desc) from (select * from public.admin_audit_logs order by created_at desc limit v_limit)x),'[]'::jsonb),
    'trust',coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at desc) from (select * from public.trust_events order by created_at desc limit v_limit)x),'[]'::jsonb),
    'analytics',coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at desc) from (select * from public.platform_analytics_events order by created_at desc limit v_limit)x),'[]'::jsonb),
    'roles',case when coalesce(v_role.can_manage_users,false) or coalesce(v_role.permission_level,0)>=7 then coalesce((select jsonb_agg(to_jsonb(x)-'metadata' order by x.permission_level desc,x.created_at) from public.admin_roles x),'[]'::jsonb) else jsonb_build_array(to_jsonb(v_role)-'metadata') end,
    'counts',jsonb_build_object('pending_reviews',(select count(*) from public.content_review_queue where status='pending'),'open_reports',(select count(*) from public.moderation_reports where status not in ('resolved','dismissed')),'failed_jobs',(select count(*) from public.api_jobs where status='failed'),'failed_webhooks',(select count(*) from public.api_webhook_events where status='failed'),'failed_requests',(select count(*) from public.api_request_logs where status_code>=400),'tracked_value_cents',case when coalesce(v_role.can_manage_money,false) or coalesce(v_role.permission_level,0)>=8 then (select coalesce(sum(value_cents),0) from public.platform_analytics_events) else null end),
    'generated_at',now()
  );
end;
$$;
grant execute on function public.rb_admin_snapshot(integer) to authenticated;