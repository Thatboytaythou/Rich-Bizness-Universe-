-- Creator-owned analytics. No IP, GPS, referrer URL, or individual viewer list.
create table rb_shared_profile_private.audience_preference (
  owner_id uuid primary key references public.profiles(id) on delete cascade,
  focus text not null default 'followers' check(focus in ('followers','listeners','repeat')),
  niche text not null default 'music' check(niche in ('music','podcast','radio','gaming','mixed')),
  cadence smallint not null default 1 check(cadence between 1 and 7),
  area text check(area in ('us-south','us-northeast','us-midwest','us-west','atlanta','charlotte','new-york','chicago','los-angeles','toronto','london','canada','uk','other-region')),
  area_since timestamptz
);
create table rb_shared_profile_private.audience_touch (
  creator_id uuid not null references public.profiles(id) on delete cascade,
  viewer_id uuid not null references public.profiles(id) on delete cascade,
  on_day date not null,
  at_time timestamptz not null default now(),
  kind text not null check(kind in ('profile','play-link')),
  source text not null check(source in ('discover','following','feed','share','profile','direct')),
  primary key(creator_id,on_day,kind,viewer_id),
  check(creator_id <> viewer_id)
);
create index on rb_shared_profile_private.audience_touch(viewer_id,on_day);
alter table rb_shared_profile_private.audience_preference enable row level security;
alter table rb_shared_profile_private.audience_touch enable row level security;
revoke all on rb_shared_profile_private.audience_preference,rb_shared_profile_private.audience_touch from public,anon,authenticated,service_role;

create function rb_shared_profile_private.record_audience_touch(p_creator_id uuid,p_kind text,p_source text)
returns boolean language plpgsql security definer set search_path='' as $$
declare viewer uuid:=auth.uid(); day_utc date:=(now() at time zone 'UTC')::date;
begin
 if viewer is null or coalesce(auth.jwt()->>'is_anonymous','false')<>'false' or viewer=p_creator_id
   or p_kind is null or p_kind not in ('profile','play-link')
   or p_source is null or p_source not in ('discover','following','feed','share','profile','direct')
   or rb_shared_profile_private.card(p_creator_id) is null then return false; end if;
 if not exists(select 1 from public.profiles where id=viewer and account_status='active') then return false; end if;
 perform pg_advisory_xact_lock(hashtextextended('rb:audience:'||viewer::text,0));
 delete from rb_shared_profile_private.audience_touch where viewer_id=viewer and on_day<day_utc-90;
 if (select count(*) from rb_shared_profile_private.audience_touch where viewer_id=viewer and on_day=day_utc)>=200
   then return false; end if;
 insert into rb_shared_profile_private.audience_touch(creator_id,viewer_id,on_day,kind,source)
 values(p_creator_id,viewer,day_utc,p_kind,p_source) on conflict do nothing;
 return found;
end
$$;

create function rb_shared_profile_private.save_audience_preferences(p_focus text,p_niche text,p_cadence integer,p_area text)
returns boolean language plpgsql security definer set search_path='' as $$
declare viewer uuid:=auth.uid();
begin
 if viewer is null or coalesce(auth.jwt()->>'is_anonymous','false')<>'false'
   or not exists(select 1 from public.profiles where id=viewer and account_status='active')
 then raise exception 'Sign in first' using errcode='42501'; end if;
 insert into rb_shared_profile_private.audience_preference as old(owner_id,focus,niche,cadence,area,area_since)
 values(viewer,p_focus,p_niche,p_cadence,p_area,case when p_area is not null then now() end)
 on conflict(owner_id) do update set focus=excluded.focus,niche=excluded.niche,cadence=excluded.cadence,
 area=excluded.area,area_since=case when old.area is distinct from excluded.area then excluded.area_since else old.area_since end;
 return true;
end
$$;

create function rb_shared_profile_private.audience_growth_snapshot()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare viewer uuid:=auth.uid(); day_utc date:=(now() at time zone 'UTC')::date;
begin
 if viewer is null or coalesce(auth.jwt()->>'is_anonymous','false')<>'false'
   or not exists(select 1 from public.profiles where id=viewer and account_status='active')
 then raise exception 'Sign in first' using errcode='42501'; end if;
 return (
   with recent as materialized (
     select t.* from rb_shared_profile_private.audience_touch t
     where t.creator_id=viewer and t.on_day between day_utc-29 and day_utc
   ), timeline as (
     select day_utc-i as day,
       (select count(*) from recent r where r.on_day=day_utc-i and r.kind='profile') as profile_opens,
       (select count(*) from recent r where r.on_day=day_utc-i and r.kind='play-link') as play_links
     from generate_series(0,29) i
   ), sources as (
     select source,count(*) filter(where kind='profile') as profile_opens,count(*) filter(where kind='play-link') as play_links
     from recent group by source
   ), areas as (
     select p.area,count(distinct r.viewer_id) as audience
     from recent r join rb_shared_profile_private.audience_preference p on p.owner_id=r.viewer_id
     where p.area is not null and p.area_since<=r.at_time and r.kind='profile'
     group by p.area having count(distinct r.viewer_id)>=10
   )
   select jsonb_build_object(
     'timeline',(select jsonb_agg(to_jsonb(t) order by t.day) from timeline t),
     'sources',coalesce((select jsonb_agg(to_jsonb(s) order by s.profile_opens desc,s.source) from sources s),'[]'::jsonb),
     'areas',coalesce((select jsonb_agg(to_jsonb(a) order by a.audience desc,a.area) from areas a),'[]'::jsonb),
     'repeat_viewers',(select count(*) from (select viewer_id from recent where kind='profile' group by viewer_id having count(*)>1) d),
     'new_active_follows',(select count(*) from public.followers f where f.following_id=viewer and f.created_at >= ((day_utc-29)::timestamp at time zone 'UTC')),
     'preferences',(select jsonb_build_object('focus',p.focus,'niche',p.niche,'cadence',p.cadence,'area',p.area)
       from rb_shared_profile_private.audience_preference p where p.owner_id=viewer)
   )
 );
end
$$;
create function public.rb_record_audience_touch(p_creator_id uuid,p_kind text,p_source text)
returns boolean language sql security invoker set search_path='' as $$
 select rb_shared_profile_private.record_audience_touch(p_creator_id,p_kind,p_source)
$$;
create function public.rb_save_audience_preferences(p_focus text,p_niche text,p_cadence integer,p_area text)
returns boolean language sql security invoker set search_path='' as $$
 select rb_shared_profile_private.save_audience_preferences(p_focus,p_niche,p_cadence,p_area)
$$;
create function public.rb_audience_growth_snapshot()
returns jsonb language sql stable security invoker set search_path='' as $$
 select rb_shared_profile_private.audience_growth_snapshot()
$$;
revoke all on function rb_shared_profile_private.record_audience_touch(uuid,text,text),public.rb_record_audience_touch(uuid,text,text),
 rb_shared_profile_private.save_audience_preferences(text,text,integer,text),public.rb_save_audience_preferences(text,text,integer,text),
 rb_shared_profile_private.audience_growth_snapshot(),public.rb_audience_growth_snapshot() from public,anon,authenticated,service_role;
grant execute on function rb_shared_profile_private.record_audience_touch(uuid,text,text),public.rb_record_audience_touch(uuid,text,text),
 rb_shared_profile_private.save_audience_preferences(text,text,integer,text),public.rb_save_audience_preferences(text,text,integer,text),
 rb_shared_profile_private.audience_growth_snapshot(),public.rb_audience_growth_snapshot() to authenticated;
notify pgrst,'reload schema';
