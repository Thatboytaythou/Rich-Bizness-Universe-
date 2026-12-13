create index if not exists admin_roles_active_user_idx on public.admin_roles(user_id) where is_active = true;
create index if not exists admin_audit_logs_admin_created_idx on public.admin_audit_logs(admin_id, created_at desc);
create index if not exists platform_announcements_active_window_idx on public.platform_announcements(is_active, starts_at desc, ends_at);
create index if not exists feature_flags_section_enabled_idx on public.feature_flags(section, is_enabled);
create index if not exists moderation_reports_status_priority_created_idx on public.moderation_reports(status, priority, created_at desc);
create index if not exists content_review_queue_status_created_idx on public.content_review_queue(status, created_at desc);
create index if not exists system_health_checks_service_checked_idx on public.system_health_checks(service, checked_at desc);

alter table public.admin_audit_logs enable row level security;
alter table public.platform_announcements enable row level security;
alter table public.feature_flags enable row level security;

create policy admin_audit_logs_admin_insert on public.admin_audit_logs for insert to authenticated with check (
  admin_id = auth.uid() and exists (
    select 1 from public.admin_roles ar where ar.user_id = auth.uid() and ar.is_active = true and ar.permission_level >= 3
  )
);

create policy platform_announcements_admin_insert on public.platform_announcements for insert to authenticated with check (
  created_by = auth.uid() and exists (
    select 1 from public.admin_roles ar where ar.user_id = auth.uid() and ar.is_active = true and ar.can_manage_platform = true
  )
);
create policy platform_announcements_admin_update on public.platform_announcements for update to authenticated using (
  exists (select 1 from public.admin_roles ar where ar.user_id = auth.uid() and ar.is_active = true and ar.can_manage_platform = true)
) with check (
  exists (select 1 from public.admin_roles ar where ar.user_id = auth.uid() and ar.is_active = true and ar.can_manage_platform = true)
);

create policy feature_flags_admin_update on public.feature_flags for update to authenticated using (
  exists (select 1 from public.admin_roles ar where ar.user_id = auth.uid() and ar.is_active = true and ar.can_manage_platform = true)
) with check (
  exists (select 1 from public.admin_roles ar where ar.user_id = auth.uid() and ar.is_active = true and ar.can_manage_platform = true)
);
