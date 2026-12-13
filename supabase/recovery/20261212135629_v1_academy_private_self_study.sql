set local lock_timeout='3s';
set local statement_timeout='20s';
create table public.rb_learning_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  gender text not null check (gender in ('female','male','nonbinary','another','undisclosed'))
);
create table public.rb_learning_classes (
  id text primary key,
  position smallint unique not null,
  category text not null,
  title text not null,
  lesson text not null,
  worked_example text not null,
  project text not null,
  prompts text[] not null check (cardinality(prompts) = 3)
);
create table public.rb_learning_projects (
  user_id uuid not null references auth.users(id) on delete cascade,
  class_id text not null references public.rb_learning_classes(id),
  primary key (user_id, class_id),
  goal text not null check (length(goal) <= 2000),
  work text not null check (length(work) <= 2000),
  next_step text not null check (length(next_step) <= 2000),
  finished boolean not null default false,
  revision uuid not null default gen_random_uuid(),
  check (not finished or (btrim(goal) <> '' and btrim(work) <> '' and btrim(next_step) <> ''))
);

alter table public.rb_learning_preferences enable row level security;
alter table public.rb_learning_classes enable row level security;
alter table public.rb_learning_projects enable row level security;
revoke all on public.rb_learning_preferences, public.rb_learning_classes, public.rb_learning_projects from public, anon, authenticated;
grant select, insert (user_id,gender), update (user_id,gender) on public.rb_learning_preferences to authenticated;
grant select on public.rb_learning_classes to authenticated;
grant select, insert (user_id,class_id,goal,work,next_step,finished,revision), update (goal,work,next_step,finished,revision) on public.rb_learning_projects to authenticated;

create policy learning_preferences_owner on public.rb_learning_preferences for all to authenticated
  using (user_id = (select auth.uid()) and coalesce((select auth.jwt())->>'is_anonymous','false')='false') with check (user_id = (select auth.uid()) and coalesce((select auth.jwt())->>'is_anonymous','false')='false');
create policy learning_class_reader on public.rb_learning_classes for select to authenticated
  using (exists (select 1 from public.rb_learning_preferences where user_id = (select auth.uid()) and gender = 'female'));
create policy learning_project_owner on public.rb_learning_projects for all to authenticated
  using (user_id = (select auth.uid()) and exists (select 1 from public.rb_learning_classes where id = class_id))
  with check (user_id = (select auth.uid()) and exists (select 1 from public.rb_learning_classes where id = class_id));

insert into public.rb_learning_classes (id,position,category,title,lesson,worked_example,project,prompts) values
('first-offer',1,'Business and money skills','Price your first offer',
 'Choose one customer and one outcome. List what each sale costs to deliver. Subtract that cost from the price to find what one sale contributes toward fixed costs. Divide fixed costs by that contribution and round up to estimate how many sales break even. A zero or negative contribution cannot cover fixed costs.',
 'A print sells for $18. Paper, packaging and fees cost $6 per sale, leaving $12. A $48 table fee takes four sales to cover. A fifth sale leaves $12 before other expenses.',
 'Build a one-page pricing plan for an offer you could test this week.',
 array['Who is your customer, and what will you deliver?','Set a price, list your costs and show your break-even calculation.','How will you test demand, and what result would change your plan?']),
('cash-calendar',2,'Business and money skills','Map a week of cash',
 'List incoming and outgoing cash by date. Start with the opening amount, then calculate a running balance after each event. A sale paid next week cannot cover a bill due today.',
 'With $60 on Monday, a $40 supply order leaves $20 on Tuesday. A $50 customer payment on Friday brings the closing balance to $70. Tuesday is the tightest day.',
 'Create a seven-day cash calendar using a fictional business.',
 array['What opening balance and dates will you use?','List dated payments and receipts with the running balance.','Identify the tightest day and one change to the schedule.']),
('audio-story',3,'Creative arts and media','Produce a one-minute story',
 'Give one listener a reason to stay. Write an opening question, a concrete scene and a closing line. Read the draft aloud and time it before cutting.',
 'A maker opens with a customer question, spends 35 seconds showing a repair and ends by naming one mistake she would avoid next time.',
 'Write a short script and a recording plan.',
 array['Who is listening and what question opens the story?','Write the script and note the length of your timed read.','Which line will you cut or record again, and why?']),
('game-test',4,'Technology and games','Design a playtest',
 'Choose one action players should understand. Give testers a task without telling them the controls. Record what they do first, where they pause and whether they finish.',
 'Three people try a rhythm game. Two tap the artwork before finding Start. A revised opening puts the start control beside the first beat. The next test uses the same task.',
 'Create a repeatable playtest for a game or prototype.',
 array['Which player action will you test?','Write the task, success condition and observations to record.','Which result would justify changing the design?']),
('weekly-studio',5,'Lifestyle and planning','Build a weekly practice',
 'Choose a small activity and attach it to a repeatable cue. Set aside a realistic time block, choose the materials in advance and plan a shorter version for a busy day.',
 'A photographer sets ten minutes after Saturday breakfast to edit one image. On busy weeks she picks just the image and schedules the edit.',
 'Design a one-week practice experiment.',
 array['Which activity and cue will you use?','List the time, materials and shorter alternative.','When will you review the experiment and what will you record?']);
do $verify$ declare rel text; begin foreach rel in array array['public.rb_learning_preferences','public.rb_learning_classes','public.rb_learning_projects'] loop if not exists(select 1 from pg_class where oid=rel::regclass and relrowsecurity) or has_table_privilege('anon',rel,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN') or has_table_privilege('authenticated',rel,'TRUNCATE,DELETE,REFERENCES,TRIGGER,MAINTAIN') or not has_table_privilege('authenticated',rel,'SELECT') then raise exception 'Unexpected policy for %',rel; end if;end loop; if (select count(*) from public.rb_learning_classes)<>5 then raise exception 'Incomplete curriculum';end if; end $verify$;