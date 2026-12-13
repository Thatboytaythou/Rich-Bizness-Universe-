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
         case when lower(coalesce(f.section,'feed'))='gallery' then '/gallery.html?id='||f.id::text
              when lower(coalesce(f.section,''))='watch' or lower(coalesce(f.post_type,''))='video' or lower(coalesce(f.media_type,'')) like 'video%' then '/watch.html?type=feed_video&id='||f.id::text
              else '/feed.html?post='||f.id::text end,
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
         (case when lower(l.title)=(select term from q) then 8 when lower(l.title) like (select term from q)||'%' then 5 else 2 end + similarity(lower(coalesce(l.title,'')||' '||coalesce(l.description,'')||' '||coalesce(l.category,'')),(select term from q))*4 + 2 + ln(1+greatest(coalesce(l.viewer_count,0),0))*.15)::real
  from public.live_streams l,q where length(q.term)>=2 and l.status='live'
    and (coalesce(l.access_type,'free')='free' or l.creator_id=q.viewer_id)
    and (lower(l.title) like '%'||q.term||'%' or lower(coalesce(l.description,'')) like '%'||q.term||'%' or lower(coalesce(l.category,'')) like '%'||q.term||'%')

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
notify pgrst, 'reload schema';