const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {PGlite}=require(process.env.RB_PGLITE_PATH || '@electric-sql/pglite');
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
   create table public.profiles(id uuid primary key, account_status text);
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
  for(let i=1;i<=5;i++) await db.query('insert into public.profiles values ($1,$2)',[id(i),i===5?'suspended':'active']);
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
  console.log('Feed Following DB PASS: role isolation, pre-limit follower filter, newest-first, private/moderated/disabled denial, scoped comments, and unfollow.');
 }finally{await db.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
