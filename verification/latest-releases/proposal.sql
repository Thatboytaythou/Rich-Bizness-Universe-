-- Read-only public Profile releases. Keep the existing Profile and Featured RPCs intact.
create function rb_shared_profile_private.release_shelf(p_profile_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  pinned jsonb;
  recent jsonb;
begin
  if rb_shared_profile_private.card(p_profile_id) is null then
    return null;
  end if;
  pinned := rb_shared_profile_private.public_feature(p_profile_id);

  select coalesce(jsonb_agg(r.release order by r.created_at desc nulls last,r.id desc),'[]'::jsonb)
  into recent
  from (
    select u.id,u.created_at,p.release
    from public.uploads u
    cross join lateral (
      select rb_shared_profile_private.playable_feature(p_profile_id,u.id) as release offset 0
    ) p
    where u.user_id=p_profile_id and u.visibility='public'
      and u.metadata->>'publisher'='creator-media-v1' and u.published_record->>'status'='published'
      and u.route_key in ('music','music-audio','podcast','podcast-audio','radio-audio','game-clips')
      and p.release is not null and p.release is distinct from pinned
    order by u.created_at desc nulls last,u.id desc
    limit 6
  ) r;
  return jsonb_build_object('featured',pinned,'latest',recent);
end;
$$;

create function public.rb_profile_release_shelf(p_profile_id uuid)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select rb_shared_profile_private.release_shelf(p_profile_id)
$$;

revoke all on function rb_shared_profile_private.release_shelf(uuid),public.rb_profile_release_shelf(uuid)
 from public,anon,authenticated,service_role;
grant execute on function rb_shared_profile_private.release_shelf(uuid),public.rb_profile_release_shelf(uuid)
 to anon,authenticated;
notify pgrst,'reload schema';
