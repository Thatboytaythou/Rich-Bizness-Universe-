begin;

-- Remove duplicate indexes while keeping the unique constraints that enforce data integrity.
drop index if exists public.dm_call_participants_call_user_uidx;
drop index if exists public.dm_message_reads_message_user_uidx;
drop index if exists public.dm_typing_status_thread_user_uidx;
drop index if exists public.product_likes_product_user_uidx;
drop index if exists public.store_cart_items_user_product_uidx;

-- Add covering indexes used by the active profile, messages, and store flows.
create index if not exists dm_call_sessions_started_by_idx on public.dm_call_sessions(started_by);
create index if not exists dm_message_attachments_user_id_idx on public.dm_message_attachments(user_id);
create index if not exists dm_messages_reply_to_message_id_idx on public.dm_messages(reply_to_message_id);
create index if not exists dm_threads_last_message_user_id_idx on public.dm_threads(last_message_user_id);
create index if not exists product_likes_user_id_idx on public.product_likes(user_id);
create index if not exists product_views_user_id_idx on public.product_views(user_id);
create index if not exists store_cart_items_seller_id_idx on public.store_cart_items(seller_id);
create index if not exists store_comments_parent_id_idx on public.store_comments(parent_id);
create index if not exists store_comments_user_id_idx on public.store_comments(user_id);
create index if not exists store_notifications_related_product_id_idx on public.store_notifications(related_product_id);
create index if not exists store_notifications_related_order_id_idx on public.store_notifications(related_order_id);

-- Remove overlapping policies that duplicate broader public-read or owner-write rules.
drop policy if exists profiles_select_own on public.profiles;
drop policy if exists meta_avatars_insert_own on public.meta_avatars;
drop policy if exists meta_avatars_select_own on public.meta_avatars;
drop policy if exists meta_avatars_update_own on public.meta_avatars;
drop policy if exists global_public_products_read on public.products;

-- Rebuild critical policies with init-plan-safe auth lookups.
drop policy if exists profiles_insert_own on public.profiles;
create policy profiles_insert_own on public.profiles for insert to authenticated with check (id = (select auth.uid()));
drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

drop policy if exists meta_avatars_auth_insert on public.meta_avatars;
create policy meta_avatars_auth_insert on public.meta_avatars for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists meta_avatars_owner_update on public.meta_avatars;
create policy meta_avatars_owner_update on public.meta_avatars for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

drop policy if exists products_seller_insert on public.products;
create policy products_seller_insert on public.products for insert to authenticated with check (seller_id = (select auth.uid()));
drop policy if exists products_seller_update on public.products;
create policy products_seller_update on public.products for update to authenticated using (seller_id = (select auth.uid())) with check (seller_id = (select auth.uid()));
drop policy if exists products_seller_delete on public.products;
create policy products_seller_delete on public.products for delete to authenticated using (seller_id = (select auth.uid()));

drop policy if exists store_cart_items_owner_read on public.store_cart_items;
create policy store_cart_items_owner_read on public.store_cart_items for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists store_cart_items_owner_insert on public.store_cart_items;
create policy store_cart_items_owner_insert on public.store_cart_items for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists store_cart_items_owner_update on public.store_cart_items;
create policy store_cart_items_owner_update on public.store_cart_items for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists store_cart_items_owner_delete on public.store_cart_items;
create policy store_cart_items_owner_delete on public.store_cart_items for delete to authenticated using (user_id = (select auth.uid()));

drop policy if exists store_comments_auth_insert on public.store_comments;
create policy store_comments_auth_insert on public.store_comments for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists store_comments_owner_update on public.store_comments;
create policy store_comments_owner_update on public.store_comments for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists store_comments_owner_delete on public.store_comments;
create policy store_comments_owner_delete on public.store_comments for delete to authenticated using (user_id = (select auth.uid()));

drop policy if exists store_orders_buyer_insert on public.store_orders;
create policy store_orders_buyer_insert on public.store_orders for insert to authenticated with check (buyer_id = (select auth.uid()));
drop policy if exists store_orders_buyer_seller_read on public.store_orders;
create policy store_orders_buyer_seller_read on public.store_orders for select to authenticated using ((buyer_id = (select auth.uid())) or (seller_id = (select auth.uid())));
drop policy if exists store_orders_seller_update on public.store_orders;
create policy store_orders_seller_update on public.store_orders for update to authenticated using ((seller_id = (select auth.uid())) or (buyer_id = (select auth.uid()))) with check ((seller_id = (select auth.uid())) or (buyer_id = (select auth.uid())));

drop policy if exists dm_threads_auth_insert on public.dm_threads;
create policy dm_threads_auth_insert on public.dm_threads for insert to authenticated with check (created_by = (select auth.uid()));
drop policy if exists dm_threads_member_read on public.dm_threads;
create policy dm_threads_member_read on public.dm_threads for select to authenticated using ((created_by = (select auth.uid())) or rb_is_dm_thread_member(id));
drop policy if exists dm_threads_creator_update on public.dm_threads;
create policy dm_threads_creator_update on public.dm_threads for update to authenticated using (created_by = (select auth.uid())) with check (created_by = (select auth.uid()));

drop policy if exists dm_thread_members_auth_insert on public.dm_thread_members;
create policy dm_thread_members_auth_insert on public.dm_thread_members for insert to authenticated with check ((user_id = (select auth.uid())) or exists (select 1 from public.dm_threads t where t.id = thread_id and t.created_by = (select auth.uid())));
drop policy if exists dm_thread_members_owner_update on public.dm_thread_members;
create policy dm_thread_members_owner_update on public.dm_thread_members for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

drop policy if exists dm_messages_member_read on public.dm_messages;
create policy dm_messages_member_read on public.dm_messages for select to authenticated using (exists (select 1 from public.dm_thread_members m where m.thread_id = dm_messages.thread_id and m.user_id = (select auth.uid())));
drop policy if exists dm_messages_member_insert on public.dm_messages;
create policy dm_messages_member_insert on public.dm_messages for insert to authenticated with check (sender_id = (select auth.uid()) and exists (select 1 from public.dm_thread_members m where m.thread_id = dm_messages.thread_id and m.user_id = (select auth.uid())));
drop policy if exists dm_messages_sender_update on public.dm_messages;
create policy dm_messages_sender_update on public.dm_messages for update to authenticated using (sender_id = (select auth.uid())) with check (sender_id = (select auth.uid()));

commit;