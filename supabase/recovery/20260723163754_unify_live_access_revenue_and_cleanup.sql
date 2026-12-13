create unique index if not exists live_stream_purchases_stream_user_paid_uidx
on public.live_stream_purchases(stream_id,user_id)
where status='paid';

create unique index if not exists vip_live_access_stream_user_active_uidx
on public.vip_live_access(stream_id,user_id)
where access_status='active';

create or replace function public.rb_live_can_access(p_stream_id uuid, p_user_id uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path='public'
as $$
select exists(
  select 1
  from public.live_streams s
  where s.id=p_stream_id
    and (
      s.creator_id=p_user_id
      or s.access_type='free'
      or exists(
        select 1 from public.live_stream_members m
        where m.stream_id=s.id and m.user_id=p_user_id and m.status in ('active','invited')
      )
      or (
        s.access_type in ('vip','subscriber','private')
        and exists(
          select 1 from public.vip_live_access a
          where a.stream_id=s.id and a.user_id=p_user_id
            and a.access_status='active'
            and (a.expires_at is null or a.expires_at>now())
        )
      )
      or (
        s.access_type='paid'
        and exists(
          select 1 from public.live_stream_purchases p
          where p.stream_id=s.id and p.user_id=p_user_id and p.status='paid'
        )
      )
    )
);
$$;

revoke all on function public.rb_live_can_access(uuid,uuid) from public;
grant execute on function public.rb_live_can_access(uuid,uuid) to authenticated, service_role;

create or replace function public.rb_settle_live_payment(
  p_kind text,
  p_reference_id uuid,
  p_payment_intent_id text,
  p_checkout_session_id text default null,
  p_amount_cents integer default null,
  p_metadata jsonb default '{}'::jsonb
) returns jsonb
language plpgsql
security definer
set search_path='public'
as $$
declare
  v_purchase public.live_stream_purchases%rowtype;
  v_tip public.live_tips%rowtype;
  v_stream public.live_streams%rowtype;
  v_fee integer;
  v_creator integer;
begin
  if auth.role()<>'service_role' then raise exception 'service_role_required'; end if;
  if p_payment_intent_id is null or trim(p_payment_intent_id)='' then raise exception 'payment_intent_required'; end if;

  if p_kind='purchase' then
    select * into v_purchase from public.live_stream_purchases where id=p_reference_id for update;
    if not found then raise exception 'purchase_not_found'; end if;
    if v_purchase.status='paid' then return jsonb_build_object('ok',true,'idempotent',true,'purchase_id',v_purchase.id); end if;
    select * into v_stream from public.live_streams where id=v_purchase.stream_id for update;
    if not found then raise exception 'stream_not_found'; end if;
    v_fee:=coalesce(v_purchase.platform_fee_cents,round(coalesce(p_amount_cents,v_purchase.amount_cents)*0.15)::integer);
    v_creator:=coalesce(v_purchase.creator_amount_cents,coalesce(p_amount_cents,v_purchase.amount_cents)-v_fee);
    update public.live_stream_purchases set
      status='paid', stripe_payment_intent_id=p_payment_intent_id,
      stripe_checkout_session_id=coalesce(p_checkout_session_id,stripe_checkout_session_id),
      amount_cents=coalesce(p_amount_cents,amount_cents), platform_fee_cents=v_fee,
      creator_amount_cents=v_creator, purchased_at=coalesce(purchased_at,now()),
      metadata=coalesce(metadata,'{}'::jsonb)||coalesce(p_metadata,'{}'::jsonb), updated_at=now()
    where id=v_purchase.id;
    insert into public.vip_live_access(stream_id,user_id,access_source,access_status,metadata)
    values(v_purchase.stream_id,v_purchase.user_id,'purchase','active',jsonb_build_object('purchase_id',v_purchase.id))
    on conflict (stream_id,user_id) where access_status='active'
    do update set access_source='purchase',updated_at=now(),metadata=coalesce(public.vip_live_access.metadata,'{}'::jsonb)||excluded.metadata;
    update public.live_streams set
      total_revenue_cents=coalesce(total_revenue_cents,0)+coalesce(p_amount_cents,v_purchase.amount_cents),
      platform_fee_cents=coalesce(platform_fee_cents,0)+v_fee,
      creator_amount_cents=coalesce(creator_amount_cents,0)+v_creator,
      updated_at=now()
    where id=v_purchase.stream_id;
    insert into public.creator_available_balances(artist_user_id,earned_cents,pending_cents,available_cents,currency)
    values(v_stream.creator_id,v_creator,v_creator,0,coalesce(v_purchase.currency,'usd'))
    on conflict (artist_user_id) do update set
      earned_cents=coalesce(public.creator_available_balances.earned_cents,0)+v_creator,
      pending_cents=coalesce(public.creator_available_balances.pending_cents,0)+v_creator,
      updated_at=now();
    return jsonb_build_object('ok',true,'idempotent',false,'purchase_id',v_purchase.id,'creator_amount_cents',v_creator);

  elsif p_kind='tip' then
    select * into v_tip from public.live_tips where id=p_reference_id for update;
    if not found then raise exception 'tip_not_found'; end if;
    if v_tip.status='paid' then return jsonb_build_object('ok',true,'idempotent',true,'tip_id',v_tip.id); end if;
    select * into v_stream from public.live_streams where id=v_tip.stream_id for update;
    if not found then raise exception 'stream_not_found'; end if;
    v_fee:=coalesce(v_tip.platform_fee_cents,round(coalesce(p_amount_cents,v_tip.amount_cents)*0.15)::integer);
    v_creator:=coalesce(v_tip.creator_amount_cents,coalesce(p_amount_cents,v_tip.amount_cents)-v_fee);
    update public.live_tips set
      status='paid',stripe_payment_intent_id=p_payment_intent_id,
      stripe_checkout_session_id=coalesce(p_checkout_session_id,stripe_checkout_session_id),
      amount_cents=coalesce(p_amount_cents,amount_cents),platform_fee_cents=v_fee,
      creator_amount_cents=v_creator,paid_at=coalesce(paid_at,now()),
      metadata=coalesce(metadata,'{}'::jsonb)||coalesce(p_metadata,'{}'::jsonb)
    where id=v_tip.id;
    update public.live_streams set
      total_revenue_cents=coalesce(total_revenue_cents,0)+coalesce(p_amount_cents,v_tip.amount_cents),
      platform_fee_cents=coalesce(platform_fee_cents,0)+v_fee,
      creator_amount_cents=coalesce(creator_amount_cents,0)+v_creator,
      last_activity_at=now(),updated_at=now()
    where id=v_tip.stream_id;
    insert into public.creator_available_balances(artist_user_id,earned_cents,pending_cents,available_cents,currency)
    values(v_stream.creator_id,v_creator,v_creator,0,coalesce(v_tip.currency,'usd'))
    on conflict (artist_user_id) do update set
      earned_cents=coalesce(public.creator_available_balances.earned_cents,0)+v_creator,
      pending_cents=coalesce(public.creator_available_balances.pending_cents,0)+v_creator,
      updated_at=now();
    insert into public.rich_notifications(user_id,actor_id,type,title,body,target_table,target_type,target_id,target_url,emoji,priority,metadata)
    values(v_stream.creator_id,v_tip.from_user_id,'live_tip','NEW LIVE TIP',coalesce(v_tip.message,'Somebody showed love in your live.'),'live_streams','live',v_stream.id,'/live.html?stream='||v_stream.id,'💸','high',jsonb_build_object('tip_id',v_tip.id,'amount_cents',coalesce(p_amount_cents,v_tip.amount_cents)));
    return jsonb_build_object('ok',true,'idempotent',false,'tip_id',v_tip.id,'creator_amount_cents',v_creator);
  else
    raise exception 'unsupported_payment_kind';
  end if;
end;
$$;

revoke all on function public.rb_settle_live_payment(text,uuid,text,text,integer,jsonb) from public,anon,authenticated;
grant execute on function public.rb_settle_live_payment(text,uuid,text,text,integer,jsonb) to service_role;

create or replace function public.rb_end_live_stream(p_stream_id uuid)
returns jsonb
language plpgsql
security definer
set search_path='public'
as $$
declare
  v_uid uuid:=auth.uid();
  v_stream public.live_streams%rowtype;
begin
  if v_uid is null then raise exception 'Tap in first.' using errcode='28000'; end if;
  update public.live_streams set
    status='ended',status_label='PARTY’S OVER',ended_at=coalesce(ended_at,now()),
    last_activity_at=now(),viewer_count=0,updated_at=now()
  where id=p_stream_id and creator_id=v_uid and status in ('live','ready','scheduled','upcoming','draft')
  returning * into v_stream;
  if not found then raise exception 'That live room is not yours or it already ended.'; end if;
  update public.live_stream_members set status='left',left_at=coalesce(left_at,now()),updated_at=now()
  where stream_id=p_stream_id and status='active';
  update public.live_view_sessions set
    left_at=coalesce(left_at,now()),
    watch_seconds=greatest(coalesce(watch_seconds,0),extract(epoch from (coalesce(left_at,now())-joined_at))::integer)
  where stream_id=p_stream_id and left_at is null;
  insert into public.live_member_activity(stream_id,user_id,activity_type,metadata)
  values(p_stream_id,v_uid,'end',jsonb_build_object('viewer_count',v_stream.viewer_count,'peak_viewers',v_stream.peak_viewers));
  update public.profiles set online_status='online',updated_at=now() where id=v_uid;
  return jsonb_build_object('ok',true,'message','PARTY’S OVER — replay gettin’ right.','stream',to_jsonb(v_stream));
end;
$$;

grant execute on function public.rb_end_live_stream(uuid) to authenticated;