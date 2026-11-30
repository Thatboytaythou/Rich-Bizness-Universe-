-- V1 authoritative Live write boundary.
-- Production review required: authenticated clients may read per existing RLS,
-- but chat/reactions/attendance must mutate only through rb_live_action RPC.
-- Existing service_role grants and privileged owner functions are unchanged.
begin;

revoke insert, update, delete on table
  public.live_chat_messages,
  public.live_reactions,
  public.live_stream_members
from public, anon, authenticated;

-- Keep the authenticated action entrypoint; helper stays internal.
revoke execute on function public.rb_live_action(text,uuid,jsonb) from public,anon;
grant execute on function public.rb_live_action(text,uuid,jsonb) to authenticated;

commit;
