-- New unranked invite rooms only. No existing rooms, progress, XP, or cash tables are read or changed.
create schema if not exists rb_chess_invite;
revoke all on schema rb_chess_invite from public, anon, authenticated;
create table rb_chess_invite.rooms (
  code text primary key check (code ~ '^[A-F0-9]{12}$'),
  host uuid not null,
  guest uuid check (guest <> host),
  created_at timestamptz not null default statement_timestamp(),
  expires_at timestamptz not null default statement_timestamp() + interval '48 hours',
  moves jsonb not null default '[]'::jsonb check (jsonb_typeof(moves)='array' and jsonb_array_length(moves)<=2048),
  turn text not null default 'w' check (turn in ('w','b')),
  result text check (result in ('white-mate','black-mate','stalemate','insufficient','repetition','fifty-moves'))
);
create index rb_chess_invite_host_date_idx on rb_chess_invite.rooms(host,created_at desc);
alter table rb_chess_invite.rooms enable row level security;
revoke all on table rb_chess_invite.rooms from public, anon, authenticated;

create function public.rb_chess_invite_server(
  p_actor uuid, p_action text, p_code text default null, p_expected integer default null,
  p_move jsonb default null, p_result text default null
) returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare r rb_chess_invite.rooms%rowtype; seat text;
begin
 if p_actor is null or p_action is null or p_action not in ('create','join','snapshot','commit') then
   return jsonb_build_object('error','invalid_request');
 end if;
 if p_action='create' then
   perform pg_advisory_xact_lock(hashtextextended('rich-chess-invite:'||p_actor::text,0));
   if (select count(*) from rb_chess_invite.rooms where host=p_actor and created_at>statement_timestamp()-interval '15 minutes')>=6 then
     return jsonb_build_object('error','create_limit');
   end if;
   insert into rb_chess_invite.rooms(code,host) values(upper(substr(replace(gen_random_uuid()::text,'-',''),1,12)),p_actor) returning * into r;
 else
   if p_code is null or p_code !~ '^[A-F0-9]{12}$' then return jsonb_build_object('error','room_unavailable'); end if;
   if p_action='snapshot' then
     select * into r from rb_chess_invite.rooms where code=p_code and expires_at>statement_timestamp();
   else
     select * into r from rb_chess_invite.rooms where code=p_code and expires_at>statement_timestamp() for update;
   end if;
   if not found then return jsonb_build_object('error','room_unavailable'); end if;
   if p_action='join' and r.host<>p_actor and r.guest is null then
     update rb_chess_invite.rooms set guest=p_actor where code=r.code returning * into r;
   end if;
 end if;
 seat:=case when p_actor=r.host then 'w' when p_actor=r.guest then 'b' else null end;
 if seat is null then return jsonb_build_object('error','room_unavailable'); end if;
 if p_action='commit' then
   if r.guest is null or r.result is not null or seat<>r.turn then return jsonb_build_object('error','not_your_turn'); end if;
   if p_expected is distinct from jsonb_array_length(r.moves) then return jsonb_build_object('error','stale_move'); end if;
   if p_expected>=2048 then return jsonb_build_object('error','move_limit'); end if;
   if jsonb_typeof(p_move) is distinct from 'object' or p_move->>'from' is null or p_move->>'to' is null
     or p_move->>'from' !~ '^[a-h][1-8]$' or p_move->>'to' !~ '^[a-h][1-8]$'
     or (p_move ? 'promotion' and coalesce(p_move->>'promotion','') !~ '^[qrbn]$') then
     return jsonb_build_object('error','invalid_move');
   end if;
   update rb_chess_invite.rooms set moves=moves||jsonb_build_array(p_move),
     turn=case when r.turn='w' then 'b' else 'w' end,result=p_result,expires_at=statement_timestamp()+interval '48 hours'
     where code=r.code returning * into r;
 end if;
 return jsonb_build_object('code',r.code,'seat',seat,'ready',r.guest is not null,'turn',r.turn,
   'ply',jsonb_array_length(r.moves),'moves',r.moves,'result',r.result);
end $$;
revoke all on function public.rb_chess_invite_server(uuid,text,text,integer,jsonb,text) from public,anon,authenticated;
grant execute on function public.rb_chess_invite_server(uuid,text,text,integer,jsonb,text) to service_role;
