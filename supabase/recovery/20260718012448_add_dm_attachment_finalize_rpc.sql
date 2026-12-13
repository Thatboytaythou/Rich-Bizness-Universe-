create or replace function public.rb_dm_finalize_attachment(p_thread_id uuid,p_file_url text,p_file_name text,p_mime_type text,p_file_size bigint,p_storage_path text) returns uuid
language plpgsql security definer set search_path=public as $$
declare v_user uuid:=auth.uid(); v_profile public.profiles%rowtype; v_id uuid; v_type text; v_name text:=left(coalesce(nullif(trim(p_file_name),''),'attachment'),255); v_url text:=trim(coalesce(p_file_url,''));
begin
 if not public.rb_dm_assert_member(p_thread_id,v_user) then raise exception 'Thread unavailable'; end if;
 if v_url='' or v_url !~ '^https?://' then raise exception 'Attachment URL required'; end if;
 if coalesce(p_file_size,0)<=0 or p_file_size>26214400 then raise exception 'Attachment must be 25 MB or smaller'; end if;
 v_type:=case when coalesce(p_mime_type,'') like 'image/%' then 'image' when coalesce(p_mime_type,'') like 'video/%' then 'video' when coalesce(p_mime_type,'') like 'audio/%' then 'audio' else 'file' end;
 select * into v_profile from public.profiles where id=v_user;
 insert into public.dm_messages(thread_id,sender_id,username,display_name,body,media_url,media_type,message_type,bubble_style,effect_style,metadata)
 values(p_thread_id,v_user,v_profile.username,v_profile.display_name,v_name,v_url,left(coalesce(p_mime_type,''),150),v_type,'smoke-cloud','smoke-trail',jsonb_build_object('source','rich-dm-attachment-rpc')) returning id into v_id;
 insert into public.dm_message_attachments(message_id,user_id,file_url,file_name,file_type,mime_type,file_size,metadata)
 values(v_id,v_user,v_url,v_name,v_type,left(coalesce(p_mime_type,''),150),p_file_size,jsonb_build_object('storage_bucket','general-uploads','storage_path',left(coalesce(p_storage_path,''),500)));
 update public.dm_threads set last_message='📎 '||v_name,last_message_at=now(),last_message_user_id=v_user,updated_at=now() where id=p_thread_id;
 return v_id;
end $$;
grant execute on function public.rb_dm_finalize_attachment(uuid,text,text,text,bigint,text) to authenticated;