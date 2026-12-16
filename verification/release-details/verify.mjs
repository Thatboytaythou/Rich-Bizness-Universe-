// Optional isolated check. Set RB_EDIT_PGLITE_MODULE to the absolute path to a local PGlite ESM entry.
import {pathToFileURL} from 'node:url';
const entry = process.env.RB_EDIT_PGLITE_MODULE;
const {PGlite} = await import(entry ? pathToFileURL(entry).href : '@electric-sql/pglite');
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const db=new PGlite();
const uid=n=>'10000000-0000-4000-8000-'+String(n).padStart(12,'0');
const owner=uid(1), stranger=uid(2);
const api='public.rb_edit_release_details_v1';
const specs=[
 ['music','music_tracks','title','description','audio_url','https://mock.invalid/music.mp3'],
 ['podcast-audio','podcast_episodes','title','description','audio_url','https://mock.invalid/podcast.mp3'],
 ['radio-audio','radio_stations','station_name','description','stream_url','https://mock.invalid/radio.mp3'],
 ['game-clips','game_clips','title','caption','clip_url','https://mock.invalid/game.mp4']
];
await db.exec(`
create role anon nologin;create role authenticated nologin;create role service_role nologin;
create schema auth; grant usage on schema auth to authenticated;
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
create table public.uploads(id uuid primary key,user_id uuid not null,visibility text,metadata jsonb,route_key text,
  published_record jsonb,title text,description text,file_path text,file_size bigint,created_at timestamptz default now());
${specs.map(([,table,title,desc,url])=>`create table public.${table}(id uuid primary key,user_id uuid,${title} text,${desc} text,${url} text,metadata jsonb,
 is_live boolean,is_public boolean,is_published boolean,visibility text,view_count bigint,created_at timestamptz default now());
 alter table public.${table} enable row level security;`).join('\n')}
alter table public.uploads enable row level security;
`);
const migration=readFileSync(new URL('../../supabase/recovery/20261216035302_v1_edit_release_details.sql',import.meta.url),'utf8');
await db.exec(migration);
await db.exec(migration); // reinstall without changing grants or data
let seq=10;
async function seed(spec,user=owner,settings={}){
 const [route,table,title,desc,url,link]=spec;
 const id=uid(seq++), release=uid(seq++);
 const upload=await db.query(`insert into public.uploads(id,user_id,visibility,metadata,route_key,published_record,title,description,file_path,file_size)
 values($1,$2,$3,'{"publisher":"creator-media-v1"}',$4,$5,'Before','Before copy','same-file',42) returning *`,
 [id,user,settings.private?'private':'public',route,{table,id:release,status:'published'}]);
 const catalog=await db.query(`insert into public.${table}(id,user_id,${title},${desc},${url},metadata,is_live,is_public,is_published,visibility,view_count)
 values($1,$2,'Before','Before copy',$3,$4,$5,true,$6,'public',41) returning *`,
 [release,settings.otherOwner??user,link,{upload_id:settings.badLink?uid(9999):id,recorded_show:true},!!settings.live,!settings.unpublished]);
 return {id,release,upload:upload.rows[0],catalog:catalog.rows[0]};
}
const call=(id,release,title='Edited title',description='Edited text',expected='Before',expectedDesc='Before copy')=>
 db.query(`select ${api}($1,$2,$3,$4,$5,$6) saved`,[id,release,expected,expectedDesc,title,description]);
async function as(role,user,fn){
 await db.exec('set role '+role);
 await db.query("select set_config('request.jwt.claim.sub',$1,false)",[user??'']);
 try{return await fn()}finally{await db.exec('reset role');}
}
const errors=(f,code)=>assert.rejects(f,e=>e.code===code);
for(const spec of specs){
 const [,table,title,desc]=spec;
 const {id,release,upload,catalog}=await seed(spec);
 await as('authenticated',owner,async()=>{
  assert.equal((await db.query('select public.rb_release_edit_capability_v1() enabled')).rows[0].enabled,true);
  const {rows:[{saved}]}=await call(id,release,'  Edited & same link  ','  ');
  assert.deepEqual(saved,{upload_id:id,release_id:release,title:'Edited & same link',description:null});
  await call(id,release,'  Edited & same link  ','  '); // a stale identical retry does not rewrite
  await errors(()=>call(id,release,'Stale overwrite'),'40001');
 });
 assert.deepEqual((await db.query('select * from public.uploads where id=$1',[id])).rows[0],
  {...upload,title:'Edited & same link',description:null});
 assert.deepEqual((await db.query(`select * from public.${table} where id=$1`,[release])).rows[0],
  {...catalog,[title]:'Edited & same link',[desc]:null});
}
for(const [spec,user,settings] of [[specs[0],stranger,{}],[specs[0],owner,{otherOwner:stranger}],[specs[1],owner,{badLink:true}],[specs[1],owner,{unpublished:true}],[specs[2],owner,{live:true}],[specs[3],owner,{private:true}]]){
 const {id,release,upload}=await seed(spec,user,settings);
 await as('authenticated',owner,()=>errors(()=>call(id,release),'42501'));
 assert.deepEqual((await db.query('select * from public.uploads where id=$1',[id])).rows[0],upload);
}
const fail=await seed(specs[0]);
await as('anon',null,()=>errors(()=>call(fail.id,fail.release),'42501'));
await as('service_role',owner,()=>errors(()=>call(fail.id,fail.release),'42501'));
await as('authenticated',null,()=>errors(()=>call(fail.id,fail.release),'42501'));
await as('authenticated',owner,()=>errors(()=>call(fail.id,uid(999)),'42501'));
await as('authenticated',owner,()=>errors(()=>call(fail.id,fail.release,'x'.repeat(121)),'22023'));
await db.exec("create function public.reject_fixture() returns trigger language plpgsql as $$begin raise exception 'simulated failure'; end$$; create trigger reject_history before update on public.uploads for each row execute procedure public.reject_fixture();");
await as('authenticated',owner,()=>errors(()=>call(fail.id,fail.release),'P0001'));
assert.deepEqual((await db.query('select * from public.music_tracks where id=$1',[fail.release])).rows[0],fail.catalog);
assert.deepEqual((await db.query('select * from public.uploads where id=$1',[fail.id])).rows[0],fail.upload);
console.log('EDIT_RELEASE_DB_PASS: all four mappings, unchanged records except text, owner/backlink/publication policy, invalid input, stale conflict, identical retry, anon/service denied, atomic rollback');
await db.close();
