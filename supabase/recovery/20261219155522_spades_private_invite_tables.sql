-- Candidate only. Apply to a review database before any production decision.
begin;
create schema if not exists rb_spades;
revoke all on schema rb_spades from public, anon, authenticated;
create table if not exists rb_spades.tables (
  code text primary key check (code ~ '^[A-F0-9]{8}$'),
  owner_id uuid not null,
  guest_id uuid check (guest_id is null or guest_id<>owner_id),
  expires_at timestamptz not null default (statement_timestamp()+interval '12 hours'),
  revision integer not null default 0,
  phase text not null default 'waiting' check (phase in ('waiting','bid','play','complete')),
  hand_no integer not null default 0,
  hands jsonb not null default '[[],[],[],[]]',
  bids integer[] not null default array[-1,-1,-1,-1],
  won integer[] not null default array[0,0,0,0],
  score integer[] not null default array[0,0],
  bags integer[] not null default array[0,0],
  turn integer not null default 0 check (turn between 0 and 3),
  broken boolean not null default false,
  trick jsonb not null default '[]',
  last_trick jsonb not null default '[]',
  last_winner integer
);
create index if not exists rb_spades_owner_expiry_idx on rb_spades.tables(owner_id,expires_at desc);
alter table rb_spades.tables enable row level security;
revoke all on rb_spades.tables from public, anon, authenticated;

-- Cards are 0..51, thirteen per suit, with spades last. Public payloads
-- contain only played cards, counts and the caller's own hand.
create or replace function rb_spades.legal(t rb_spades.tables, seat integer)
returns jsonb language sql immutable set search_path=pg_catalog as $$
 with hand as (select card::integer c from jsonb_array_elements_text(t.hands->seat) a(card)),
 yard as (select c, case
   when jsonb_array_length(t.trick)>0 and exists(select 1 from hand where c/13=(t.trick->0->>'card')::integer/13)
     then c/13=(t.trick->0->>'card')::integer/13
   when jsonb_array_length(t.trick)=0 and not t.broken and exists(select 1 from hand where c<39)
     then c<39
   else true end ok from hand)
 select coalesce(jsonb_agg(c order by c) filter(where ok),'[]'::jsonb) from yard
$$;

create or replace function rb_spades.deal(t rb_spades.tables)
returns rb_spades.tables language plpgsql volatile set search_path=pg_catalog as $$
declare deck integer[]; dealt integer[]; s integer; c integer; high integer; sp integer;
begin
 select array_agg(card order by random()) into deck from generate_series(0,51) a(card);
 t.hand_no:=t.hand_no+1;t.phase:='bid';t.hands:='[[],[],[],[]]';t.bids:=array[-1,-1,-1,-1];
 t.won:=array[0,0,0,0]; t.trick:='[]';t.last_trick:='[]';t.last_winner:=null;t.broken:=false;
 t.turn:=t.hand_no%4;
 for s in 0..3 loop
   dealt:=array(select n from unnest(deck[(s*13+1):(s*13+13)]) d(n) order by n);
   t.hands:=jsonb_set(t.hands,array[s::text],to_jsonb(dealt));
   if s>=2 then
     high:=0;sp:=0;
     foreach c in array dealt loop
       if c%13>=10 then high:=high+1;end if;
       if c>=39 then sp:=sp+1;end if;
     end loop;
     t.bids[s+1]:=greatest(1,least(8,round(high*0.75+sp*0.35)::integer));
   end if;
 end loop;
 return t;
end $$;

create or replace function rb_spades.play(t rb_spades.tables, card integer)
returns rb_spades.tables language plpgsql immutable set search_path=pg_catalog as $$
declare s integer; team integer; won integer; contract integer; extra integer; delta integer;
begin
 t.hands:=jsonb_set(t.hands,array[t.turn::text],
  (select coalesce(jsonb_agg(c::integer order by c::integer),'[]'::jsonb)
   from jsonb_array_elements_text(t.hands->t.turn) a(c) where c::integer<>card));
 t.trick:=t.trick||jsonb_build_array(jsonb_build_object('seat',t.turn,'card',card));
 t.broken:=t.broken or card>=39;
 t.turn:=(t.turn+1)%4;
 if jsonb_array_length(t.trick)<>4 then return t;end if;
 select (entry->>'seat')::integer into t.turn from jsonb_array_elements(t.trick) a(entry)
 order by case when (entry->>'card')::integer>=39 then 2
   when (entry->>'card')::integer/13=(t.trick->0->>'card')::integer/13 then 1 else 0 end desc,
   ((entry->>'card')::integer%13) desc limit 1;
 t.won[t.turn+1]:=t.won[t.turn+1]+1;
 t.last_trick:=t.trick;t.last_winner:=t.turn;t.trick:='[]';
 if t.hands<>'[[],[],[],[]]'::jsonb then return t;end if;
 t.phase:='complete';
 for team in 1..2 loop
   won:=t.won[team]+t.won[team+2];contract:=t.bids[team]+t.bids[team+2];delta:=0;
   foreach s in array array[team,team+2] loop
     if t.bids[s]=0 then delta:=delta+case when t.won[s]=0 then 100 else -100 end;end if;
   end loop;
   if won>=contract then
     extra:=won-contract; t.bags[team]:=t.bags[team]+extra;delta:=delta+contract*10+extra;
   else delta:=delta-contract*10;end if;
   if t.bags[team]>=10 then
     delta:=delta-100*(t.bags[team]/10);t.bags[team]:=t.bags[team]%10;
   end if;
   t.score[team]:=t.score[team]+delta;
 end loop;
 return t;
