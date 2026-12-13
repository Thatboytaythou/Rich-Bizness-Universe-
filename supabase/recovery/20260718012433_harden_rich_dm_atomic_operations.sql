create index if not exists dm_messages_thread_created_idx on public.dm_messages(thread_id, created_at desc) where coalesce(is_deleted,false)=false;
create index if not exists dm_thread_members_user_active_idx on public.dm_thread_members(user_id, thread_id) where status='active';
create index if not exists dm_reactions_message_idx on public.dm_message_reactions(message_id);
create index if not exists dm_typing_thread_active_idx on public.dm_typing_status(thread_id, updated_at desc) where is_typing=true;

create or replace function public.rb_dm_assert_member(p_thread_id uuid, p_user_id uuid default auth.uid()) returns boolean
language sql stable security definer set search_path=public as $$
  select p_user_id is not null and exists(select 1 from public.dm_thread_members where thread_id=p_thread_id and user_id=p_user_id and status='active');
$$;

create or replace function public.rb_dm_threads_snapshot(p_limit integer default 100) returns jsonb
language plpgsql security definer set search_path=public as $$
declare v_user uuid:=auth.uid(); v_limit int:=greatest(1,least(coalesce(p_limit,100),200));
begin
 if v_user is null then raise exception 'Authentication required'; end if;
 return jsonb_build_object('threads',coalesce((select jsonb_agg(x order by x.is_pinned desc,x.last_message_at desc nulls last) from (
   select t.id,t.title,t.thread_type,t.last_message,t.last_message_at,t.typing_label,t.default_reaction,t.bubble_theme,m.is_pinned,m.is_muted,m.last_read_at,
   (select count(*) from public.dm_messages msg where msg.thread_id=t.id and coalesce(msg.is_deleted,false)=false and msg.sender_id is distinct from v_user and msg.created_at>coalesce(m.last_read_at,'epoch'::timestamptz)) as unread_count
   from public.dm_thread_members m join public.dm_threads t on t.id=m.thread_id
   where m.user_id=v_user and m.status='active' and coalesce(t.is_archived,false)=false
   order by m.is_pinned desc,t.last_message_at desc nulls last limit v_limit
 ) x),'[]'::jsonb));
end $$;

create or replace function public.rb_dm_thread_snapshot(p_thread_id uuid,p_limit integer default 250) returns jsonb
language plpgsql security definer set search_path=public as $$
declare v_user uuid:=auth.uid(); v_limit int:=greatest(1,least(coalesce(p_limit,250),500));
begin
 if not public.rb_dm_assert_member(p_thread_id,v_user) then raise exception 'Thread unavailable'; end if;
 return jsonb_build_object(
 'thread',(select to_jsonb(t) from public.dm_threads t where t.id=p_thread_id),
 'members',coalesce((select jsonb_agg(jsonb_build_object('user_id',m.user_id,'role',m.role,'status',m.status,'display_name',p.display_name,'username',p.username,'avatar_url',p.avatar_url)) from public.dm_thread_members m left join public.profiles p on p.id=m.user_id where m.thread_id=p_thread_id and m.status='active'),'[]'::jsonb),
 'messages',coalesce((select jsonb_agg(x order by x.created_at) from (select id,thread_id,sender_id,display_name,username,body,message_type,media_url,media_type,created_at,reply_to_message_id,is_edited from public.dm_messages where thread_id=p_thread_id and coalesce(is_deleted,false)=false order by created_at desc limit v_limit) x),'[]'::jsonb),
 'reactions',coalesce((select jsonb_agg(jsonb_build_object('message_id',r.message_id,'emoji',r.emoji,'user_id',r.user_id)) from public.dm_message_reactions r join public.dm_messages msg on msg.id=r.message_id where msg.thread_id=p_thread_id),'[]'::jsonb),
 'typing',coalesce((select jsonb_agg(jsonb_build_object('user_id',s.user_id,'typing_label',s.typing_label)) from public.dm_typing_status s where s.thread_id=p_thread_id and s.user_id<>v_user and s.is_typing=true and s.updated_at>now()-interval '12 seconds'),'[]'::jsonb)
 );
end $$;

create or replace function public.rb_dm_send_message(p_thread_id uuid,p_body text,p_reply_to uuid default null) returns uuid
language plpgsql security definer set search_path=public as $$
declare v_user uuid:=auth.uid(); v_profile public.profiles%rowtype; v_id uuid; v_body text:=trim(coalesce(p_body,''));
begin
 if not public.rb_dm_assert_member(p_thread_id,v_user) then raise exception 'Thread unavailable'; end if;
 if length(v_body)=0 or length(v_body)>2000 then raise exception 'Message must be 1 to 2000 characters'; end if;
 if p_reply_to is not null and not exists(select 1 from public.dm_messages where id=p_reply_to and thread_id=p_thread_id and coalesce(is_deleted,false)=false) then raise exception 'Reply target unavailable'; end if;
 select * into v_profile from public.profiles where id=v_user;
 insert into public.dm_messages(thread_id,sender_id,username,display_name,body,message_type,reply_to_message_id,bubble_style,effect_style,metadata)
 values(p_thread_id,v_user,v_profile.username,v_profile.display_name,v_body,'text',p_reply_to,'smoke-cloud','smoke-trail',jsonb_build_object('source','rich-dm-rpc')) returning id into v_id;
 update public.dm_threads set last_message=left(v_body,500),last_message_at=now(),last_message_user_id=v_user,updated_at=now() where id=p_thread_id;
 update public.dm_typing_status set is_typing=false,updated_at=now() where thread_id=p_thread_id and user_id=v_user;
 return v_id;
