alter table public.rb_secret_rooms add column if not exists id uuid default gen_random_uuid();
update public.rb_secret_rooms set id = gen_random_uuid() where id is null;
alter table public.rb_secret_rooms alter column id set not null;
create unique index if not exists rb_secret_rooms_id_key on public.rb_secret_rooms(id);