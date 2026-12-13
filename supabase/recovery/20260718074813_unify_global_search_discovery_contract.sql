create extension if not exists pg_trgm;

alter table public.search_queries add column if not exists normalized_query text;
alter table public.search_queries add column if not exists category text not null default 'all';
alter table public.search_queries add column if not exists session_id text;
alter table public.search_queries add column if not exists metadata jsonb not null default '{}'::jsonb;
update public.search_queries set normalized_query = lower(regexp_replace(trim(query), '\s+', ' ', 'g')) where normalized_query is null;
alter table public.search_queries alter column normalized_query set not null;

alter table public.search_clicks add column if not exists normalized_query text;
alter table public.search_clicks add column if not exists category text not null default 'all';
alter table public.search_clicks add column if not exists session_id text;
alter table public.search_clicks add column if not exists target_id uuid;
alter table public.search_clicks add column if not exists metadata jsonb not null default '{}'::jsonb;
update public.search_clicks set normalized_query = lower(regexp_replace(trim(coalesce(query,'')), '\s+', ' ', 'g')) where normalized_query is null;

create index if not exists search_queries_user_created_idx on public.search_queries(user_id, created_at desc);
create index if not exists search_queries_normalized_created_idx on public.search_queries(normalized_query, created_at desc);
create index if not exists search_queries_category_created_idx on public.search_queries(category, created_at desc);
create index if not exists search_clicks_user_created_idx on public.search_clicks(user_id, created_at desc);
create index if not exists search_clicks_normalized_created_idx on public.search_clicks(normalized_query, created_at desc);
create index if not exists search_clicks_target_idx on public.search_clicks(result_type, target_id, created_at desc);

