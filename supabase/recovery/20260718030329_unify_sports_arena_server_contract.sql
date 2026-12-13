create or replace function public.rb_sports_snapshot(p_limit integer default 80)
returns jsonb
language plpgsql
security definer
set search_path='public','auth'
as $$
declare v_user uuid:=auth.uid(); v_limit int:=least(greatest(coalesce(p_limit,80),1),150); begin
return jsonb_build_object(
'posts',coalesce((select jsonb_agg(to_jsonb(x) order by x.is_featured desc,x.created_at desc) from (select * from public.sports_posts order by is_featured desc,created_at desc limit v_limit)x),'[]'::jsonb),
'picks',coalesce((select jsonb_agg(to_jsonb(x) order by x.is_featured desc,x.created_at desc) from (select * from public.sports_picks order by is_featured desc,created_at desc limit v_limit)x),'[]'::jsonb),
'broadcasts',coalesce((select jsonb_agg(to_jsonb(x) order by x.scheduled_for desc nulls last) from (select * from public.sports_broadcasts order by scheduled_for desc nulls last limit 60)x),'[]'::jsonb),
'leagues',coalesce((select jsonb_agg(to_jsonb(x) order by x.title) from public.sports_leagues x where x.is_active=true),'[]'::jsonb),
'profile',coalesce((select to_jsonb(x) from public.sports_profiles x where x.user_id=v_user limit 1),'{}'::jsonb),
'metrics',jsonb_build_object('highlights',(select count(*) from public.sports_posts),'active_picks',(select count(*) from public.sports_picks where coalesce(status,'open')<>'settled'),'broadcasts',(select count(*) from public.sports_broadcasts),'sports_xp',coalesce((select points from public.sports_profiles where user_id=v_user limit 1),0))
); end $$;
revoke all on function public.rb_sports_snapshot(integer) from public;
grant execute on function public.rb_sports_snapshot(integer) to anon,authenticated;

create or replace function public.rb_sports_action(p_action text,p_payload jsonb default '{}'::jsonb)
returns jsonb
language plpgsql
security definer
set search_path='public','auth'
as $$
declare v_user uuid:=auth.uid(); v_profile public.profiles%rowtype; v_post uuid; v_pick uuid; v_reaction text; v_body text; v_existing public.sports_reactions%rowtype; begin
if v_user is null then raise exception 'Authentication required'; end if;
select * into v_profile from public.profiles where id=v_user;
if not found then raise exception 'Profile required'; end if;
case p_action
when 'create_pick' then
 insert into public.sports_picks(user_id,username,display_name,title,sport,team_name,opponent,prediction,confidence,game_time,status,metadata)
 values(v_user,v_profile.username,v_profile.display_name,left(trim(p_payload->>'title'),120),left(trim(p_payload->>'sport'),60),nullif(left(trim(p_payload->>'team_name'),80),''),nullif(left(trim(p_payload->>'opponent'),80),''),left(trim(p_payload->>'prediction'),1000),least(greatest(coalesce((p_payload->>'confidence')::int,70),1),100),nullif(p_payload->>'game_time','')::timestamptz,'open',jsonb_build_object('source','sports-arena')) returning id into v_pick;
 perform public.rb_award_xp('sports_pick','sports','sports_picks',v_pick,null);
 return jsonb_build_object('ok',true,'pick_id',v_pick);
when 'comment' then
 v_post:=(p_payload->>'post_id')::uuid; v_body:=trim(p_payload->>'body');
 if length(v_body)<1 or length(v_body)>1200 then raise exception 'Comment must be 1-1200 characters'; end if;
 if not exists(select 1 from public.sports_posts where id=v_post) then raise exception 'Sports post not found'; end if;
 insert into public.sports_comments(post_id,user_id,username,display_name,body) values(v_post,v_user,v_profile.username,v_profile.display_name,v_body);
 return jsonb_build_object('ok',true);
when 'reaction' then
 v_post:=(p_payload->>'post_id')::uuid; v_reaction:=p_payload->>'reaction';
 if v_reaction not in ('🔥','💯','🏆') then raise exception 'Unsupported reaction'; end if;
 select * into v_existing from public.sports_reactions where post_id=v_post and user_id=v_user limit 1;
 if found and v_existing.reaction=v_reaction then delete from public.sports_reactions where id=v_existing.id;
 elsif found then update public.sports_reactions set reaction=v_reaction where id=v_existing.id;
 else insert into public.sports_reactions(post_id,user_id,reaction) values(v_post,v_user,v_reaction); end if;
 return jsonb_build_object('ok',true);
when 'view' then
 v_post:=(p_payload->>'post_id')::uuid;
 update public.sports_posts set view_count=coalesce(view_count,0)+1,updated_at=now() where id=v_post;
 return jsonb_build_object('ok',true);
else raise exception 'Unsupported sports action'; end case; end $$;
revoke all on function public.rb_sports_action(text,jsonb) from public;
grant execute on function public.rb_sports_action(text,jsonb) to authenticated;

create unique index if not exists sports_reactions_post_user_uidx on public.sports_reactions(post_id,user_id) where post_id is not null;
create index if not exists sports_posts_featured_created_idx on public.sports_posts(is_featured desc,created_at desc);
create index if not exists sports_picks_status_created_idx on public.sports_picks(status,created_at desc);
create index if not exists sports_comments_post_created_idx on public.sports_comments(post_id,created_at);
create index if not exists sports_broadcasts_status_schedule_idx on public.sports_broadcasts(status,scheduled_for desc);