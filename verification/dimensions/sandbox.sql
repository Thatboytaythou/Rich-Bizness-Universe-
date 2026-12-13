-- Disposable databases only. No migration or production grant.
-- Run in a transaction after SET LOCAL rb.dimension_sandbox = 'isolated'.
do $$ begin
  if current_setting('rb.dimension_sandbox',true) is distinct from 'isolated' then
    raise exception 'Isolated Creator Dimensions database required';
  end if;
end $$;

create schema rb_dimension_sandbox;
revoke all on schema rb_dimension_sandbox from public,anon,authenticated;
grant usage on schema rb_dimension_sandbox to service_role;

create table rb_dimension_sandbox.orders (
  id uuid primary key default gen_random_uuid(),
  access_id uuid not null references public.creator_dimension_access(id),
  creator uuid not null, reviewer uuid not null check (creator<>reviewer),
  dimension text not null check(dimension in ('on_the_go','dash_businesses','private_world','movies')),
  amount integer not null check(amount between 1 and 10000000),
  state text not null default 'ready' check(state in ('ready','open','processing','paid','review','closed')),
  session_id text unique, intent text unique,
  reviewed_at timestamptz not null default clock_timestamp(),
  first_attempt timestamptz, paid_at timestamptz
);
create unique index one_current_order on rb_dimension_sandbox.orders(access_id) where state<>'closed';
create table rb_dimension_sandbox.events (
  event_id text primary key, kind text not null, intent text, session_id text,
  recorded_at timestamptz not null default clock_timestamp()
);
create index dimension_intent_events on rb_dimension_sandbox.events(intent);
alter table rb_dimension_sandbox.orders enable row level security;
alter table rb_dimension_sandbox.events enable row level security;
revoke all on all tables in schema rb_dimension_sandbox from public,anon,authenticated;
grant select,insert,update on rb_dimension_sandbox.orders to service_role;
grant select,insert on rb_dimension_sandbox.events to service_role;
create policy service_orders on rb_dimension_sandbox.orders to service_role using (true) with check (true);
create policy service_events on rb_dimension_sandbox.events to service_role using (true) with check (true);

-- Keep the original request RPC and history. An extra tap must not rewrite a
-- pending quote, an approval or a receipt. A denied request can be resubmitted.
create function rb_dimension_sandbox.preserve_request() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
  if old.status in ('active','pending') and new.status=old.status
     and new.metadata->>'requested_at' is distinct from old.metadata->>'requested_at' then
    return old;
  end if;
  if new.status='pending' and old.status<>'pending' and
     (old.payment_reference is not null or old.payment_provider is not null or old.approved_by is not null or old.revoked_at is not null) then
    raise exception 'Prior receipt or access requires review';
  end if;
  return new;
end $$;
create trigger rb_dimension_keep_receipts before update on public.creator_dimension_access
for each row execute function rb_dimension_sandbox.preserve_request();

create function rb_dimension_sandbox.reviewer(uid uuid) returns boolean
language sql stable security invoker set search_path='' as $$
  select exists(select 1 from public.admin_roles r where r.user_id=uid and r.is_active
    and r.can_manage_users and r.can_manage_money and r.role_key<>'support')
$$;
revoke all on all functions in schema rb_dimension_sandbox from public,anon,authenticated;
grant execute on function rb_dimension_sandbox.reviewer(uuid) to service_role;

