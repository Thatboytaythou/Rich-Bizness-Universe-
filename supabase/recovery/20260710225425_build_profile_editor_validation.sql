alter table public.profiles drop constraint if exists profiles_username_format_check;
alter table public.profiles drop constraint if exists profiles_role_allowed_check;
alter table public.profiles drop constraint if exists profiles_favorite_section_check;
alter table public.profiles drop constraint if exists profiles_display_name_length_check;
alter table public.profiles drop constraint if exists profiles_bio_length_check;

alter table public.profiles add constraint profiles_username_format_check check (username is null or username ~ '^[a-z0-9_]{3,32}$') not valid;
alter table public.profiles add constraint profiles_role_allowed_check check (role is null or role in ('user','member','creator','artist','seller','founder','admin')) not valid;
alter table public.profiles add constraint profiles_favorite_section_check check (favorite_section is null or favorite_section in ('feed','live','watch','music','podcast','radio','store','gaming','sports','gallery','meta')) not valid;
alter table public.profiles add constraint profiles_display_name_length_check check (display_name is null or char_length(display_name) <= 80) not valid;
alter table public.profiles add constraint profiles_bio_length_check check (bio is null or char_length(bio) <= 500) not valid;

create index if not exists idx_profiles_favorite_section on public.profiles (favorite_section) where favorite_section is not null;