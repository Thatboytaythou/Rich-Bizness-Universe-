import pg from 'pg';import assert from 'node:assert/strict';import {build} from 'esbuild';
const database='rb_evolution_cloud_fixture',owner='00000000-0000-4000-8000-000000000003';
const opt={host:'127.0.0.1',port:5432,user:'postgres',password:process.env.PGPASSWORD,database};
const admin=new pg.Client(opt),a=new pg.Client(opt),b=new pg.Client(opt);
try{
 await Promise.all([admin.connect(),a.connect(),b.connect()]);assert.equal((await admin.query('select current_database() as name')).rows[0].name,database);
 await admin.query('insert into auth.users(id) values($1)',[owner]);
 const bundle=await build({entryPoints:['apps/web/src/pages/games/hero-expedition-engine.ts'],bundle:true,write:false,format:'esm'});
 const {createMap,openTile}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64'));
 const tiles=(await admin.query('select z,x,y,rb_evolution_cloud.valid_tile(z,x,y) as walkable from generate_series(0,19) z cross join generate_series(0,8) x cross join generate_series(0,6) y')).rows;
 assert.equal(tiles.length,1260);for(const t of tiles)assert.equal(t.walkable,!!openTile(createMap(t.z),t.x,t.y),`Zone ${t.z} tile ${t.x},${t.y}`);
 console.log('HERO_EVOLUTION_CLOUD_MAP_DB_PASS all 1260 tiles agree with actual 20-realm movement engine');
 const fresh=(await admin.query('select public.rb_evolution_fixture() as s')).rows[0].s;
 for(const db of [a,b]){await db.query("select set_config('request.jwt.claim.sub',$1,false)",[owner]);await db.query('set role authenticated');}
 const call=async(db,revision=null,state=null)=>(await db.query('select public.rb_evolution_cloud_sync($1,$2,$3::jsonb) as r',[owner,revision,state?JSON.stringify(state):null])).rows[0].r;
 let replies=await Promise.all([call(a,0,fresh),call(b,0,fresh)]);assert.equal(replies.filter(x=>x.accepted).length,1,'Two initial imports cannot overwrite each other');
 const initial=await call(a);assert.equal(initial.revision,1);
 const first=structuredClone(fresh),second=structuredClone(fresh);first.progress.xp['gold-sentinel']=2;second.progress.xp['storm-heir']=2;
 replies=await Promise.all([call(a,1,first),call(b,1,second)]);assert.equal(replies.filter(x=>x.accepted).length,1,'Same revision writes have one winner');
 const latest=await call(b);assert.equal(latest.revision,2);assert.equal(latest.state.progress.xp['gold-sentinel']+latest.state.progress.xp['storm-heir'],2);
 console.log('HERO_EVOLUTION_CLOUD_CONCURRENT_DB_PASS competing initial inserts and same-revision updates admit exactly one transaction');
}finally{await Promise.allSettled([admin.end(),a.end(),b.end()]);}
