-- Isolated proposal, not approved for production application.
begin;
create schema if not exists rb_color_clash;
revoke all on schema rb_color_clash from public, anon, authenticated;
create table if not exists rb_color_clash.matches (
  code text primary key check (code ~ '^[A-F0-9]{8}$'),
  owner_id uuid not null,
  guest_id uuid check (guest_id is null or guest_id<>owner_id),
  expires_at timestamptz not null default (statement_timestamp()+interval '12 hours'),
  revision integer not null default 0,
  phase text not null default 'waiting' check (phase in ('waiting','play','complete')),
  round_no integer not null default 0,
  hands jsonb not null default '[[],[]]',
  pile integer[] not null default '{}',
  discard integer[] not null default '{}',
  top integer,
  color integer check (color between 0 and 3),
  turn integer not null default 0 check (turn between 0 and 1),
  winner integer check (winner between 0 and 1),
  last_action text,
  last_seat integer,
  last_count integer not null default 0
);
create index if not exists rb_color_clash_owner_expiry_idx on rb_color_clash.matches(owner_id,expires_at desc);
alter table rb_color_clash.matches enable row level security;
revoke all on rb_color_clash.matches from public, anon, authenticated;

-- A card ID identifies one physical card. The wild's declared color is a property
-- of the current turn, not a mutation of the card itself when it is shuffled back.
create or replace function rb_color_clash.kind(c integer) returns text language sql immutable set search_path=pg_catalog as $$
 select case when c>=104 then 'draw4' when c>=100 then 'wild' when c%25<19 then 'num'
 when c%25<21 then 'skip' when c%25<23 then 'reverse' else 'draw2' end
$$;
create or replace function rb_color_clash.legal(t rb_color_clash.matches, seat integer)
returns jsonb language sql immutable set search_path=pg_catalog as $$
 select coalesce(jsonb_agg(card order by card),'[]'::jsonb)
 from (select v::integer card from jsonb_array_elements_text(t.hands->seat) d(v)) h
 where t.top is not null and (card>=100 or card/25=t.color
   or (rb_color_clash.kind(card)=rb_color_clash.kind(t.top)
     and (rb_color_clash.kind(card)<>'num' or ((card%25+1)/2)=((t.top%25+1)/2))))
$$;

create or replace function rb_color_clash.deal(t rb_color_clash.matches)
returns rb_color_clash.matches language plpgsql volatile set search_path=pg_catalog as $$
declare d integer[]; first integer;
begin
 select array_agg(card order by random()) into d from generate_series(0,107) a(card);
 t.round_no:=t.round_no+1;t.phase:='play';
 t.hands:=jsonb_build_array(to_jsonb(d[1:7]),to_jsonb(d[8:14]));
 select card into first from unnest(d[15:108]) a(card) where rb_color_clash.kind(card)='num' limit 1;
 t.pile:=array_remove(d[15:108],first);
 t.top:=first;t.color:=first/25;t.discard:='{}';t.turn:=(t.round_no-1)%2;
 t.winner:=null;t.last_action:=null;t.last_seat:=null;t.last_count:=0;
 return t;
end $$;
create or replace function rb_color_clash.draw(t rb_color_clash.matches, seat integer, amount integer)
returns rb_color_clash.matches language plpgsql volatile set search_path=pg_catalog as $$
declare picked integer;
begin
 t.last_count:=0;
 for i in 1..amount loop
  if cardinality(t.pile)=0 and cardinality(t.discard)>0 then
    select array_agg(card order by random()) into t.pile from unnest(t.discard) a(card);
    t.discard:='{}';
  end if;
  if cardinality(t.pile)=0 then exit;end if;
  picked:=t.pile[cardinality(t.pile)];
  t.pile:=t.pile[1:cardinality(t.pile)-1];
  t.hands:=jsonb_set(t.hands,array[seat::text],(t.hands->seat)||jsonb_build_array(picked));
  t.last_count:=t.last_count+1;
 end loop;
 return t;
end $$;

create or replace function rb_color_clash.project(t rb_color_clash.matches, seat integer)
returns jsonb language sql stable set search_path=pg_catalog as $$
 select jsonb_build_object('code',t.code,'revision',t.revision,'phase',t.phase,'roundNo',t.round_no,
  'you',seat,'waitingForFriend',t.guest_id is null,'hand',t.hands->seat,
  'counts',jsonb_build_array(jsonb_array_length(t.hands->0),jsonb_array_length(t.hands->1)),
  'legal',case when t.phase='play' and t.turn=seat then rb_color_clash.legal(t,seat) else '[]'::jsonb end,
  'top',t.top,'color',t.color,'turn',t.turn,'winner',t.winner,
  'lastAction',t.last_action,'lastSeat',t.last_seat,'lastCount',t.last_count)
$$;
revoke all on all functions in schema rb_color_clash from public, anon, authenticated;

