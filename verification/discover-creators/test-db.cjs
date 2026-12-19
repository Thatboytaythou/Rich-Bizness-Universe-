const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const path=require('node:path');
const {PGlite}=require(process.env.RB_PGLITE_PATH||'@electric-sql/pglite');
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const ref=file=>readFileSync(path.resolve(__dirname,file),'utf8');
(async()=>{
 const db=await PGlite.create('memory://');
 try{
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create schema auth;
    create function auth.uid() returns uuid stable language sql as $$select nullif(current_setting('request.fixture.uid',true),'')::uuid$$;
    create function auth.jwt() returns jsonb stable language sql as $$select coalesce(nullif(current_setting('request.fixture.jwt',true),''),'{}')::jsonb$$;
    create table public.profiles(id uuid primary key,account_status text,username text,display_name text,avatar_url text);
    create table public.user_settings(user_id uuid,profile_visibility text);
    create table public.feed_posts(id uuid primary key,user_id uuid,visibility text,moderation_state text,title text,body text,created_at timestamptz,metadata jsonb);
    create table public.followers(follower_id uuid,following_id uuid,unique(follower_id,following_id));
    create table public.uploads(id uuid primary key,user_id uuid,route_key text,visibility text,published_record jsonb,metadata jsonb,created_at timestamptz);
    ${['music_tracks','podcast_episodes','radio_stations','game_clips'].map(t=>`create table public.${t}(id uuid primary key,user_id uuid,title text,station_name text,audio_url text,video_url text,file_url text,stream_url text,clip_url text,metadata jsonb,visibility text,is_published bool,is_public bool,is_live bool);`).join('\n')}
    alter default privileges grant execute on functions to anon,authenticated,service_role;
  `);
  await db.exec(ref('../profile-share/public-card-proposal.sql'));
  await db.exec(ref('../featured-release/proposal.sql'));
  await db.exec(ref('proposal.sql'));
  await db.exec(ref('../release-discovery/proposal.sql'));
  for(let n=1;n<=11;n++){
   await db.query("insert into public.profiles values ($1,$2,$3,$3,'/omit-avatar.png')",[id(n),n===7?'inactive':'active','Creator '+n]);
   if(n!==8)await db.query('insert into public.user_settings values($1,$2)',[id(n),n===3?'private':n===10?'followers':'public']);
  }
  const post=(n,who,visibility,moderation,days)=>db.query(`insert into public.feed_posts values
    ($1,$2,$3,$4,$5,'Fixture body',now()-($6::int*interval '1 day'),'{"omit":"secret"}')`,[id(n),id(who),visibility,moderation,'Post '+n,days]);
  for(const row of [[101,1,'public','clear',0],[102,2,'public','clear',2],[103,2,'public','approved',1],[104,3,'public','clear',0],
    [105,4,'followers','clear',0],[106,4,'public','blocked',0],[107,6,'public','clear',0],[108,7,'public','clear',0],
    [109,8,'public','clear',0],[110,9,'public','clear',91],[111,10,'public','clear',0]])await post(...row);
  await db.query('insert into public.followers values ($1,$2)',[id(1),id(6)]);
  const release=async(who,published)=>{
   const upload=id(who+200), item=id(who+300);
   await db.query(`insert into public.uploads values($1,$2,'music-audio','public',$3,$4,now())`,[upload,id(who),{id:item,table:'music_tracks',status:'published'},{publisher:'creator-media-v1'}]);
   await db.query(`insert into public.music_tracks(id,user_id,title,audio_url,metadata,visibility,is_published)
     values($1,$2,$3,'https://fixture.invalid/private-path',$4,'public',$5)`,[item,id(who),'Track '+who,{upload_id:upload},published]);
   await db.query('insert into rb_shared_profile_private.featured_release values($1,$2)',[id(who),upload]);
  };
  await release(3,true);await release(5,true);await release(11,false);
  const list=(role,viewer,lim=8,jwt={},v2=false)=>db.transaction(async tx=>{
   await tx.query("select set_config('request.fixture.uid',$1,true),set_config('request.fixture.jwt',$2,true)",[viewer?id(viewer):'',JSON.stringify(jwt)]);
   await tx.exec('set local role '+role);
   return (await tx.query((v2?'select public.rb_feed_discover_creators_v2($1) as cards':'select public.rb_feed_discover_creators($1) as cards'),[lim])).rows[0].cards;
  });
  for(const role of ['anon','service_role'])await assert.rejects(list(role,1),{code:'42501'});
  await assert.rejects(list('authenticated',null),{code:'42501'});
  await assert.rejects(list('authenticated',1,8,{is_anonymous:true}),{code:'42501'});
  const cards=await list('authenticated',1);
  assert.deepEqual(cards.map(x=>x.profile_id),[id(5),id(2)]);
  assert.deepEqual(cards[0].release,{id:id(305),table:'music_tracks',status:'published',title:'Track 5'});
  assert.equal(cards[1].post_title,'Post 103');
  assert.deepEqual(Object.keys(cards[0]).sort(),['display_name','post_title','profile_id','release','username']);
  assert.equal((await list('authenticated',1,1)).length,1);
  assert.ok((await list('authenticated',5)).some(x=>x.profile_id===id(6)));
  await db.query('insert into public.followers values($1,$2)',[id(1),id(2)]);
  assert.deepEqual((await list('authenticated',1)).map(x=>x.profile_id),[id(5)]);
  await db.query('insert into public.user_settings values($1,$2)',[id(5),'private']);
  assert.deepEqual(await list('authenticated',1),[]);
  await db.query("delete from public.user_settings where user_id=$1 and profile_visibility='private'",[id(5)]);
  await db.query('update public.music_tracks set is_published=false where id=$1',[id(305)]);
  assert.deepEqual(await list('authenticated',1),[]);
  const v2=(viewer=1,limit=8)=>list('authenticated',viewer,limit,{},true);
  for(const role of ['anon','service_role'])await assert.rejects(list(role,1,8,{},true),{code:'42501'});
  await assert.rejects(list('authenticated',null,8,{},true),{code:'42501'});
  await assert.rejects(list('authenticated',1,8,{is_anonymous:true},true),{code:'42501'});
  await db.query('delete from public.followers where follower_id=$1 and following_id=$2',[id(1),id(2)]);
  await db.query("update public.music_tracks set is_published=true where id=$1",[id(305)]);
  const drop=async (who,seq,route,catalog,source,titleCol,days=0,visibility='public',playable=true)=>{
    const upload=id(seq+500), item=id(seq+600);
    await db.query("insert into public.uploads values($1,$2,$3,$4,$5,$6,now()-($7::int * interval '1 day'))",[upload,id(who),route,visibility,{id:item,table:catalog,status:'published'},{publisher:'creator-media-v1'},days]);
    await db.query(`insert into public.${catalog}(id,user_id,${titleCol},${source},metadata,visibility,is_published,is_public,is_live) values($1,$2,$3,$4,$5,'public',true,true,false)`,[item,id(who),'Drop '+seq,playable?'https://fixture.invalid/private-source':null,{upload_id:upload,recorded_show:true}]);
    return item;
  };
  const podcast=await drop(4,1,'podcast-audio','podcast_episodes','audio_url','title',1);
  const earlier=await drop(4,2,'music','music_tracks','audio_url','title',2);
  await drop(4,3,'podcast-audio','podcast_episodes','audio_url','title',0,'public',false);
  await drop(4,4,'radio-audio','radio_stations','stream_url','station_name',0,'private');
  const radio=await drop(5,5,'radio-audio','radio_stations','stream_url','station_name');
  const clip=await drop(11,6,'game-clips','game_clips','clip_url','title');
  await drop(9,7,'game-clips','game_clips','clip_url','title',91);
  await drop(10,8,'game-clips','game_clips','clip_url','title');
  await drop(6,9,'music-audio','music_tracks','audio_url','title');
  await drop(3,10,'music-audio','music_tracks','audio_url','title');
  const before=await v2();
  assert.deepEqual(new Set(before.map(x=>x.profile_id)),new Set([id(2),id(4),id(5),id(11)]));
  const find=(cards,who)=>cards.find(x=>x.profile_id===id(who));
  assert.equal(find(before,2).release,null);
  assert.equal(find(before,4).post_title,null);
  assert.equal(find(before,4).release_kind,'latest');
  assert.equal(find(before,4).release.id,podcast);
  assert.equal(find(before,5).release_kind,'featured');
  assert.equal(find(before,5).release.id,id(305));
  assert.equal(find(before,11).release.id,clip);
  assert.deepEqual(Object.keys(find(before,4).release).sort(),['id','status','table','title']);
  await post(203,4,'public','clear',0);
  assert.equal((await v2()).filter(x=>x.profile_id===id(4)).length,1);
  assert.equal(find(await v2(),4).post_title,'Post 203');
  await db.query("update public.podcast_episodes set is_published=false where id=$1",[podcast]);
  await db.query("update public.music_tracks set is_published=false where id=$1",[id(305)]);
  assert.equal(find(await v2(),4).release.id,earlier);
  assert.equal(find(await v2(),5).release.id,radio);
  assert.equal(find(await v2(),5).release_kind,'latest');
  await db.query('insert into public.followers values($1,$2)',[id(1),id(4)]);
  assert.equal(find(await v2(),4),undefined);
  assert.equal((await v2(1,1)).length,1);
  console.log('Release Discovery SQL PASS: first releases, all four catalogs, post-only, no duplicate cards, Featured precedence, newest playable fallback, recency, permissions and exclusions.');
  console.log('Discover Creators DB PASS: exact Profile/Featured gates, audience and moderation, unseen account isolation, recent ordering, no hidden metadata, revoke after follow and unpublish.');
 }finally{await db.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