create or replace function public.rb_global_search(p_query text, p_limit integer default 60)
returns table(category text, id uuid, title text, subtitle text, image_url text, target_url text, score real)
language sql
stable
security definer
set search_path = public
as $$
with q as (
  select lower(regexp_replace(trim(coalesce(p_query,'')), '\s+', ' ', 'g')) as term,
         greatest(1, least(coalesce(p_limit,60),120)) as lim,
         auth.uid() as viewer_id
), results as (
  select case when coalesce(p.is_creator,false) then 'creator' else 'people' end::text as category,
         p.id,
         coalesce(p.display_name,p.username,'Rich Member')::text as title,
         coalesce(case when p.username is not null then '@'||p.username end,p.bio,'Rich Bizness identity')::text as subtitle,
         p.avatar_url::text as image_url,
         ('/profile.html?id='||p.id::text)::text as target_url,
         (case when lower(coalesce(p.username,''))=(select term from q) then 8 when lower(coalesce(p.display_name,''))=(select term from q) then 7 when lower(coalesce(p.username,'')) like (select term from q)||'%' then 5 else 2 end
          + greatest(similarity(lower(coalesce(p.display_name,'')),(select term from q)), similarity(lower(coalesce(p.username,'')),(select term from q))) * 4
          + least(coalesce(p.rich_level,0),100)::real/100)::real as score
  from public.profiles p
  left join public.user_settings us on us.user_id=p.id, q
  where length(q.term)>=2 and p.account_status='active'
    and (coalesce(us.profile_visibility,'public')='public' or p.id=q.viewer_id or (coalesce(us.profile_visibility,'public')='followers' and q.viewer_id is not null and exists(select 1 from public.followers f where f.follower_id=q.viewer_id and f.following_id=p.id)))
    and (lower(coalesce(p.display_name,'')) like '%'||q.term||'%' or lower(coalesce(p.username,'')) like '%'||q.term||'%' or lower(coalesce(p.bio,'')) like '%'||q.term||'%')

  union all
  select case when lower(coalesce(f.section,'feed'))='gallery' then 'gallery' when lower(coalesce(f.section,''))='watch' or lower(coalesce(f.post_type,''))='video' or lower(coalesce(f.media_type,'')) like 'video%' then 'watch' else 'feed' end,
         f.id, coalesce(f.title,nullif(left(f.body,90),''),'Rich post'), coalesce(f.display_name,f.username,'Rich Bizness'), coalesce(f.thumbnail_url,f.media_url,f.cover_url),
         case when lower(coalesce(f.section,'feed'))='gallery' then '/gallery.html?id='||f.id::text when lower(coalesce(f.section,''))='watch' or lower(coalesce(f.post_type,''))='video' or lower(coalesce(f.media_type,'')) like 'video%' then '/watch.html?id='||f.id::text else '/feed.html?post='||f.id::text end,
         (case when lower(coalesce(f.title,''))=(select term from q) then 7 when lower(coalesce(f.title,'')) like (select term from q)||'%' then 5 else 2 end + similarity(lower(coalesce(f.title,'')||' '||coalesce(f.body,'')),(select term from q))*4 + ln(1+greatest(coalesce(f.like_count,0)+coalesce(f.comment_count,0)+coalesce(f.view_count,0),0))*.12)::real
  from public.feed_posts f, q
  where length(q.term)>=2 and coalesce(f.visibility,'public')='public' and coalesce(f.moderation_state,'clear')<>'blocked'
    and (lower(coalesce(f.title,'')) like '%'||q.term||'%' or lower(coalesce(f.body,'')) like '%'||q.term||'%' or lower(coalesce(f.display_name,'')) like '%'||q.term||'%')

  union all
  select 'music',m.id,m.title,coalesce(m.display_name,m.username,m.genre,'Music'),m.cover_url,'/music.html?track='||m.id::text,
         (case when lower(m.title)=(select term from q) then 8 when lower(m.title) like (select term from q)||'%' then 5 else 2 end + similarity(lower(coalesce(m.title,'')||' '||coalesce(m.description,'')||' '||coalesce(m.genre,'')),(select term from q))*4 + ln(1+greatest(coalesce(m.play_count,0)+coalesce(m.like_count,0),0))*.12)::real
  from public.music_tracks m,q where length(q.term)>=2 and m.is_published=true and coalesce(m.visibility,'public')='public' and (lower(m.title) like '%'||q.term||'%' or lower(coalesce(m.description,'')) like '%'||q.term||'%' or lower(coalesce(m.display_name,'')) like '%'||q.term||'%' or lower(coalesce(m.genre,'')) like '%'||q.term||'%')

  union all
  select 'podcast',e.id,e.title,coalesce(e.display_name,e.username,'Podcast'),coalesce(e.thumbnail_url,e.cover_url),'/podcast.html?episode='||e.id::text,
         (case when lower(e.title)=(select term from q) then 8 when lower(e.title) like (select term from q)||'%' then 5 else 2 end + similarity(lower(coalesce(e.title,'')||' '||coalesce(e.description,'')),(select term from q))*4 + ln(1+greatest(coalesce(e.play_count,0)+coalesce(e.like_count,0)+coalesce(e.comment_count,0),0))*.12)::real
  from public.podcast_episodes e,q where length(q.term)>=2 and e.is_published=true and coalesce(e.visibility,'public')='public' and (lower(e.title) like '%'||q.term||'%' or lower(coalesce(e.description,'')) like '%'||q.term||'%' or lower(coalesce(e.display_name,'')) like '%'||q.term||'%')

  union all
  select 'radio',r.id,r.station_name,coalesce(r.display_name,r.genre,'Radio'),r.cover_url,'/radio.html?id='||r.id::text,
         (case when lower(r.station_name)=(select term from q) then 8 when lower(r.station_name) like (select term from q)||'%' then 5 else 2 end + similarity(lower(coalesce(r.station_name,'')||' '||coalesce(r.description,'')||' '||coalesce(r.genre,'')),(select term from q))*4 + ln(1+greatest(coalesce(r.listener_count,0)+coalesce(r.like_count,0),0))*.12)::real
  from public.radio_stations r,q where length(q.term)>=2 and r.is_public=true and (lower(r.station_name) like '%'||q.term||'%' or lower(coalesce(r.description,'')) like '%'||q.term||'%' or lower(coalesce(r.genre,'')) like '%'||q.term||'%')

  union all
  select 'live',l.id,l.title,coalesce(l.category,l.status_label,'Live'),coalesce(l.thumbnail_url,l.cover_url),'/live.html?stream='||l.id::text,
         (case when lower(l.title)=(select term from q) then 8 when lower(l.title) like (select term from q)||'%' then 5 else 2 end + similarity(lower(coalesce(l.title,'')||' '||coalesce(l.description,'')||' '||coalesce(l.category,'')),(select term from q))*4 + case when l.status='live' then 2 else 0 end + ln(1+greatest(coalesce(l.viewer_count,0),0))*.15)::real
  from public.live_streams l,q where length(q.term)>=2 and l.status in ('scheduled','live','ended') and (lower(l.title) like '%'||q.term||'%' or lower(coalesce(l.description,'')) like '%'||q.term||'%' or lower(coalesce(l.category,'')) like '%'||q.term||'%')

  union all
  select 'gaming',g.id,g.title,coalesce(g.game_type,g.platform_type,'Game'),coalesce(g.thumbnail_url,g.cover_url),'/gaming.html?game='||g.slug,
         (case when lower(g.title)=(select term from q) then 8 when lower(g.title) like (select term from q)||'%' then 5 else 2 end + similarity(lower(coalesce(g.title,'')||' '||coalesce(g.description,'')||' '||coalesce(g.game_type,'')),(select term from q))*4)::real
  from public.games g,q where length(q.term)>=2 and g.is_active=true and (lower(g.title) like '%'||q.term||'%' or lower(coalesce(g.description,'')) like '%'||q.term||'%' or lower(coalesce(g.game_type,'')) like '%'||q.term||'%')

  union all
  select 'store',pr.id,pr.title,coalesce(pr.category,pr.product_type,'Store'),coalesce(pr.image_url,pr.cover_url),'/store.html?product='||pr.id::text,
         (case when lower(pr.title)=(select term from q) then 8 when lower(pr.title) like (select term from q)||'%' then 5 else 2 end + similarity(lower(coalesce(pr.title,'')||' '||coalesce(pr.description,'')||' '||coalesce(pr.category,'')),(select term from q))*4)::real
  from public.products pr,q where length(q.term)>=2 and pr.is_public=true and pr.status='active' and (lower(pr.title) like '%'||q.term||'%' or lower(coalesce(pr.description,'')) like '%'||q.term||'%' or lower(coalesce(pr.category,'')) like '%'||q.term||'%')

  union all
  select 'sports',s.id,coalesce(s.title,nullif(left(s.body,90),''),'Sports'),coalesce(s.sport,s.league,s.team_name,'Sports'),coalesce(s.thumbnail_url,s.cover_url,s.media_url),'/sports.html?post='||s.id::text,
         (case when lower(coalesce(s.title,''))=(select term from q) then 8 when lower(coalesce(s.title,'')) like (select term from q)||'%' then 5 else 2 end + similarity(lower(coalesce(s.title,'')||' '||coalesce(s.body,'')||' '||coalesce(s.sport,'')||' '||coalesce(s.team_name,'')),(select term from q))*4)::real
  from public.sports_posts s,q where length(q.term)>=2 and (lower(coalesce(s.title,'')) like '%'||q.term||'%' or lower(coalesce(s.body,'')) like '%'||q.term||'%' or lower(coalesce(s.sport,'')) like '%'||q.term||'%' or lower(coalesce(s.team_name,'')) like '%'||q.term||'%')

  union all
  select 'meta',w.id,w.title,coalesce(w.world_type,w.visual_style,'Meta world'),coalesce(w.cover_url,w.background_url),'/meta.html?world='||w.slug,
         (case when lower(w.title)=(select term from q) then 8 when lower(w.title) like (select term from q)||'%' then 5 else 2 end + similarity(lower(coalesce(w.title,'')||' '||coalesce(w.description,'')||' '||coalesce(w.world_type,'')),(select term from q))*4)::real
  from public.meta_worlds w,q where length(q.term)>=2 and w.status='active' and w.access_type in ('public','members') and (lower(w.title) like '%'||q.term||'%' or lower(coalesce(w.description,'')) like '%'||q.term||'%' or lower(coalesce(w.world_type,'')) like '%'||q.term||'%')
)
select category,id,title,subtitle,image_url,target_url,score from results order by score desc,title asc limit (select lim from q);
$$;

