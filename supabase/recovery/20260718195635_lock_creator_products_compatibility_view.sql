alter view public.creator_products set (security_invoker = true);
comment on view public.creator_products is 'Compatibility view backed by public.products. public.products is the only canonical physical product owner; do not create separate creator product storage or browser write logic.';
grant select on public.creator_products to anon;
grant select, insert, update, delete on public.creator_products to authenticated;