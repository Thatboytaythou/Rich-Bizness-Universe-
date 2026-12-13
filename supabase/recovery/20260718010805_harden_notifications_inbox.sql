create index if not exists rich_notifications_user_created_idx on public.rich_notifications(user_id, created_at desc);
create index if not exists rich_notifications_user_unread_idx on public.rich_notifications(user_id, is_read, created_at desc);
create index if not exists rich_notifications_user_unseen_idx on public.rich_notifications(user_id, is_seen, created_at desc);

create or replace function public.rb_notifications_snapshot(p_limit integer default 150)
returns jsonb
language plpgsql
security definer
set search_path='public'
as $$
declare
  v_user uuid := auth.uid();
  v_limit integer := greatest(1, least(coalesce(p_limit,150),250));
begin
  if v_user is null then raise exception 'Authentication required'; end if;

  return jsonb_build_object(
    'counts', jsonb_build_object(
      'all', (select count(*) from public.rich_notifications where user_id=v_user),
      'unread', (select count(*) from public.rich_notifications where user_id=v_user and coalesce(is_read,false)=false),
      'unseen', (select count(*) from public.rich_notifications where user_id=v_user and coalesce(is_seen,false)=false)
    ),
    'notifications', coalesce((
      select jsonb_agg(to_jsonb(n) order by n.created_at desc)
      from (
        select id,type,title,body,emoji,target_table,target_type,target_url,action_label,action_url,
               alert_style,priority,is_read,is_seen,is_silent,created_at
        from public.rich_notifications
        where user_id=v_user
        order by created_at desc
        limit v_limit
      ) n
    ),'[]'::jsonb)
  );
end;
$$;

create or replace function public.rb_notifications_mark_seen(p_ids uuid[] default null)
returns jsonb
language plpgsql
security definer
set search_path='public'
as $$
declare
  v_user uuid := auth.uid();
  v_count integer := 0;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  update public.rich_notifications
     set is_seen=true,
         seen_at=coalesce(seen_at,now()),
         updated_at=now()
   where user_id=v_user
     and coalesce(is_seen,false)=false
     and (p_ids is null or id=any(p_ids));
  get diagnostics v_count = row_count;
  return jsonb_build_object('updated',v_count,'seen',true);
end;
$$;

create or replace function public.rb_notifications_mark_read(p_notification_id uuid default null, p_all boolean default false)
returns jsonb
language plpgsql
security definer
set search_path='public'
as $$
declare
  v_user uuid := auth.uid();
  v_count integer := 0;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  if not coalesce(p_all,false) and p_notification_id is null then raise exception 'Notification required'; end if;

  update public.rich_notifications
     set is_read=true,
         is_seen=true,
         read_at=coalesce(read_at,now()),
         seen_at=coalesce(seen_at,now()),
         updated_at=now()
   where user_id=v_user
     and coalesce(is_read,false)=false
     and (coalesce(p_all,false) or id=p_notification_id);
  get diagnostics v_count = row_count;

  return jsonb_build_object(
    'updated',v_count,
    'unread',(select count(*) from public.rich_notifications where user_id=v_user and coalesce(is_read,false)=false)
  );
end;
$$;

grant execute on function public.rb_notifications_snapshot(integer) to authenticated;
grant execute on function public.rb_notifications_mark_seen(uuid[]) to authenticated;
grant execute on function public.rb_notifications_mark_read(uuid,boolean) to authenticated;