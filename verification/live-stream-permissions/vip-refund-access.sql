-- Function definitions only. Require both reviewed predecessors before replacing either.
begin;
do $guard$
begin
  if (select md5(prosrc) from pg_proc where oid='public.rb_live_can_access(uuid,uuid)'::regprocedure
      and prosecdef and provolatile='s') is distinct from '75bc0d95175c122ffdc8588bbe32fba3'
    or (select md5(prosrc) from pg_proc where oid='public.rb_live_action(text,uuid,jsonb)'::regprocedure
      and prosecdef and provolatile='v') is distinct from '78fbde088fe44973545884af825eff36' then
    raise exception 'Live access functions changed. Review the current definitions before applying.';
  end if;
end
$guard$;
CREATE OR REPLACE FUNCTION public.rb_live_can_access(p_stream_id uuid, p_user_id uuid DEFAULT auth.uid())
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'extensions', 'auth', 'storage', 'pg_temp'
AS $function$
declare
  v_caller uuid := auth.uid();
  v_user uuid := coalesce(p_user_id, v_caller);
begin
  if v_caller is null then
    return false;
  end if;

  if v_user is distinct from v_caller and not public.rb_is_admin(1) then
    return false;
  end if;

  -- A membership row is not a paid receipt or an invite.
  if exists (select 1 from public.live_stream_bans b
             where b.stream_id=p_stream_id and b.banned_user_id=v_user
               and (b.expires_at is null or b.expires_at>now())) then
    return false;
  end if;
  return exists (
    select 1 from public.live_streams s
    where s.id=p_stream_id
      and (
        s.creator_id=v_user
        or coalesce(s.access_type,'free') in ('free','public')
        or (
          s.access_type in ('vip','subscriber','private')
          and exists (select 1 from public.vip_live_access a
                      where a.stream_id=s.id and a.user_id=v_user
                        and a.access_status='active'
                        and (a.expires_at is null or a.expires_at>now())
                        and (
                          a.access_source in ('gift','admin','creator','subscriber')
                          or (a.access_source='purchase' and exists (
                            select 1 from public.live_stream_purchases p
                            where p.id::text=a.metadata->>'purchase_id'
                              and p.stream_id=s.id and p.user_id=v_user
                              and p.status='paid' and p.purchased_at is not null
                              and p.stripe_payment_intent_id ~ '^pi_[A-Za-z0-9]+$'
                              and coalesce(p.refunded_amount_cents,0)=0
                              and not exists (select 1 from public.rb_stripe_refund_review rr
                                where rr.payment_intent_id=p.stripe_payment_intent_id
                                  and coalesce(rr.refunded_cents,0)>0)
                          ))
                        ))
        )
        or (
          s.access_type='paid'
          and exists (
            select 1 from public.live_stream_purchases p
            where p.stream_id=s.id and p.user_id=v_user
              and p.status='paid' and p.purchased_at is not null
              and p.stripe_payment_intent_id ~ '^pi_[A-Za-z0-9]+$'
              and coalesce(p.refunded_amount_cents,0)=0
              and not exists (
                select 1 from public.rb_stripe_refund_review rr
                where rr.payment_intent_id=p.stripe_payment_intent_id
                  and coalesce(rr.refunded_cents,0)>0
              )
          )
        )
      )
  );
end;
$function$;