-- Actor is supplied only by the authenticated API, never by the browser.
create function public.rb_dimension_test_action(p_actor uuid,p_action text,p_input jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
  a public.creator_dimension_access%rowtype;
  o rb_dimension_sandbox.orders%rowtype;
  result jsonb;
  decision boolean;
begin
  if p_actor is null then raise exception 'Sign in required'; end if;
  if p_action in ('queue','approve','deny') then
    if not rb_dimension_sandbox.reviewer(p_actor) then raise exception 'Reviewer required'; end if;
    if p_action='queue' then
      select coalesce(jsonb_agg(t),'[]'::jsonb) into result from (
        select d.id,d.dimension_key,d.fee_cents,d.updated_at,p.username
        from public.creator_dimension_access d
        join public.profiles p on p.id=d.user_id and p.is_creator
        join public.route_access_rules r on r.route_key='dimension_'||d.dimension_key
          and r.is_active and r.gate='paid_admin' and r.required_role='creator'
          and r.entry_cost_cents=d.fee_cents
        where d.status='pending' and d.user_id<>p_actor and d.approved_by is null and d.approved_at is null
          and d.currency='usd' and d.fee_cents>0 and d.payment_reference is null and d.payment_provider is null
          and d.revoked_at is null and d.expires_at is null and d.starts_at is null
        order by d.updated_at,d.id limit 100
      ) t;
      return result;
    end if;
  elsif p_action is null or p_action not in ('prepare','bind') then raise exception 'Bad action'; end if;

  select * into strict a from public.creator_dimension_access where id=(p_input->>'id')::uuid for update;
  if a.status<>'pending' or a.currency<>'usd' or a.fee_cents<=0 or a.payment_provider is not null
     or a.payment_reference is not null or a.revoked_at is not null or a.expires_at is not null or a.starts_at is not null
     or not exists(select 1 from public.profiles where id=a.user_id and is_creator)
     or not exists(select 1 from public.route_access_rules where route_key='dimension_'||a.dimension_key
         and gate='paid_admin' and required_role='creator' and is_active and entry_cost_cents=a.fee_cents)
  then raise exception 'Inactive or changed request'; end if;

  if p_action in ('approve','deny') then
    if a.user_id=p_actor or a.approved_by is not null or a.approved_at is not null
       or a.updated_at is distinct from (p_input->>'version')::timestamptz then raise exception 'Stale or invalid review'; end if;
    decision:=p_action='approve';
    if decision then
      insert into rb_dimension_sandbox.orders(access_id,creator,reviewer,dimension,amount)
        values(a.id,a.user_id,p_actor,a.dimension_key,a.fee_cents) returning * into o;
    end if;
    update public.creator_dimension_access set
      status=case when decision then 'pending' else 'denied' end,
      approved_by=case when decision then p_actor end,approved_at=o.reviewed_at,
      metadata=(coalesce(metadata,'{}')-'dimension_test')||
        case when decision then jsonb_build_object('dimension_test','ready') else '{}'::jsonb end,
      updated_at=clock_timestamp() where id=a.id;
    insert into public.admin_audit_logs(admin_id,action,target_table,target_id,severity,metadata)
      values(p_actor,'dimension_test_'||p_action,'creator_dimension_access',a.id,'normal',
        jsonb_build_object('dimension',a.dimension_key,'fee_cents',a.fee_cents,'request_version',a.updated_at));
    return jsonb_build_object('ok',true);
  end if;

  if p_actor<>a.user_id or not rb_dimension_sandbox.reviewer(a.approved_by) then
    raise exception 'Approved creator required';
  end if;
  select * into strict o from rb_dimension_sandbox.orders
    where access_id=a.id and creator=p_actor and dimension=a.dimension_key and amount=a.fee_cents
      and reviewer=a.approved_by and reviewed_at=a.approved_at and state in ('ready','open') for update;
  if p_action='bind' then
    if o.id is distinct from (p_input->>'order')::uuid or o.first_attempt is null or
       coalesce(p_input->>'session','') !~ '^cs_test_[A-Za-z0-9]+$' or
       (o.session_id is not null and o.session_id<>p_input->>'session') then raise exception 'Wrong checkout'; end if;
    update rb_dimension_sandbox.orders set session_id=p_input->>'session',state='open' where id=o.id;
    update public.creator_dimension_access set metadata=metadata||'{"dimension_test":"open"}'::jsonb,
      updated_at=clock_timestamp() where id=a.id;
    return jsonb_build_object('ok',true);
  end if;
  if o.session_id is null and o.first_attempt < clock_timestamp()-interval '23 hours' then
    raise exception 'Unconfirmed checkout needs review';
  end if;
  update rb_dimension_sandbox.orders set first_attempt=coalesce(first_attempt,clock_timestamp()) where id=o.id;
  return jsonb_build_object('order',o.id,'dimension',o.dimension,'amount',o.amount,'session',o.session_id);
end $$;
revoke all on function public.rb_dimension_test_action(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.rb_dimension_test_action(uuid,text,jsonb) to service_role;

-- Only the test-mode Stripe signature handler can submit receipt facts.
create function public.rb_dimension_test_receipt(p_event jsonb) returns text
language plpgsql security invoker set search_path='' as $$
declare
  kind text:=p_event->>'kind'; sid text:=p_event->>'session'; pi text:=p_event->>'intent';
  a public.creator_dimension_access%rowtype;
  o rb_dimension_sandbox.orders%rowtype;
  ref uuid;
  held boolean;
  eligible boolean;
begin
  if p_event->'live' is distinct from 'false'::jsonb or coalesce(p_event->>'id','') !~ '^evt_[A-Za-z0-9]+$'
     or kind is null or kind not in ('paid','processing','failed','expired','refund','dispute')
     or (pi is not null and pi !~ '^pi_[A-Za-z0-9]+$')
     or (kind in ('paid','refund','dispute') and pi is null)
  then raise exception 'Invalid test event'; end if;
  if pi is not null then perform pg_advisory_xact_lock(hashtextextended(pi,0)); end if;
  insert into rb_dimension_sandbox.events(event_id,kind,intent,session_id)
    values(p_event->>'id',kind,pi,sid) on conflict do nothing;
  if not found then return 'duplicate'; end if;
  if kind in ('refund','dispute') then
    select access_id into ref from rb_dimension_sandbox.orders where intent=pi;
    if not found then return 'hold'; end if;
  else
    select access_id into strict ref from rb_dimension_sandbox.orders
      where session_id=sid and id=(p_event->>'order')::uuid and dimension=p_event->>'dimension'
        and amount=(p_event->>'amount')::int and p_event->>'currency'='usd';
  end if;

  -- Match checkout lock ordering. Never attach an old event to a newer application.
  select * into strict a from public.creator_dimension_access where id=ref for update;
  select * into strict o from rb_dimension_sandbox.orders where access_id=a.id and
    case when kind in ('refund','dispute') then intent=pi else session_id=sid end for update;
  if o.intent is not null and pi is not null and o.intent<>pi then raise exception 'Receipt mismatch'; end if;
  if o.state in ('closed','review') then return 'ignored'; end if;
  if kind in ('refund','dispute') then
    update rb_dimension_sandbox.orders set state='review' where id=o.id;
    update public.creator_dimension_access set status='revoked',revoked_at=clock_timestamp(),
        metadata=metadata||'{"dimension_test":"review"}'::jsonb, updated_at=clock_timestamp()
      where id=a.id and user_id=o.creator and dimension_key=o.dimension and approved_at=o.reviewed_at
        and ((status='active' and payment_provider='stripe_test' and payment_reference=pi) or status='pending');
    return 'review';
  end if;
  if o.state='paid' then return 'ignored'; end if;
  if kind in ('failed','expired') then
    if o.state='processing' and kind='expired' then return 'ignored'; end if;
    update rb_dimension_sandbox.orders set state='closed' where id=o.id;
    update public.creator_dimension_access set approved_at=null,approved_by=null,
        metadata=metadata||jsonb_build_object('dimension_test',kind),updated_at=clock_timestamp()
      where id=a.id and approved_at=o.reviewed_at and status='pending';
    return 'requeued';
  end if;
  select exists(select 1 from rb_dimension_sandbox.events e where e.intent=pi and e.kind in ('refund','dispute')) into held;
  eligible:=a.user_id=o.creator and a.dimension_key=o.dimension and a.status='pending'
    and a.approved_at=o.reviewed_at and a.approved_by=o.reviewer and a.revoked_at is null
    and a.expires_at is null and a.starts_at is null and a.payment_reference is null and a.payment_provider is null
    and a.fee_cents=o.amount and a.currency='usd' and rb_dimension_sandbox.reviewer(o.reviewer)
    and exists(select 1 from public.profiles where id=a.user_id and is_creator)
    and exists(select 1 from public.route_access_rules where route_key='dimension_'||o.dimension
      and is_active and gate='paid_admin' and required_role='creator' and entry_cost_cents=o.amount);
  if held or eligible is not true then
    update rb_dimension_sandbox.orders set state='review',intent=coalesce(pi,intent) where id=o.id;
    update public.creator_dimension_access set metadata=metadata||'{"dimension_test":"review"}'::jsonb,
      updated_at=clock_timestamp() where id=a.id and status='pending' and approved_at=o.reviewed_at;
    return 'review';
  end if;
  if kind='processing' then
    update rb_dimension_sandbox.orders set state='processing',intent=coalesce(pi,intent) where id=o.id;
    update public.creator_dimension_access set metadata=metadata||'{"dimension_test":"processing"}'::jsonb,
      updated_at=clock_timestamp() where id=a.id;
    return 'processing';
  end if;
  update rb_dimension_sandbox.orders set state='paid',intent=pi,paid_at=clock_timestamp() where id=o.id;
  update public.creator_dimension_access set status='active',starts_at=clock_timestamp(),
    payment_provider='stripe_test',payment_reference=pi,
    metadata=metadata||'{"dimension_test":"paid"}'::jsonb,updated_at=clock_timestamp() where id=a.id;
  return 'activated';
end $$;
revoke all on function public.rb_dimension_test_receipt(jsonb) from public,anon,authenticated;
grant execute on function public.rb_dimension_test_receipt(jsonb) to service_role;
