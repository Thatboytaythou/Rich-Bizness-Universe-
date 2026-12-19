const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {PGlite}=require(process.env.RB_PGLITE_PATH || '@electric-sql/pglite');
const read=name=>readFileSync(require('node:path').join(__dirname,'..',name),'utf8');
const proposal=readFileSync(require('node:path').join(__dirname,'proposal.sql'),'utf8');
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
async function main(){
 const db=new PGlite();
 try {
  await db.exec(`
   create role anon; create role authenticated; create role service_role;
   create schema auth;
   create function auth.uid() returns uuid language sql stable as
     'select nullif(current_setting(''request.fixture.uid'',true),'''')::uuid';
   create function auth.jwt() returns jsonb language sql stable as
     'select coalesce(nullif(current_setting(''request.fixture.jwt'',true),''''),''{}'')::jsonb';
   create table public.profiles(id uuid primary key, account_status text, username text, display_name text, avatar_url text);
   create table public.user_settings(user_id uuid, profile_visibility text);
   create table public.uploads(id uuid primary key,user_id uuid,route_key text,visibility text,published_record jsonb,metadata jsonb,created_at timestamptz,public_url text);
   ${['music_tracks','podcast_episodes','radio_stations','game_clips'].map(t=>`create table public.${t}(id uuid primary key,user_id uuid,title text,station_name text,audio_url text,video_url text,file_url text,stream_url text,clip_url text,metadata jsonb,visibility text,is_published bool,is_public bool,is_live bool);`).join('\n')}
   create table public.followers(follower_id uuid, following_id uuid, unique(follower_id,following_id));
   create table public.feed_posts(
      id uuid primary key, user_id uuid, visibility text, moderation_state text, username text, display_name text,
      title text, body text, created_at timestamptz, section text, media_type text, post_type text, media_url text,
      file_url text, thumbnail_url text, cover_url text, is_pinned bool, is_featured bool, like_count int, comment_count int,
      repost_count int, view_count int, metadata jsonb);
   create table public.feed_comments(id uuid primary key,post_id uuid,username text,display_name text,body text,created_at timestamptz,metadata jsonb);
   create table public.feed_post_likes(post_id uuid,user_id uuid);
   create table public.feed_post_saves(post_id uuid,user_id uuid);
   create table public.feed_reposts(post_id uuid,user_id uuid);
   alter table public.feed_posts enable row level security;
   alter table public.feed_comments enable row level security;
   alter default privileges grant execute on functions to anon, authenticated, service_role;
  `);
  await db.exec(proposal);
  await db.exec(read('profile-share/public-card-proposal.sql'));
  await db.exec(read('featured-release/proposal.sql'));
  await db.exec(read('following-releases/proposal.sql'));
  for(let i=1;i<=5;i++) await db.query('insert into public.profiles(id,account_status) values ($1,$2)',[id(i),i===5?'suspended':'active']);
  for(const [f,t] of [[1,2],[1,5],[3,4]]) await db.query('insert into public.followers values ($1,$2)',[id(f),id(t)]);
  const post=(n,u,v,m,date,pinned=false)=>db.query(`insert into public.feed_posts
    (id,user_id,visibility,moderation_state,title,created_at,is_pinned,metadata)
    values ($1,$2,$3,$4,$5,$6,$7,'{"private":"omit-me"}')`,[id(n),id(u),v,m,'Post '+n,date,pinned]);
  for(const row of [[10,2,'public','clear','2023-01-01',true],[11,2,'followers','approved','2024-01-01'],
   [12,2,'private','clear','2026-01-01'],[13,2,'public','blocked','2026-01-01'],
   [14,2,'followers','pending','2026-01-01'],[15,5,'public','clear','2026-01-01'],
   [16,1,'public','clear','2026-01-01'],[17,2,'public','clear','2025-01-01']])await post(...row);
  await db.query(`insert into public.feed_posts (id,user_id,visibility,moderation_state,created_at,title)
    select ('10000000-0000-4000-8000-'||lpad(g::text,12,'0'))::uuid,$1,'public','clear','2026-01-01','Other creator'
    from generate_series(1,125) as g`,[id(4)]);
  for(const n of [10,11,12,13,14,15]) await db.query('insert into public.feed_comments values($1,$2,$3,$3,$3,now(),$4)',[id(n+100),id(n),'Fixture','{"private":true}']);
  await db.query('insert into public.feed_post_likes values($1,$2)',[id(17),id(1)]);
  await db.query('insert into public.feed_post_saves values($1,$2)',[id(17),id(3)]);
  const set=async (role,u,jwt='{}')=>{await db.exec('reset role; set role '+role);await db.query("select set_config('request.fixture.uid',$1,false), set_config('request.fixture.jwt',$2,false)",[u?id(u):'',jwt]);};
  const snapshot=async(limit=100,exact=null)=> (await db.query('select public.rb_feed_following_snapshot($1,$2) as snapshot',[limit,exact])).rows[0].snapshot;
  for(const role of ['anon','service_role']){await set(role,1);await assert.rejects(snapshot(),/permission denied/);}
  await set('authenticated',null);await assert.rejects(snapshot(),/Sign in/);
  await set('authenticated',1,'{"is_anonymous":true}');await assert.rejects(snapshot(),/Sign in/);
  await set('authenticated',1);
  const latest=await snapshot();
  assert.deepEqual(latest.posts.map(x=>x.id),[id(17),id(11),id(10)]);
  assert.equal(latest.posts[0].liked,true);assert.equal(latest.posts[0].saved,false);
  assert.ok(latest.posts.every(x=>x.following&&!('metadata' in x)&&!('visibility' in x)));
  const exact=await snapshot(1,id(10));
  assert.deepEqual(exact.posts.map(x=>x.id),[id(17)]);
  assert.equal(exact.post.id,id(10));assert.equal(exact.comments[0].id,id(110));assert.ok(!('metadata' in exact.comments[0]));
  for(const n of [12,13,14,15,16]){const x=await snapshot(5,id(n));assert.equal(x.post,null);assert.deepEqual(x.comments,[]);}
  await set('authenticated',3);
  const other=await snapshot(999,id(11));assert.equal(other.posts.length,100);assert.ok(other.posts.every(x=>x.user_id===id(4)));assert.equal(other.post,null);assert.deepEqual(other.comments,[]);
  await db.exec('reset role');await db.query('delete from public.followers where follower_id=$1 and following_id=$2',[id(1),id(2)]);
  await set('authenticated',1);
  assert.deepEqual(await snapshot(100,id(11)),{posts:[],post:null,comments:[]});
  await db.exec('reset role');
  await db.exec("update public.profiles set username='creator', display_name='Creator'; insert into public.user_settings select id,'public' from public.profiles");
  await db.query('insert into public.followers values($1,$2)',[id(1),id(2)]);
  const drop=async(n,owner,route,table,field,days=0,visibility='public',playable=true)=>{
    const u=id(n+500),t=id(n+600),url='https://fixture.invalid/secret/'+n;
    await db.query("insert into public.uploads values($1,$2,$3,$4,$5,$6,now()-$7::int*interval '1 day',$8)",
      [u,id(owner),route,visibility,{id:t,table,status:'published'},{publisher:'creator-media-v1'},days,url]);
    await db.query(`insert into public.${table}(id,user_id,title,station_name,${field},metadata,visibility,is_published,is_public,is_live)
      values($1,$2,$3,$3,$4,$5,'public',true,true,false)`,[t,id(owner),'Release '+n,playable?url:null,{upload_id:u,recorded_show:true}]);
    return {u,t,url};
  };
  const music=await drop(1,2,'music','music_tracks','audio_url',4);
  const pod=await drop(2,2,'podcast-audio','podcast_episodes','audio_url',3);
  const radio=await drop(3,2,'radio-audio','radio_stations','stream_url',2);
  const clip=await drop(4,2,'game-clips','game_clips','clip_url',1);
  await drop(5,2,'music','music_tracks','audio_url',0,'private');
  await drop(6,2,'music','music_tracks','audio_url',0,'public',false);
  await drop(7,4,'music','music_tracks','audio_url');
  await drop(8,5,'music','music_tracks','audio_url');
  await drop(9,2,'music','music_tracks','audio_url',91);
  await drop(10,1,'music','music_tracks','audio_url');
  const v2=async(limit=100,exact=null)=>(await db.query('select public.rb_feed_following_snapshot_v2($1,$2) as snapshot',[limit,exact])).rows[0].snapshot;
  for(const role of ['anon','service_role']){await set(role,1);await assert.rejects(v2(),{code:'42501'});}
  await set('authenticated',null);await assert.rejects(v2(),{code:'42501'});
  await set('authenticated',1,'{"is_anonymous":true}');await assert.rejects(v2(),{code:'42501'});
  await set('authenticated',1);
  const expanded=await v2(100,id(10)),original=await snapshot(100,id(10));
  assert.deepEqual({...expanded,releases:undefined},{...original,releases:undefined});
  assert.deepEqual(expanded.releases.map(x=>x.release.id),[clip.t,radio.t,pod.t,music.t]);
  assert.ok(!JSON.stringify(expanded.releases).includes('fixture.invalid'));
  await db.exec('reset role');
  await db.query('update public.feed_posts set media_url=$1 where id=$2',[clip.url,id(17)]);
  await db.query("update public.feed_posts set metadata=jsonb_build_object('upload_id',$1::text) where id=$2",[pod.u,id(11)]);
  await db.query('update public.feed_posts set media_url=$1 where id=$2',[radio.url,id(13)]);
  await set('authenticated',1);
  assert.deepEqual((await v2()).releases.map(x=>x.release.id),[radio.t,music.t]);
  await db.exec('reset role');
  await db.query('update public.user_settings set profile_visibility=$1 where user_id=$2',['private',id(2)]);
  await set('authenticated',1);assert.deepEqual((await v2()).releases,[]);
  await db.exec('reset role');
  await db.query("update public.user_settings set profile_visibility='public' where user_id=$1",[id(2)]);
  await db.query('delete from public.followers where follower_id=$1 and following_id=$2',[id(1),id(2)]);
  await set('authenticated',1);assert.deepEqual((await v2()).releases,[]);
  console.log('Following releases DB PASS: four catalogs, deduped visible posts, scoped membership and privacy, unchanged post snapshot.');
  console.log('Feed Following DB PASS: role isolation, pre-limit follower filter, newest-first, private/moderated/disabled denial, scoped comments, and unfollow.');
 }finally{await db.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