end $$;

create or replace function rb_spades.bots(t rb_spades.tables)
returns rb_spades.tables language plpgsql immutable set search_path=pg_catalog as $$
declare chosen integer; steps integer:=0;
begin
 while t.phase='play' and t.turn>=2 and steps<26 loop
   select c::integer into chosen from jsonb_array_elements_text(rb_spades.legal(t,t.turn)) a(c)
   order by c::integer%13,c::integer limit 1;
   if chosen is null then raise exception 'Invalid Spades state';end if;
   t:=rb_spades.play(t,chosen);steps:=steps+1;
 end loop;
 return t;
end $$;

create or replace function rb_spades.project(t rb_spades.tables, seat integer)
returns jsonb language sql stable set search_path=pg_catalog as $$
 select jsonb_build_object('code',t.code,'revision',t.revision,'phase',t.phase,'handNo',t.hand_no,
 'you',seat,'seats',jsonb_build_array('player',case when t.guest_id is null then 'open' else 'player' end,'bot','bot'),
 'hand',t.hands->seat,'counts',jsonb_build_array(jsonb_array_length(t.hands->0),jsonb_array_length(t.hands->1),jsonb_array_length(t.hands->2),jsonb_array_length(t.hands->3)),
 'legal',case when t.phase='play' and t.turn=seat then rb_spades.legal(t,seat) else '[]'::jsonb end,
 'bids',t.bids,'won',t.won,'score',t.score,'bags',t.bags,'turn',t.turn,
 'trick',t.trick,'lastTrick',t.last_trick,'lastWinner',t.last_winner)
$$;
revoke all on all functions in schema rb_spades from public, anon, authenticated;

create or replace function public.rb_spades_invite_v1(p_action text,p_code text default null,p_value integer default null,p_revision integer default null)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare t rb_spades.tables; uid uuid:=auth.uid(); seat integer;
  code_arg text:=upper(trim(coalesce(p_code,'')));
begin
 if uid is null then raise exception 'Sign in to play invite Spades' using errcode='42501';end if;
 if p_action='ready' then return jsonb_build_object('ready',true);end if;
 if p_action='create' then
   -- Serialize creation for one owner; reuse their active room on a lost reply.
   perform pg_advisory_xact_lock(hashtextextended(uid::text,4791));
   select * into t from rb_spades.tables where owner_id=uid and expires_at>statement_timestamp()
    order by expires_at desc limit 1;
   if not found then
     insert into rb_spades.tables(code,owner_id) values(upper(left(replace(gen_random_uuid()::text,'-',''),8)),uid) returning * into t;
   end if;
   return rb_spades.project(t,0);
 end if;
 if code_arg !~ '^[A-F0-9]{8}$' or p_action is null or p_action not in ('join','read','bid','play','next') then
  return jsonb_build_object('error','Table unavailable');
 end if;
 if p_action='read' then
  select * into t from rb_spades.tables where code=code_arg and expires_at>statement_timestamp();
 else
  select * into t from rb_spades.tables where code=code_arg and expires_at>statement_timestamp() for update;
 end if;
 if not found then return jsonb_build_object('error','Table unavailable');end if;
 if t.owner_id=uid then seat:=0;elsif t.guest_id=uid then seat:=1;end if;
 if p_action='join' and seat is null and t.guest_id is null and t.phase='waiting' then
   t.guest_id:=uid;seat:=1;t:=rb_spades.deal(t);
 elsif seat is null then
   return jsonb_build_object('error','Table unavailable');
 elsif p_action in ('read','join') then
   return rb_spades.project(t,seat);
 elsif p_revision is distinct from t.revision then
   return rb_spades.project(t,seat)||jsonb_build_object('notice','Table updated. Try your move again.');
 elsif p_action='bid' then
   if t.phase<>'bid' or p_value is null or p_value not between 0 and 13 or t.bids[seat+1]<>-1 then
     return rb_spades.project(t,seat)||jsonb_build_object('notice','Bid not accepted.');
   end if;
   t.bids[seat+1]:=p_value;
   if t.bids[1]>=0 and t.bids[2]>=0 then t.phase:='play';t:=rb_spades.bots(t);end if;
 elsif p_action='play' then
   if t.phase<>'play' or t.turn<>seat or p_value is null or not rb_spades.legal(t,seat)@>jsonb_build_array(p_value) then
     return rb_spades.project(t,seat)||jsonb_build_object('notice','That card is not playable.');
   end if;
   t:=rb_spades.bots(rb_spades.play(t,p_value));
 elsif p_action='next' then
   if seat<>0 or t.phase<>'complete' then return rb_spades.project(t,seat)||jsonb_build_object('notice','The host can deal after this hand.');end if;
   t:=rb_spades.deal(t);
 end if;
 t.revision:=t.revision+1;
 update rb_spades.tables set guest_id=t.guest_id,revision=t.revision,phase=t.phase,
  hand_no=t.hand_no,hands=t.hands,bids=t.bids,won=t.won,score=t.score,bags=t.bags,turn=t.turn,
  broken=t.broken,trick=t.trick,last_trick=t.last_trick,last_winner=t.last_winner where code=t.code;
 return rb_spades.project(t,seat);
end $$;
revoke all on function public.rb_spades_invite_v1(text,text,integer,integer) from public, anon, authenticated;
grant execute on function public.rb_spades_invite_v1(text,text,integer,integer) to authenticated;
commit;
