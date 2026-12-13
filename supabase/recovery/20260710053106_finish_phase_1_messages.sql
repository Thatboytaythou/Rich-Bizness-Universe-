create unique index if not exists dm_message_reads_message_user_uidx on public.dm_message_reads(message_id,user_id);
create unique index if not exists dm_message_reactions_message_user_uidx on public.dm_message_reactions(message_id,user_id);
create unique index if not exists dm_typing_status_thread_user_uidx on public.dm_typing_status(thread_id,user_id);
create unique index if not exists dm_call_participants_call_user_uidx on public.dm_call_participants(call_id,user_id);
create index if not exists dm_message_attachments_message_idx on public.dm_message_attachments(message_id,created_at);
create index if not exists dm_messages_thread_created_idx on public.dm_messages(thread_id,created_at);
create index if not exists dm_call_sessions_thread_status_idx on public.dm_call_sessions(thread_id,call_status,created_at desc);

do $$ begin
  alter publication supabase_realtime add table public.dm_message_attachments;
exception when duplicate_object then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.dm_message_reactions;
exception when duplicate_object then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.dm_message_reads;
exception when duplicate_object then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.dm_call_sessions;
exception when duplicate_object then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.dm_call_participants;
exception when duplicate_object then null; end $$;