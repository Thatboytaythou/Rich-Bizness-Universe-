-- Shares only the disposable organization fixture's users and role definitions.
\ir ../docs/development/womens-academy.sql
set role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',false);
do $$begin
 if exists(select from public.rb_learning_classes) then raise exception 'undeclared reader received classes'; end if;
end$$;
insert into public.rb_learning_preferences values(auth.uid(),'female')
on conflict(user_id) do update set user_id=excluded.user_id, gender=excluded.gender;
do $$begin
 if (select count(*) from public.rb_learning_classes) <> 5 then raise exception 'eligible catalog incomplete'; end if;
end$$;
insert into public.rb_learning_projects(user_id,class_id,goal,work,next_step,finished,revision)
values(auth.uid(),'first-offer','Prints','18 minus 6 equals 12','Test at the fair',true,'00000000-0000-4000-8000-000000000001');
update public.rb_learning_projects set revision='00000000-0000-4000-8000-000000000002'
where class_id='first-offer' and revision='00000000-0000-4000-8000-000000000001';
do $$begin
 update public.rb_learning_projects set goal='stale' where revision='00000000-0000-4000-8000-000000000001';
 if found then raise exception 'stale project overwritten'; end if;
 begin
   update public.rb_learning_projects set work='' where class_id='first-offer';
   raise exception 'empty finished project accepted';
 exception when check_violation then null; end;
end$$;
select set_config('request.jwt.claim.sub','22222222-2222-4222-8222-222222222222',false);
insert into public.rb_learning_preferences values(auth.uid(),'female');
do $$begin
 if exists(select from public.rb_learning_projects) or (select count(*) from public.rb_learning_preferences) <> 1 then raise exception 'another learner visible'; end if;
 update public.rb_learning_projects set goal='unrelated';
 if found then raise exception 'another project changed'; end if;
 begin
   insert into public.rb_learning_projects(user_id,class_id,goal,work,next_step) values('11111111-1111-4111-8111-111111111111','cash-calendar','','','');
   raise exception 'another project created';
 exception when insufficient_privilege then null; end;
end$$;
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',false);
update public.rb_learning_preferences set gender='undisclosed';
do $$begin
 if exists(select from public.rb_learning_classes) or exists(select from public.rb_learning_projects) then raise exception 'withdrawn preference retained access'; end if;
 begin
  insert into public.rb_learning_projects(user_id,class_id,goal,work,next_step) values(auth.uid(),'cash-calendar','','','');
  raise exception 'unenrolled project accepted';
 exception when insufficient_privilege then null; end;
end$$;
update public.rb_learning_preferences set gender='male';
do $$begin
 if exists(select from public.rb_learning_classes) or exists(select from public.rb_learning_projects) then raise exception 'male preference retained access'; end if;
end$$;
update public.rb_learning_preferences set gender='nonbinary';
do $$begin
 if exists(select from public.rb_learning_classes) or exists(select from public.rb_learning_projects) then raise exception 'nonbinary preference retained access'; end if;
end$$;
update public.rb_learning_preferences set gender='female';
do $$begin
 if has_table_privilege(current_user,'public.rb_learning_classes','insert') or has_table_privilege(current_user,'public.rb_learning_classes','update') or has_table_privilege(current_user,'public.rb_learning_classes','delete') then raise exception 'learner can modify class catalog'; end if;
 if not exists(select 1 from public.rb_learning_projects where goal='Prints' and finished) then raise exception 'saved work lost on re-entry'; end if;
end$$;
reset role;
set role anon;
do $$begin
 if has_table_privilege(current_user,'public.rb_learning_classes','select') or
    has_table_privilege(current_user,'public.rb_learning_preferences','select') or
    has_table_privilege(current_user,'public.rb_learning_projects','select') then raise exception 'anonymous access'; end if;
end$$;
reset role;