create or replace function public.rb_color_clash_invite_v1(p_action text,p_code text default null,
 p_card integer default null,p_color integer default null,p_revision integer default null)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare t rb_color_clash.matches; uid uuid:=auth.uid(); seat integer; kind text;
  code_arg text:=upper(trim(coalesce(p_code,'')));
begin
 if uid is null then raise exception 'Sign in for an invite match' using errcode='42501';end if;
 if p_action='ready' then return jsonb_build_object('ready',true);end if;
 if p_action='create' then
   perform pg_advisory_xact_lock(hashtextextended(uid::text,4732));
   select * into t from rb_color_clash.matches where owner_id=uid and expires_at>statement_timestamp()
    order by expires_at desc limit 1;
   if not found then
     insert into rb_color_clash.matches(code,owner_id) values(upper(left(replace(gen_random_uuid()::text,'-',''),8)),uid) returning * into t;
   end if;
   return rb_color_clash.project(t,0);
 end if;
 if code_arg !~ '^[A-F0-9]{8}$' or p_action is null or p_action not in ('join','read','draw','play','next') then
   return jsonb_build_object('error','Match unavailable');
 end if;
 if p_action='read' then
   select * into t from rb_color_clash.matches where code=code_arg and expires_at>statement_timestamp();
 else
   select * into t from rb_color_clash.matches where code=code_arg and expires_at>statement_timestamp() for update;
 end if;
 if not found then return jsonb_build_object('error','Match unavailable');end if;
 if t.owner_id=uid then seat:=0;elsif t.guest_id=uid then seat:=1;end if;
 if p_action='join' and seat is null and t.guest_id is null and t.phase='waiting' then
   t.guest_id:=uid;seat:=1;t:=rb_color_clash.deal(t);
 elsif seat is null then return jsonb_build_object('error','Match unavailable');
 elsif p_action in ('read','join') then return rb_color_clash.project(t,seat);
 elsif p_revision is distinct from t.revision then
   return rb_color_clash.project(t,seat)||jsonb_build_object('notice','Match updated. Try again.');
 elsif p_action='next' then
   if seat<>0 or t.phase<>'complete' then
     return rb_color_clash.project(t,seat)||jsonb_build_object('notice','The host can start another round after this one.');
   end if;
   t:=rb_color_clash.deal(t);
 elsif t.phase<>'play' or t.turn<>seat then
   return rb_color_clash.project(t,seat)||jsonb_build_object('notice','Wait for your turn.');
 elsif p_action='draw' then
   t:=rb_color_clash.draw(t,seat,1);
   t.turn:=1-seat;t.last_seat:=seat;t.last_action:='draw';
   if t.last_count=0 and rb_color_clash.legal(t,0)='[]'::jsonb and rb_color_clash.legal(t,1)='[]'::jsonb then
     t.phase:='complete';t.winner:=null;
   end if;
 elsif p_action='play' then
   if p_card is null or not rb_color_clash.legal(t,seat)@>jsonb_build_array(p_card) then
     return rb_color_clash.project(t,seat)||jsonb_build_object('notice','That card cannot be played.');
   end if;
   if p_card>=100 and (p_color is null or p_color not between 0 and 3) then
     return rb_color_clash.project(t,seat)||jsonb_build_object('notice','Choose a color for the wild card.');
   end if;
   kind:=rb_color_clash.kind(p_card);
   t.hands:=jsonb_set(t.hands,array[seat::text],(select coalesce(jsonb_agg(v::integer),'[]'::jsonb)
     from jsonb_array_elements_text(t.hands->seat) a(v) where v::integer<>p_card));
   t.discard:=array_append(t.discard,t.top);t.top:=p_card;
   t.color:=case when p_card>=100 then p_color else p_card/25 end;
   t.last_seat:=seat;t.last_action:=kind;t.last_count:=0;
   if kind in ('draw2','draw4') then
     t:=rb_color_clash.draw(t,1-seat,case when kind='draw2' then 2 else 4 end);
   end if;
   -- In head-to-head play Reverse and Skip both skip the other seat.
   -- Draw penalties are applied immediately (no stacking).
   t.turn:=case when kind in ('reverse','skip','draw2','draw4') then seat else 1-seat end;
   if jsonb_array_length(t.hands->seat)=0 then t.phase:='complete';t.winner:=seat;end if;
 end if;
 t.revision:=t.revision+1;
 update rb_color_clash.matches set guest_id=t.guest_id,revision=t.revision,phase=t.phase,
  round_no=t.round_no,hands=t.hands,pile=t.pile,discard=t.discard,top=t.top,color=t.color,
  turn=t.turn,winner=t.winner,last_action=t.last_action,last_seat=t.last_seat,last_count=t.last_count
 where code=t.code;
 return rb_color_clash.project(t,seat);
end $$;
revoke all on function public.rb_color_clash_invite_v1(text,text,integer,integer,integer) from public, anon, authenticated;
grant execute on function public.rb_color_clash_invite_v1(text,text,integer,integer,integer) to authenticated;
commit;
