const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {PGlite} = require(process.env.RB_PGLITE_PATH || '@electric-sql/pglite');
const id = n => '00000000-0000-4000-8000-' + String(n).padStart(12,'0');
const owner = id(1), other = id(2);
const proposal = path.join(__dirname,'proposal.sql');
const original = path.join(__dirname,'../profile-share/public-card-proposal.sql');
const specs = [
 ['music-audio','music_tracks','title','audio_url'],
 ['podcast','podcast_episodes','title','video_url'],
 ['radio-audio','radio_stations','station_name','stream_url'],
 ['game-clips','game_clips','title','clip_url'],
];

(async () => {
 const db = await PGlite.create('memory://');
 try {
  await db.exec(`
   create role anon nologin; create role authenticated nologin; create role service_role nologin;
   create schema auth; grant usage on schema auth to authenticated;
   create function auth.uid() returns uuid language sql stable as
     $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
   create function auth.jwt() returns jsonb language sql stable as
     $$select jsonb_build_object('is_anonymous',coalesce(current_setting('request.jwt.claim.is_anonymous',true),'false')='true')$$;
   create table public.profiles(id uuid primary key,account_status text,username text,display_name text,avatar_url text);
   create table public.user_settings(user_id uuid primary key,profile_visibility text);
   create table public.uploads (id uuid primary key,user_id uuid,route_key text,visibility text,published_record jsonb,metadata jsonb,created_at timestamptz);
   ${specs.map(([,table])=>`create table public.${table} (id uuid primary key,user_id uuid,
     title text,station_name text,audio_url text,video_url text,file_url text,stream_url text,clip_url text,metadata jsonb,
     visibility text,is_published boolean,is_public boolean,is_live boolean);`).join('\n')}
  `);
  await db.exec(fs.readFileSync(original,'utf8'));
  await db.exec(fs.readFileSync(proposal,'utf8'));
  await db.exec(fs.readFileSync(path.join(__dirname,'../latest-releases/proposal.sql'),'utf8'));
  await db.exec(fs.readFileSync(path.join(__dirname,'../saved-releases/proposal.sql'),'utf8'));
  for(const who of [owner,other]){
   await db.query("insert into public.profiles values($1,'active','demo','Demo','/photo.png')",[who]);
   await db.query("insert into public.user_settings values($1,'public')",[who]);
  }
  async function seed(index,spec,who=owner,options={}){
   const [route,table,title,source]=spec;
   const upload=id(index+10), release=id(index+100);
   await db.query("insert into public.uploads values($1,$2,$3,$4,$5,$6,'2026-12-01'::timestamptz + $7 * interval '1 hour')",[upload,who,route,options.visibility??'public',{id:options.badId?'bad-id':release,table,status:options.status??'published'},{publisher:'creator-media-v1'},index]);
   await db.query(`insert into public.${table}(id,user_id,${title},${source},metadata,visibility,is_published,is_public,is_live)
     values($1,$2,$3,$4,$5,$6,$7,$8,$9)`,[release,options.catalogOwner??who,'Release '+index,options.empty?null:'https://fixture.invalid/media',{upload_id:options.badBacklink?id(999):upload,recorded_show:!options.notRecorded},options.catalogVisibility??'public',!options.unpublished,!options.notPublic,!!options.live]);
   return {upload,release,table,title:'Release '+index,titleColumn:title};
  }
  const [track,podcast,radio,clip] = await Promise.all(specs.map((spec,i)=>seed(i,spec)));
  const another=await seed(6,specs[0],other);
  const invalid=[];
  for(const [i,spec,opts] of [
     [7,specs[0],{visibility:'private'}],[8,specs[1],{unpublished:true}],
     [9,specs[2],{live:true}],[10,specs[3],{badBacklink:true}],
     [11,specs[0],{catalogOwner:other}],[12,specs[3],{empty:true}],
     [13,specs[0],{badId:true}],[14,specs[0],{catalogVisibility:'private'}],
     [15,specs[2],{notRecorded:true}],[16,specs[1],{status:'draft'}],
  ]) invalid.push(await seed(i,spec,owner,opts));
  const call=(role,who,sql,params=[])=>db.transaction(async tx=>{
    await tx.query("select set_config('request.jwt.claim.sub',$1,true)",[who??'']);
    await tx.exec('set local role '+role);
    return (await tx.query(sql,params)).rows[0].out;
  });
  const pick=(upload,expected,who=owner)=>call('authenticated',who,'select public.rb_set_featured_release($1,$2) as out',[upload,expected]);
  const mine=(who=owner)=>call('authenticated',who,'select public.rb_my_featured_release() as out');
  const guest=(who=owner)=>call('anon',null,'select public.rb_profile_featured_release($1) as out',[who]);
  assert.equal(await guest(),null);
  assert.deepEqual(await mine(),{upload_id:null});
  await assert.rejects(()=>call('anon',null,'select public.rb_set_featured_release($1,$2) as out',[track.upload,null]),{code:'42501'});
  await assert.rejects(()=>call('authenticated',null,'select public.rb_set_featured_release($1,$2) as out',[track.upload,null]),{code:'42501'});
  await assert.rejects(()=>pick(another.upload,null),{code:'42501'});
  for(const x of invalid)await assert.rejects(()=>pick(x.upload,null),{code:'42501'});
  let expected=null;
  for(const x of [track,podcast,radio,clip]){
    assert.deepEqual(await pick(x.upload,expected),{upload_id:x.upload});
    assert.deepEqual(await pick(x.upload,expected),{upload_id:x.upload});
    assert.deepEqual(await guest(),{id:x.release,table:x.table,status:'published',title:x.title});
    assert.deepEqual(await mine(other),{upload_id:null});
    expected=x.upload;
  }
  await assert.rejects(()=>pick(podcast.upload,null),{code:'40001'});
  for(const visibility of ['private','followers',null,'public']){
    await db.query('update public.user_settings set profile_visibility=$1 where user_id=$2',[visibility,owner]);
    assert.equal((await guest())?.id??null,visibility==='public'?clip.release:null);
  }
  await db.query("update public.profiles set account_status='inactive' where id=$1",[owner]);
  assert.equal(await guest(),null);
  await db.query("update public.profiles set account_status='active' where id=$1",[owner]);
  await db.query("update public.game_clips set title='Renamed' where id=$1",[clip.release]);
  assert.equal((await guest()).title,'Renamed');
  await db.query("update public.uploads set visibility='private' where id=$1",[clip.upload]);
  assert.equal(await guest(),null);
  assert.deepEqual(await mine(),{upload_id:clip.upload});
  assert.deepEqual(await pick(null,clip.upload),{upload_id:null});
  assert.equal(await guest(),null);
  assert.equal((await db.query('select count(*)::int as n from public.uploads')).rows[0].n,15);
  await pick(track.upload,null);
  await db.query('delete from public.music_tracks where id=$1',[track.release]);
  assert.equal(await guest(),null);
  await db.query('delete from public.uploads where id=$1',[track.upload]);
  assert.deepEqual(await mine(),{upload_id:null});
  assert.deepEqual(await call('anon',null,'select public.rb_shared_profile_card($1) as out',[owner]),{display_name:'Demo',username:'demo',avatar_url:'/photo.png'});
  const shelf=(who=owner,role='anon')=>call(role,role==='anon'?null:other,'select public.rb_profile_release_shelf($1) as out',[who]);
  assert.deepEqual((await shelf()).latest.map(x=>x.id),[radio.release,podcast.release]);
  assert.deepEqual(await shelf(),await shelf(owner,'authenticated'));
  assert.deepEqual((await shelf(other)).latest.map(x=>x.id),[another.release]);
  assert.equal(await shelf(id(999)),null);
  await assert.rejects(()=>shelf(owner,'service_role'),{code:'42501'});
  await pick(radio.upload,null);
  assert.equal((await shelf()).featured.id,radio.release);
  assert.deepEqual((await shelf()).latest.map(x=>x.id),[podcast.release]);
  for(const visibility of ['private','followers',null,'public']){
    await db.query('update public.user_settings set profile_visibility=$1 where user_id=$2',[visibility,owner]);
    if(visibility!=='public'){assert.equal(await shelf(),null);assert.equal(await shelf(owner,'authenticated'),null);}
    else assert.equal((await shelf()).featured.id,radio.release);
  }
  await db.query("update public.profiles set account_status='inactive' where id=$1",[owner]);
  assert.equal(await shelf(),null);
  await db.query("update public.profiles set account_status='active' where id=$1",[owner]);
  const more=[];
  for(let i=20;i<29;i++)more.push(await seed(i,specs[i%4]));
  const expectedLatest=more.slice(-6).reverse().map(x=>x.release);
  assert.deepEqual((await shelf()).latest.map(x=>x.id),expectedLatest);
  assert.deepEqual(Object.keys((await shelf()).latest[0]).sort(),['id','status','table','title']);
  await db.query('update public.uploads set visibility=$1 where id=$2',['private',more.at(-1).upload]);
  assert.deepEqual((await shelf()).latest.map(x=>x.id),more.slice(-7,-1).reverse().map(x=>x.release));
  const saves=(who,creator=null,role='authenticated')=>call(role,who,'select public.rb_saved_releases($1) as out',[creator]);
  const saveRelease=(who,x,on=true,creator=owner,role='authenticated')=>call(role,who,'select public.rb_set_saved_release($1,$2,$3,$4) as out',[creator,x.table,x.release,on]);
  await assert.rejects(()=>saves(null,null,'anon'),{code:'42501'});
  await assert.rejects(()=>saves(other,null,'service_role'),{code:'42501'});
  await assert.rejects(()=>saves(null),{code:'42501'});
  await assert.rejects(()=>db.transaction(async tx=>{
    await tx.query("select set_config('request.jwt.claim.sub',$1,true),set_config('request.jwt.claim.is_anonymous','true',true)",[other]);
    await tx.exec('set local role authenticated');
    await tx.query('select public.rb_saved_releases()');
  }),{code:'42501'});
  await assert.rejects(()=>call('authenticated',other,'select * from rb_shared_profile_private.saved_release'),{code:'42501'});
  await assert.rejects(()=>saveRelease(other,podcast,true,other),{code:'42501'});
  await assert.rejects(()=>saveRelease(other,clip),{code:'42501'});
  assert.equal(await saveRelease(other,podcast),true);
  assert.equal(await saveRelease(other,podcast),true);
  assert.equal(await saveRelease(other,radio),true);
  assert.equal(await saveRelease(other,more[0]),true);
  assert.equal(await saveRelease(other,more[3]),true);
  assert.deepEqual(new Set((await saves(other)).map(x=>x.id)),new Set([podcast.release,radio.release,more[0].release,more[3].release]));
  assert.equal((await saves(other,owner)).length,4);
  assert.deepEqual(await saves(owner),[]);
  assert.deepEqual(await saves(other,other),[]);
  assert.deepEqual(Object.keys((await saves(other))[0]).sort(),['creator_id','id','status','table','title']);
  assert.equal(await saveRelease(owner,podcast,false),false);
  assert.equal((await saves(other)).length,4);
  await db.query("update public.uploads set visibility='private' where id=$1",[podcast.upload]);
  assert.equal((await saves(other)).some(x=>x.id===podcast.release),false);
  await db.query("update public.user_settings set profile_visibility='followers' where user_id=$1",[owner]);
  assert.deepEqual(await saves(other),[]);
  assert.equal(await saveRelease(other,podcast,false),false);
  await db.query("update public.user_settings set profile_visibility='public' where user_id=$1",[owner]);
  await db.query("update public.uploads set visibility='public' where id=$1",[podcast.upload]);
  assert.equal((await saves(other)).some(x=>x.id===podcast.release),false);
  await db.query('delete from public.uploads where id=$1',[radio.upload]);
  assert.equal((await saves(other)).some(x=>x.id===radio.release),false);
  assert.equal(await saveRelease(other,more[0],false),false);
  assert.equal(await saveRelease(other,more[0],false),false);
  console.log('Saved Releases SQL PASS: four content types, account isolation, no guest or raw table access, idempotent save and remove, live privacy and deletion checks.');
  console.log('Latest Releases SQL PASS: shared public shelf, no private or inactive profiles, live/current catalog only, no duplicate pin, six newest, no raw links or metadata.');
  console.log('Featured Release SQL PASS: four routes, ownership/backlinks, privacy, current titles, unpublished/deleted state, stale write, one pick, removal, unchanged Profile card.');
 } finally {await db.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