create or replace function public.rb_search_snapshot(p_query text default '', p_category text default 'all', p_limit integer default 80)
returns jsonb
language sql
stable
security definer
set search_path=public
as $$
with params as (
 select lower(regexp_replace(trim(coalesce(p_query,'')), '\s+', ' ', 'g')) query,
        case when lower(coalesce(p_category,'all')) in ('all','people','creator','feed','gallery','watch','music','podcast','radio','live','sports','gaming','store','meta') then lower(coalesce(p_category,'all')) else 'all' end category,
        greatest(1,least(coalesce(p_limit,80),120)) lim,
        auth.uid() viewer_id
), raw as (
 select * from public.rb_global_search((select query from params),120)
), filtered as (
 select * from raw where (select category from params)='all' or category=(select category from params) order by score desc,title asc limit (select lim from params)
), recent as (
 select distinct on (normalized_query) normalized_query as query, max(created_at) over(partition by normalized_query) as last_used_at
 from public.search_queries,params where params.viewer_id is not null and user_id=params.viewer_id and normalized_query<>'' order by normalized_query,created_at desc
), trending as (
 select normalized_query as query,count(*)::int searches,max(created_at) last_searched_at
 from public.search_queries where created_at>=now()-interval '30 days' and normalized_query<>'' group by normalized_query having count(*)>=2 order by count(*) desc,max(created_at) desc limit 12
), counts as (
 select category,count(*)::int total from raw group by category
)
select jsonb_build_object(
 'query',(select query from params),
 'category',(select category from params),
 'results',coalesce((select jsonb_agg(to_jsonb(filtered) order by score desc,title asc) from filtered),'[]'::jsonb),
 'counts',coalesce((select jsonb_object_agg(category,total) from counts),'{}'::jsonb),
 'total',(select count(*) from filtered),
 'recent',coalesce((select jsonb_agg(jsonb_build_object('query',query,'last_used_at',last_used_at) order by last_used_at desc) from (select * from recent order by last_used_at desc limit 8) r),'[]'::jsonb),
 'trending',coalesce((select jsonb_agg(jsonb_build_object('query',query,'searches',searches,'last_searched_at',last_searched_at) order by searches desc,last_searched_at desc) from trending),'[]'::jsonb)
);
$$;

