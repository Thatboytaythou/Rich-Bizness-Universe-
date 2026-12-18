const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {PGlite}=require(process.env.RB_PGLITE_PATH||'@electric-sql/pglite');
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
(async()=>{
 const db=await PGlite.create('memory://');
 try{
  await db.exec(`
   create role anon;create role authenticated;create role service_role;
   create schema auth;
   create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('test.viewer',true),'')::uuid$$;
   create function auth.jwt() returns jsonb language sql stable as $$select coalesce(nullif(current_setting('test.jwt',true),''),'{}')::jsonb$$;
   create table public.profiles(id uuid primary key,account_status text,username text,display_name text,avatar_url text);
   create table public.user_settings(user_id uuid primary key,profile_visibility text);
   create table public.followers(following_id uuid,follower_id uuid,created_at timestamptz default now());
   alter default privileges grant execute on functions to anon,authenticated,service_role;
  `);
  for(const file of ['../profile-share/public-card-proposal.sql','proposal.sql'])await db.exec(fs.readFileSync(path.join(__dirname,file),'utf8'));
  for(let n=1;n<=14;n++){
   await db.query("insert into public.profiles values($1,'active',$2,$2,null)",[id(n),'Member '+n]);
   await db.query("insert into public.user_settings values($1,$2)",[id(n),n===14?'private':'public']);
  }
  const call=(who,sql,args=[],role='authenticated',jwt={})=>db.transaction(async tx=>{
   await tx.query("select set_config('test.viewer',$1,true),set_config('test.jwt',$2,true)",[who?id(who):'',JSON.stringify(jwt)]);
   await tx.exec('set local role '+role);
   return (await tx.query(sql,args)).rows[0]?.val;
  });
  const snap=who=>call(who,'select public.rb_audience_growth_snapshot() val');
  const save=(who,area)=>call(who,"select public.rb_save_audience_preferences('listeners','podcast',2,$1) val",[area]);
  const touch=(who,to,kind='profile',source='discover')=>call(who,'select public.rb_record_audience_touch($1,$2,$3) val',[id(to),kind,source]);
  await assert.rejects(call(2,'select public.rb_audience_growth_snapshot()',[], 'anon'),{code:'42501'});
  await assert.rejects(call(2,'select public.rb_audience_growth_snapshot()',[], 'service_role'),{code:'42501'});
  await assert.rejects(call(2,'select public.rb_audience_growth_snapshot()',[], 'authenticated',{is_anonymous:true}),{code:'42501'});
  await assert.rejects(call(2,'select * from rb_shared_profile_private.audience_touch'),{code:'42501'});
  assert.equal(await touch(1,1),false);
  assert.equal(await touch(2,14),false);
  assert.equal(await touch(2,1,'profile','untrusted'),false);
  for(let i=2;i<=10;i++){assert.equal(await save(i,'charlotte'),true);assert.equal(await touch(i,1),true);}
  assert.equal(await touch(2,1),false);
  assert.equal(await touch(2,1,'play-link'),true);
  assert.deepEqual((await snap(1)).areas,[]);
  assert.equal(await save(11,'charlotte'),true);
  assert.equal(await touch(11,1,'profile','share'),true);
  assert.deepEqual((await snap(1)).areas,[{area:'charlotte',audience:10}]);
  assert.equal((await snap(1)).sources.find(x=>x.source==='discover').profile_opens,9);
  assert.equal((await snap(1)).sources.find(x=>x.source==='discover').play_links,1);
  assert.equal((await snap(2)).sources.length,0);
  assert.equal((await snap(2)).preferences.area,'charlotte');
  assert.equal((await snap(1)).preferences,null);
  await save(11,null);
  assert.deepEqual((await snap(1)).areas,[]);
  await save(11,'charlotte');
  assert.deepEqual((await snap(1)).areas,[]);
  await db.query("insert into public.followers(following_id,follower_id) values($1,$2)",[id(1),id(2)]);
  assert.equal((await snap(1)).new_active_follows,1);
  await db.query("insert into rb_shared_profile_private.audience_touch(creator_id,viewer_id,on_day,kind,source) values($1,$2,(now() at time zone 'UTC')::date-1,'profile','feed')",[id(1),id(2)]);
  assert.equal((await snap(1)).repeat_viewers,1);
  assert.equal((await snap(1)).timeline.length,30);
  console.log('Audience Growth SQL PASS: own aggregates, no raw reads, dedup, public-only, follow source, opt-in threshold and no retroactive location.');
 } finally {await db.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