CREATE OR REPLACE FUNCTION public.rb_live_action(p_action text, p_stream_id uuid, p_payload jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions', 'auth', 'storage', 'pg_temp'
AS $function$
declare
  v_user uuid:=auth.uid();
  v_profile public.profiles%rowtype;
  v_stream public.live_streams%rowtype;
  v_active boolean;
  v_message text;
  v_reaction text;
  v_count integer;
  v_session_id uuid;
  v_amount integer;
  v_chat_id uuid;
  v_reference_id uuid;
  v_purchase public.live_stream_purchases%rowtype;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  select * into v_profile from public.profiles where id=v_user;
  select * into v_stream from public.live_streams where id=p_stream_id for update;
  if not found then raise exception 'Live room unavailable'; end if;

  if p_action='join' then
    if v_stream.status<>'live' or coalesce(v_stream.last_activity_at,v_stream.updated_at,v_stream.started_at)<now()-interval '10 minutes' then raise exception 'That Bizness Party is not live right now.'; end if;
    if exists(select 1 from public.live_stream_bans where stream_id=p_stream_id and banned_user_id=v_user and (expires_at is null or expires_at>now())) then raise exception 'You cannot pop in this room.'; end if;
    if not public.rb_live_can_access(p_stream_id,v_user) then
      raise exception 'You do not have access to this live room.';
    end if;
    update public.live_stream_members set role='viewer',status='active',joined_at=coalesce(joined_at,now()),left_at=null,metadata=coalesce(metadata,'{}'::jsonb)||jsonb_build_object('display_name',v_profile.display_name,'username',v_profile.username),updated_at=now() where stream_id=p_stream_id and user_id=v_user;
    if not found then insert into public.live_stream_members(stream_id,user_id,role,status,joined_at,left_at,metadata) values(p_stream_id,v_user,'viewer','active',now(),null,jsonb_build_object('display_name',v_profile.display_name,'username',v_profile.username)); end if;
    select id into v_session_id from public.live_view_sessions where stream_id=p_stream_id and user_id=v_user and left_at is null order by joined_at desc limit 1;
    if v_session_id is null then insert into public.live_view_sessions(stream_id,user_id,username,display_name,joined_at,device_info,metadata) values(p_stream_id,v_user,v_profile.username,v_profile.display_name,now(),coalesce(p_payload->'device_info','{}'::jsonb),jsonb_build_object('source','live-action')); end if;
    select count(*)::integer into v_count from public.live_stream_members where stream_id=p_stream_id and status='active';
    update public.live_streams set viewer_count=v_count,peak_viewers=greatest(coalesce(peak_viewers,0),v_count),updated_at=now() where id=p_stream_id;
    insert into public.live_member_activity(stream_id,user_id,activity_type,metadata) values(p_stream_id,v_user,'join',coalesce(p_payload,'{}'::jsonb));
    return jsonb_build_object('ok',true,'viewer_count',v_count);
  elsif p_action='leave' then
    update public.live_stream_members set status='left',left_at=coalesce(left_at,now()),updated_at=now() where stream_id=p_stream_id and user_id=v_user and status='active';
    update public.live_view_sessions set left_at=coalesce(left_at,now()),watch_seconds=greatest(coalesce(watch_seconds,0),extract(epoch from (now()-joined_at))::integer) where stream_id=p_stream_id and user_id=v_user and left_at is null;
    select count(*)::integer into v_count from public.live_stream_members where stream_id=p_stream_id and status='active';
    update public.live_streams set viewer_count=v_count,updated_at=now() where id=p_stream_id;
    insert into public.live_member_activity(stream_id,user_id,activity_type,metadata) values(p_stream_id,v_user,'leave',coalesce(p_payload,'{}'::jsonb));
    return jsonb_build_object('ok',true,'viewer_count',v_count);
  elsif p_action='heartbeat' then
    if v_stream.creator_id<>v_user then raise exception 'Only the host can heartbeat this room'; end if;
    if v_stream.status<>'live' then raise exception 'That live room is not active'; end if;
    update public.live_streams set last_activity_at=now(),updated_at=now(),status_label='WE LIT🔥' where id=p_stream_id;
    return jsonb_build_object('ok',true,'stream_id',p_stream_id,'last_activity_at',now());
  elsif p_action='chat' then
    v_message:=trim(coalesce(p_payload->>'message',''));
    if char_length(v_message) not between 1 and 800 then raise exception 'Message must be 1 to 800 characters'; end if;
    if v_stream.status<>'live' or not coalesce(v_stream.is_chat_enabled,true) then raise exception 'Live chat is unavailable'; end if;
    if not public.rb_live_can_access(p_stream_id,v_user) then raise exception 'Room access required for chat'; end if;
    insert into public.live_chat_messages(stream_id,user_id,username,display_name,message,body,metadata) values(p_stream_id,v_user,v_profile.username,v_profile.display_name,v_message,v_message,jsonb_build_object('source','live-action')) returning id into v_chat_id;
    update public.live_streams set total_chat_messages=(select count(*) from public.live_chat_messages where stream_id=p_stream_id and coalesce(is_deleted,false)=false),updated_at=now() where id=p_stream_id;
    insert into public.live_member_activity(stream_id,user_id,activity_type,metadata) values(p_stream_id,v_user,'chat','{}');
    return jsonb_build_object('ok',true,'message_id',v_chat_id);
  elsif p_action='pin_chat' then
    if v_stream.creator_id<>v_user then raise exception 'Only the host can pin chat'; end if;
    v_chat_id:=(p_payload->>'message_id')::uuid;
    update public.live_chat_messages set is_pinned=false where stream_id=p_stream_id;
    update public.live_chat_messages set is_pinned=true where id=v_chat_id and stream_id=p_stream_id;
    return jsonb_build_object('ok',true,'message_id',v_chat_id);
  elsif p_action='reaction' then
    if v_stream.status<>'live' then raise exception 'Live room unavailable'; end if;
    if not public.rb_live_can_access(p_stream_id,v_user) then raise exception 'Room access required for reactions'; end if;
    v_reaction:=left(coalesce(nullif(p_payload->>'reaction',''),'💨'),16);
    insert into public.live_reactions(stream_id,user_id,reaction,metadata) values(p_stream_id,v_user,v_reaction,jsonb_build_object('source','live-action'));
    update public.live_streams set total_reactions=(select count(*) from public.live_reactions where stream_id=p_stream_id),updated_at=now() where id=p_stream_id;
    insert into public.live_member_activity(stream_id,user_id,activity_type,metadata) values(p_stream_id,v_user,'reaction',jsonb_build_object('reaction',v_reaction));
    return jsonb_build_object('ok',true);
  elsif p_action='tip' then
    if v_stream.creator_id=v_user then raise exception 'You cannot tip your own live room'; end if;
    if v_stream.status<>'live' then raise exception 'Live room unavailable'; end if;
    v_amount:=greatest(100,least(coalesce((p_payload->>'amount_cents')::integer,0),100000));
    insert into public.live_tips(stream_id,from_user_id,to_user_id,username,display_name,amount_cents,currency,status,message,metadata)
    values(p_stream_id,v_user,v_stream.creator_id,v_profile.username,v_profile.display_name,v_amount,'usd','pending',nullif(left(trim(coalesce(p_payload->>'message','')),280),''),jsonb_build_object('source','live-action','payment_required',true))
    returning id into v_reference_id;
    return jsonb_build_object('ok',true,'requires_payment',true,'kind','tip','reference_id',v_reference_id,'amount_cents',v_amount,'currency','usd');
  elsif p_action in ('purchase','purchase_access') then
    if v_stream.creator_id=v_user then return jsonb_build_object('ok',true,'already_open',true); end if;
    if v_stream.access_type='private' then raise exception 'Private rooms require an invite.'; end if;
    if coalesce(v_stream.access_type,'free') in ('free','public') then return jsonb_build_object('ok',true,'already_open',true); end if;
    if v_stream.access_type not in ('paid','vip') then raise exception 'This room requires an invitation or subscription.'; end if;
    if v_stream.access_type in ('vip','paid') and public.rb_live_can_access(p_stream_id,v_user) then return jsonb_build_object('ok',true,'already_open',true); end if;
    if v_stream.status is distinct from 'live' or v_stream.currency is distinct from 'usd'
       or coalesce(v_stream.price_cents,0) not between 100 and 10000000 then
      raise exception 'Room checkout is unavailable. No new payment was started.';
    end if;
    if exists (select 1 from public.live_stream_bans where stream_id=p_stream_id
               and banned_user_id=v_user and (expires_at is null or expires_at>now())) then
      raise exception 'Room access unavailable.';
    end if;
    v_amount:=v_stream.price_cents;
    if p_payload ? 'quoted_cents' and p_payload->'quoted_cents' is distinct from to_jsonb(v_amount) then
      raise exception 'The room price changed. Refresh before checking out.';
    end if;
    -- Production enforces one row per stream and member, including refunded rows.
    -- The stream lock above serializes requests. Keep every prior receipt intact.
    select * into v_purchase from public.live_stream_purchases
      where stream_id=p_stream_id and user_id=v_user for update;
    if found then
      if v_purchase.status is distinct from 'pending'
         or v_purchase.stripe_payment_intent_id is not null
         or v_purchase.purchased_at is not null or v_purchase.refunded_at is not null
         or coalesce(v_purchase.refunded_amount_cents,0)<>0 then
        raise exception 'An earlier payment needs review. No new checkout was started.';
      end if;
      if v_purchase.amount_cents is distinct from v_amount or v_purchase.currency is distinct from 'usd'
         or v_purchase.metadata->>'access_type' is distinct from v_stream.access_type then
        raise exception 'The room changed since your earlier checkout. No new payment was started.';
      end if;
      v_reference_id:=v_purchase.id;
    else
      insert into public.live_stream_purchases(stream_id,user_id,amount_cents,currency,status,metadata)
      values(p_stream_id,v_user,v_amount,'usd','pending',jsonb_build_object('source','live-action','payment_required',true,'access_type',v_stream.access_type))
      returning id into v_reference_id;
    end if;
    return jsonb_build_object('ok',true,'requires_payment',true,'kind','purchase','reference_id',v_reference_id,'amount_cents',v_amount,'currency','usd');
  elsif p_action='toggle_alert' then
    select exists(select 1 from public.live_alert_subscriptions where user_id=v_user and creator_id=v_stream.creator_id and coalesce(is_active,true)) into v_active;
    if v_active then update public.live_alert_subscriptions set is_active=false where user_id=v_user and creator_id=v_stream.creator_id; v_active:=false;
    else insert into public.live_alert_subscriptions(user_id,creator_id,stream_id,alert_level,is_active) values(v_user,v_stream.creator_id,p_stream_id,'all',true) on conflict (user_id,creator_id) where creator_id is not null do update set stream_id=excluded.stream_id,alert_level='all',is_active=true; v_active:=true; end if;
    return jsonb_build_object('ok',true,'active',v_active);
  elsif p_action='share' then
    insert into public.live_member_activity(stream_id,user_id,activity_type,metadata) values(p_stream_id,v_user,'share',coalesce(p_payload,'{}'::jsonb));
    return jsonb_build_object('ok',true);
  else
    raise exception 'Unsupported live action';
  end if;
end;
$function$;
revoke execute on function public.rb_live_can_access(uuid,uuid) from public,anon,authenticated;
revoke execute on function public.rb_live_action(text,uuid,jsonb) from public,anon;
grant execute on function public.rb_live_action(text,uuid,jsonb) to authenticated;
commit;
