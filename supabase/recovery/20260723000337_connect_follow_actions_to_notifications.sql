create or replace function public.rb_profile_toggle_follow(p_profile_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_user uuid := auth.uid();
  v_following boolean;
  v_count bigint;
  v_actor public.profiles%rowtype;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  if p_profile_id is null or p_profile_id = v_user then raise exception 'Invalid profile'; end if;
  if not exists(select 1 from public.profiles where id = p_profile_id and coalesce(account_status,'active')='active') then raise exception 'Profile not found'; end if;

  select * into v_actor from public.profiles where id=v_user;
  select exists(select 1 from public.followers where follower_id=v_user and following_id=p_profile_id) into v_following;

  if v_following then
    delete from public.followers where follower_id=v_user and following_id=p_profile_id;
    delete from public.rich_notifications
    where user_id=p_profile_id and actor_id=v_user and type='follow' and target_id=p_profile_id and is_read=false;
    v_following := false;
  else
    insert into public.followers(follower_id,following_id)
    values(v_user,p_profile_id)
    on conflict do nothing;

    insert into public.rich_notifications(
      user_id,actor_id,type,title,body,target_table,target_type,target_id,target_url,emoji,alert_style,priority,action_label,action_url,metadata
    ) values (
      p_profile_id,v_user,'follow','NEW FOLLOWER',
      coalesce(v_actor.display_name,v_actor.username,'A Rich Bizness member') || ' followed you.',
      'profiles','profile',p_profile_id,'/profile.html?id='||v_user::text,'✦','smoke-cloud','normal','VIEW PROFILE','/profile.html?id='||v_user::text,
      jsonb_build_object('source','rb_profile_toggle_follow')
    );
    v_following := true;
  end if;

  select count(*) into v_count from public.followers where following_id=p_profile_id;
  return jsonb_build_object('following',v_following,'followers',v_count);
end;
$function$;

revoke all on function public.rb_profile_toggle_follow(uuid) from public, anon;
grant execute on function public.rb_profile_toggle_follow(uuid) to authenticated;