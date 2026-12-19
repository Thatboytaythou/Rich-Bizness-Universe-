const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {resolve}=require('node:path');
const {PGlite}=require(process.env.RB_PGLITE_PATH||'@electric-sql/pglite');
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const sql=p=>readFileSync(resolve(__dirname,p),'utf8');
(async()=>{
 const db=new PGlite();
 try{
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create schema auth;
    create function auth.uid() returns uuid stable language sql as $$select nullif(current_setting('request.fixture.uid',true),'')::uuid$$;
    create function auth.jwt() returns jsonb stable language sql as $$select coalesce(nullif(current_setting('request.fixture.jwt',true),''),'{}')::jsonb$$;
    create table public.profiles(id uuid primary key,account_status text,username text,display_name text,avatar_url text);
    create table public.user_settings(user_id uuid,profile_visibility text);
    create table public.uploads(id uuid primary key,user_id uuid,route_key text,visibility text,published_record jsonb,metadata jsonb,created_at timestamptz);
    ${['music_tracks','podcast_episodes','radio_stations','game_clips'].map(t=>`create table public.${t}(id uuid primary key,user_id uuid,title text,station_name text,audio_url text,video_url text,file_url text,stream_url text,clip_url text,metadata jsonb,visibility text,is_published bool,is_public bool,is_live bool);`).join('\n')}
    alter default privileges grant execute on functions to anon,authenticated,service_role;
  `);
  await db.exec(sql('../profile-share/public-card-proposal.sql'));
  await db.exec(sql('../featured-release/proposal.sql'));
  await db.exec(sql('proposal.sql'));
  for(let i=1;i<=5;i++){
    await db.query("insert into public.profiles values($1,$2,$3,$3,null)",[id(i),i===5?'suspended':'active','Fixture '+i]);
    await db.query("insert into public.user_settings values($1,'public')",[id(i)]);
  }
  const drop=async (n,catalog,route,field,owner=1,visibility='public')=>{
   await db.query("insert into public.uploads values($1,$2,$3,$4,$5,$6,now())",[id(n+100),id(owner),route,visibility,{table:catalog,id:id(n),status:'published'},{publisher:'creator-media-v1'}]);
   await db.query(`insert into public.${catalog}(id,user_id,title,station_name,${field},metadata,visibility,is_published,is_public,is_live)
    values($1,$2,$3,$3,'https://fixture.invalid/private-path',$4,'public',true,true,false)`,[id(n),id(owner),'Drop '+n,{upload_id:id(n+100),recorded_show:true}]);
  };
  for(const args of [[10,'music_tracks','music','audio_url'],[11,'podcast_episodes','podcast','video_url'],[12,'radio_stations','radio-audio','stream_url'],[13,'game_clips','game-clips','clip_url'],[14,'music_tracks','music','audio_url',1,'private'],[15,'music_tracks','music','audio_url',4]])await drop(...args);
  const as=(role,v,query,args=[],jwt={})=>db.transaction(async tx=>{
   await tx.query("select set_config('request.fixture.uid',$1,true),set_config('request.fixture.jwt',$2,true)",[v?id(v):'',JSON.stringify(jwt)]);
   await tx.exec('set local role '+role);
   return (await tx.query(query,args)).rows[0]?.value;
  });
  const sqlRec='select public.rb_record_release_playback($1,$2,$3,$4) as value',sqlSnap='select public.rb_release_playback_snapshot() as value';
  const rec=(viewer,n,cat='music_tracks',kind='qualified-play',source='following')=>as('authenticated',viewer,sqlRec,[cat,id(n),kind,source]);
  const snap=owner=>as('authenticated',owner,sqlSnap);
  for(const role of ['anon','service_role']){
   await assert.rejects(as(role,2,sqlRec,['music_tracks',id(10),'qualified-play','following']),{code:'42501'});
   await assert.rejects(as(role,1,sqlSnap),{code:'42501'});
  }
  await assert.rejects(as('authenticated',1,sqlSnap,[],{is_anonymous:true}),{code:'42501'});
  await assert.rejects(as('authenticated',0,sqlSnap),{code:'42501'});
  await assert.rejects(as('authenticated',1,'select * from rb_shared_profile_private.release_playback_touch'),{code:'42501'});
  for(const n of [14,99])assert.equal(await rec(2,n),false);
  assert.equal(await rec(2,10,'game_clips'),false);
  assert.equal(await rec(2,10,'music_tracks','cash','share'),false);
  assert.equal(await rec(2,10,'music_tracks','link-open','direct'),false);
  assert.equal(await rec(1,10),false);
  assert.equal(await rec(5,10),false);
  assert.equal(await rec(2,10,'music_tracks','link-open','following'),true);
  assert.equal((await snap(1))[0].plays,0);
  assert.equal(await rec(2,10),true);
  assert.equal(await rec(2,10,'music_tracks','qualified-play','discover'),true);
  assert.equal(await rec(3,10,'music_tracks','qualified-play','share'),true);
  for(const [n,c] of [[11,'podcast_episodes'],[12,'radio_stations'],[13,'game_clips']])assert.equal(await rec(2,n,c),true);
  assert.equal(await rec(2,15),true);
  const stats=await snap(1);
  assert.equal(stats.length,4);
  assert.deepEqual(stats[0],{release:{id:id(10),table:'music_tracks',title:'Drop 10',status:'published'},opens:1,plays:2,sources:[{source:'following',opens:1,plays:1},{source:'share',opens:0,plays:1}]});
  assert.ok(!JSON.stringify(stats).includes('fixture.invalid')&&!JSON.stringify(stats).includes(id(2)));
  assert.deepEqual(await snap(2),[]);
  assert.deepEqual((await snap(4)).map(x=>x.release.id),[id(15)]);
  await db.query("update public.music_tracks set is_published=false where id=$1",[id(10)]);
  assert.equal(await rec(3,10),false);
  assert.equal((await snap(1)).length,3);
  await db.exec("update rb_shared_profile_private.release_playback_touch set on_day=(now() at time zone 'UTC')::date-31");
  assert.deepEqual(await snap(1),[]);
  console.log('Playback stats DB PASS: four catalogs, role isolation, deduplication, source counts, unpublish, and 30-day scope.');
 }finally{await db.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
