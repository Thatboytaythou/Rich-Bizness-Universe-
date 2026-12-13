do $$
begin
  begin alter publication supabase_realtime add table public.live_streams; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.live_stream_members; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.live_chat_messages; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.live_reactions; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.live_view_sessions; exception when duplicate_object then null; end;
end $$;