end $$;

create or replace function public.rb_dm_mark_thread_read(p_thread_id uuid) returns jsonb
language plpgsql security definer set search_path=public as $$
declare v_user uuid:=auth.uid(); v_now timestamptz:=now(); v_count int;
begin
 if not public.rb_dm_assert_member(p_thread_id,v_user) then raise exception 'Thread unavailable'; end if;
 update public.dm_thread_members set last_read_at=v_now where thread_id=p_thread_id and user_id=v_user;
 insert into public.dm_message_reads(message_id,thread_id,user_id,read_at)
 select m.id,p_thread_id,v_user,v_now from public.dm_messages m where m.thread_id=p_thread_id and m.sender_id is distinct from v_user and coalesce(m.is_deleted,false)=false
 on conflict(message_id,user_id) do update set read_at=excluded.read_at;
 get diagnostics v_count=row_count;
 return jsonb_build_object('thread_id',p_thread_id,'read_at',v_now,'receipts',v_count);
end $$;

create or replace function public.rb_dm_toggle_reaction(p_message_id uuid,p_emoji text) returns jsonb
language plpgsql security definer set search_path=public as $$
declare v_user uuid:=auth.uid(); v_thread uuid; v_emoji text:=left(trim(coalesce(p_emoji,'')),16); v_active boolean;
begin
 select thread_id into v_thread from public.dm_messages where id=p_message_id and coalesce(is_deleted,false)=false;
 if v_thread is null or not public.rb_dm_assert_member(v_thread,v_user) then raise exception 'Message unavailable'; end if;
 if v_emoji='' then raise exception 'Reaction required'; end if;
 if exists(select 1 from public.dm_message_reactions where message_id=p_message_id and user_id=v_user and emoji=v_emoji) then
   delete from public.dm_message_reactions where message_id=p_message_id and user_id=v_user and emoji=v_emoji; v_active:=false;
 else
   insert into public.dm_message_reactions(message_id,user_id,emoji,reaction_style) values(p_message_id,v_user,v_emoji,'smoke-cloud') on conflict do nothing; v_active:=true;
 end if;
 return jsonb_build_object('message_id',p_message_id,'emoji',v_emoji,'active',v_active);
end $$;

create or replace function public.rb_dm_set_typing(p_thread_id uuid,p_is_typing boolean) returns void
language plpgsql security definer set search_path=public as $$
declare v_user uuid:=auth.uid(); begin
 if not public.rb_dm_assert_member(p_thread_id,v_user) then raise exception 'Thread unavailable'; end if;
 insert into public.dm_typing_status(thread_id,user_id,is_typing,typing_label,updated_at) values(p_thread_id,v_user,coalesce(p_is_typing,false),'rolling smoke...',now())
 on conflict(thread_id,user_id) do update set is_typing=excluded.is_typing,typing_label=excluded.typing_label,updated_at=now();
end $$;

create or replace function public.rb_dm_start_call(p_thread_id uuid,p_call_type text) returns jsonb
language plpgsql security definer set search_path=public as $$
declare v_user uuid:=auth.uid(); v_type text:=lower(trim(coalesce(p_call_type,'audio'))); v_call uuid; v_room text;
begin
 if not public.rb_dm_assert_member(p_thread_id,v_user) then raise exception 'Thread unavailable'; end if;
 if v_type not in ('audio','video') then raise exception 'Unsupported call type'; end if;
 v_room:='rich-call-'||left(replace(gen_random_uuid()::text,'-',''),16);
 insert into public.dm_call_sessions(thread_id,started_by,call_type,call_status,livekit_room_name,call_theme,visual_style,metadata)
 values(p_thread_id,v_user,v_type,'ringing',v_room,'Rich Call','smoke-cloud',jsonb_build_object('source','rich-dm-rpc')) returning id into v_call;
 insert into public.dm_call_participants(call_id,user_id,role,status,audio_enabled,video_enabled,joined_at,metadata)
 select v_call,m.user_id,case when m.user_id=v_user then 'host' else 'participant' end,case when m.user_id=v_user then 'joined' else 'invited' end,true,v_type='video',case when m.user_id=v_user then now() else null end,jsonb_build_object('source','rich-dm-rpc')
 from public.dm_thread_members m where m.thread_id=p_thread_id and m.status='active';
 return jsonb_build_object('call_id',v_call,'room_name',v_room,'call_type',v_type);
end $$;

grant execute on function public.rb_dm_threads_snapshot(integer),public.rb_dm_thread_snapshot(uuid,integer),public.rb_dm_send_message(uuid,text,uuid),public.rb_dm_mark_thread_read(uuid),public.rb_dm_toggle_reaction(uuid,text),public.rb_dm_set_typing(uuid,boolean),public.rb_dm_start_call(uuid,text) to authenticated;