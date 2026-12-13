create unique index if not exists product_likes_product_user_uidx on public.product_likes(product_id,user_id);
create unique index if not exists store_cart_items_user_product_uidx on public.store_cart_items(user_id,product_id);
create index if not exists store_comments_product_created_idx on public.store_comments(product_id,created_at);
create index if not exists store_orders_buyer_created_idx on public.store_orders(buyer_id,created_at desc);
create index if not exists store_orders_seller_created_idx on public.store_orders(seller_id,created_at desc);
create index if not exists store_notifications_user_created_idx on public.store_notifications(user_id,created_at desc);

create or replace function public.rb_notify_store_order()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.seller_id is not null then
    insert into public.store_notifications(user_id,title,body,notification_type,related_product_id,related_order_id,metadata)
    values (
      new.seller_id,
      'New Store Order',
      coalesce(new.product_name,'A product') || ' was ordered.',
      'new_order',
      new.product_id,
      new.id,
      jsonb_build_object('buyer_id',new.buyer_id,'amount_total',new.amount_total,'quantity',new.quantity)
    );
  end if;
  return new;
end;
$$;

drop trigger if exists trg_rb_notify_store_order on public.store_orders;
create trigger trg_rb_notify_store_order
after insert on public.store_orders
for each row execute function public.rb_notify_store_order();

do $$ begin
  alter publication supabase_realtime add table public.product_likes;
exception when duplicate_object then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.store_cart_items;
exception when duplicate_object then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.store_comments;
exception when duplicate_object then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.store_orders;
exception when duplicate_object then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.store_notifications;
exception when duplicate_object then null; end $$;