create or replace function public.rb_search_action(p_action text, p_payload jsonb default '{}'::jsonb)
returns jsonb
language plpgsql
security definer
set search_path=public
as $$
declare
 v_action text:=lower(trim(coalesce(p_action,'')));
 v_user uuid:=auth.uid();
 v_query text:=trim(regexp_replace(coalesce(p_payload->>'query',''), '\s+', ' ', 'g'));
 v_normalized text:=lower(v_query);
 v_category text:=lower(coalesce(p_payload->>'category','all'));
 v_session text:=left(nullif(trim(coalesce(p_payload->>'session_id','')),''),120);
 v_url text:=left(trim(coalesce(p_payload->>'target_url','')),500);
 v_type text:=lower(left(trim(coalesce(p_payload->>'result_type','feed')),40));
 v_title text:=left(trim(coalesce(p_payload->>'target_title','')),240);
 v_target uuid;
begin
 if v_category not in ('all','people','creator','feed','gallery','watch','music','podcast','radio','live','sports','gaming','store','meta') then v_category:='all'; end if;
 if v_action='record_query' then
   if length(v_normalized)<2 or length(v_normalized)>100 then raise exception 'Search query must be between 2 and 100 characters'; end if;
   insert into public.search_queries(user_id,query,normalized_query,category,result_count,session_id,metadata)
   values(v_user,v_query,v_normalized,v_category,greatest(0,least(coalesce((p_payload->>'result_count')::int,0),10000)),v_session,jsonb_build_object('source','search-universe'));
   return jsonb_build_object('ok',true);
 elsif v_action='record_click' then
   if length(v_normalized)<2 or v_url !~ '^/[A-Za-z0-9_./?=&%+#-]*$' then raise exception 'Invalid search click'; end if;
   begin v_target:=nullif(p_payload->>'target_id','')::uuid; exception when others then v_target:=null; end;
   insert into public.search_clicks(user_id,query,normalized_query,category,session_id,result_type,target_id,target_url,target_title,metadata)
   values(v_user,v_query,v_normalized,v_category,v_session,v_type,v_target,v_url,v_title,jsonb_build_object('source','search-universe'));
   return jsonb_build_object('ok',true);
 elsif v_action='clear_history' then
   if v_user is null then raise exception 'Authentication required'; end if;
   delete from public.search_queries where user_id=v_user;
   delete from public.search_clicks where user_id=v_user;
   return jsonb_build_object('ok',true);
 else
   raise exception 'Unsupported search action';
 end if;
end;
$$;

grant execute on function public.rb_global_search(text,integer) to anon,authenticated;
grant execute on function public.rb_search_snapshot(text,text,integer) to anon,authenticated;
grant execute on function public.rb_search_action(text,jsonb) to anon,authenticated;
