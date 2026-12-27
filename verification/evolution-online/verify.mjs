import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {build} from 'esbuild';
const require=createRequire(resolve(process.env.RB_BROWSER_PREFIX??'.','package.json'));
const {PGlite}=require('@electric-sql/pglite');
const db=new PGlite();
const ids=Array.from({length:5},(_,i)=>'00000000-0000-4000-8000-'+String(i+101).padStart(12,'0'));
const [alice,bob,outsider,mobileA,mobileB]=ids;
const roster=['gold-sentinel','storm-heir','pyre-drake'],other=['azure-oath','iron-vesper','aqua-wyvern'];
let browser;
const rpc=async(id,name,args,claims='{}')=>db.transaction(async tr=>{
 await tr.exec(id?'set local role authenticated':'set local role anon');
 await tr.query("select set_config('request.jwt.claim.sub',$1,true),set_config('request.jwt.claims',$2,true)",[id??'',claims]);
 const params=args.map((_,i)=>'$'+(i+1)).join(',');
 return (await tr.query('select public.'+name+'('+params+') result',args)).rows[0].result;
});
const duel=(id,op,code=null,team=null,move=null,rev=null,claims='{}')=>rpc(id,'rb_evolution_duel_v1',[op,code,team,move,rev],claims);
const ranked=(id,op,code=null,team=null,move=null,rev=null,claims='{}')=>rpc(id,'rb_evolution_ranked_v1',[op,code,team,move,rev],claims);
const trade=(id,op,code=null,offer=null,wanted=null,rev=null)=>rpc(id,'rb_evolution_trade_v1',[op,code,offer,wanted,rev]);
const save=(id,rev=null,state=null)=>rpc(id,'rb_evolution_cloud_sync',[id,rev,state]);
try{
 await db.exec(`create role anon;create role authenticated;create schema auth;
 create table auth.users(id uuid primary key); insert into auth.users values ${ids.map(x=>"('"+x+"')").join(',')};
 create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
 create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb,'{}') $$;
 grant usage on schema auth to authenticated,anon;grant execute on all functions in schema auth to authenticated,anon;`);
 await db.exec(readFileSync('supabase/migrations/20261226034900_v1_evolution_cloud_saves.sql','utf8'));
 await db.exec(readFileSync('supabase/migrations/20261226035000_v1_evolution_online_duels_trades.sql','utf8'));
 for(const migration of ['20261226151000_v1_evolution_single_starter.sql','20261226192000_v1_evolution_guardian_paths.sql','20261226202926_v1_evolution_level_curve.sql','20261226215251_v1_evolution_trained_duels.sql']) await db.exec(readFileSync('supabase/migrations/'+migration,'utf8'));
 const oldCells=(await db.query('select z,x,y from generate_series(0,19) z cross join generate_series(0,8) x cross join generate_series(0,6) y where rb_evolution_cloud.valid_tile(z,x,y)')).rows;
 await db.exec(readFileSync('supabase/migrations/20261226233346_v1_evolution_expedition_layouts.sql','utf8'));
 await db.exec(readFileSync('supabase/migrations/20261227155815_v1_evolution_ranked_matchmaking.sql','utf8'));
 const worldBundle=await build({entryPoints:['apps/web/src/pages/games/hero-expedition-engine.ts'],bundle:true,write:false,format:'esm'});
 const world=await import('data:text/javascript;base64,'+Buffer.from(worldBundle.outputFiles[0].text).toString('base64'));
 for(const row of (await db.query('select z,x,y,rb_evolution_cloud.valid_tile(z,x,y) valid from generate_series(0,19) z cross join generate_series(0,8) x cross join generate_series(0,6) y')).rows)
  assert.equal(row.valid,Boolean(world.openTile(world.createMap(row.z),row.x,row.y)));
 for(const {z,x,y} of oldCells)assert.ok(world.openTile(world.createMap(z),x,y));
 assert.equal((await db.query("select has_function_privilege('authenticated','rb_evolution_cloud.valid_tile(integer,integer,integer)','EXECUTE') allow")).rows[0].allow,false);
 console.log('EVOLUTION_CHAPTER_DB_PASS 1260 client/SQL tile checks; legacy coordinates preserved and private validator unchanged');
 // Exact SQL catalog parity to full 60-character Mega arsenals.
 const js=await build({stdin:{contents:'export * from "./apps/web/src/pages/games/hero-evolution-engine.ts"; export * from "./apps/web/src/pages/games/hero-evolution-arts.ts";',resolveDir:process.cwd()},bundle:true,write:false,format:'esm'});
 const e=await import('data:text/javascript;base64,'+Buffer.from(js.outputFiles[0].text).toString('base64'));
 const catalog=(await db.query('select id,meta from rb_evolution_online.catalog order by id')).rows;
 assert.equal(catalog.length,60);
 for(const row of catalog){
  const s=e.species(row.id);assert.ok(s);assert.deepEqual(row.meta.unit,e.makeUnit(s.id,3));assert.equal(Object.keys(row.meta.moves).length,10);
  for(const slot of e.TECHNIQUE_SLOTS){const m=e.techniqueFor(s,slot),x=row.meta.moves['move:'+slot];for(const k of ['cost','power','pierce','priority','effects'])assert.deepEqual(x[k],m[k]);assert.equal(x.name,m.shortName);}
  for(const tier of [1,2,3]){const m=e.artFor(s,tier),x=row.meta.moves['art:'+tier];for(const k of ['name','cost','power','pierce','priority','effects'])assert.deepEqual(x[k],m[k]);}
 }
 // Resolve every legal move on the actual private SQL executor, not just its
 // catalog. Normalize each actor to full focus and a living rival.
 const every=(await db.query(`with cases as (
 select c.id,k, jsonb_build_object('status','playing','rev',1,'turn',0,
 'teams',jsonb_build_array(jsonb_build_array(c.meta->'unit'),jsonb_build_array(r.meta->'unit')),
 'focus',jsonb_build_array(6,6),'active',jsonb_build_array(0,0),'deadline',999999,'winner',null,'last',null) as state,
 (r.meta#>>'{unit,hp}')::integer original_hp
 from rb_evolution_online.catalog c cross join lateral jsonb_object_keys(c.meta->'moves') k
 join rb_evolution_online.catalog r on r.id='gold-sentinel'),
 outcomes as materialized(select id,k,original_hp,rb_evolution_online.act(state,0,k,123456) x from cases)
 select id,k,(x->>'rev')::integer rev,(x#>>'{teams,0,0,guard}')::boolean guarded,(x#>>'{teams,0,0,megaUsed}')::boolean mega,
 (x#>>'{teams,1,0,hp}')::integer hp,original_hp from outcomes`)).rows;
 assert.equal(every.length,600);
 for(const row of every){assert.equal(row.rev,2,row.id+' '+row.k);if(row.k==='guard')assert.equal(row.guarded,true);else assert.ok(row.hp<row.original_hp,row.id+' '+row.k+' must actually damage');if(row.k==='art:3')assert.equal(row.mega,true);}
 for(const table of ['catalog','duels','trades']){
  const grants=(await db.query("select has_table_privilege('authenticated',$1,'select,insert,update,delete,truncate') tbl,relrowsecurity rls from pg_class where oid=$1::regclass",['rb_evolution_online.'+table])).rows[0];assert.deepEqual(grants,{tbl:false,rls:true});
 }
 for(const method of ['rb_evolution_duel_v1','rb_evolution_trade_v1']){
  const p=(await db.query('select prosecdef from pg_proc where proname=$1',[method])).rows[0];assert.equal(p.prosecdef,false);
 }
 await assert.rejects(duel(null,'health'),/permission denied/);await assert.rejects(trade(null,'health'),/permission denied/);
 assert.deepEqual(await duel(alice,'health',null,null,null,null,'{"is_anonymous":true}'),{ok:false,reason:'sign-in'});
 assert.deepEqual(await duel(alice,'create',null,[roster[0],roster[0],roster[1]]),{ok:false,reason:'invalid-team'});
 assert.deepEqual(await duel(alice,'create',null,[roster[0],roster[1],'forged-character']),{ok:false,reason:'invalid-team'});
 let a=await duel(alice,'create',null,roster),code=a.code;
 assert.match(code,/^[A-F0-9]{16}$/);assert.equal(a.status,'waiting');assert.equal((await duel(alice,'create',null,other)).code,code);
 assert.deepEqual(await duel(outsider,'state',code),{ok:false,reason:'unavailable'});
 let b=await duel(bob,'join',code,other);assert.equal(b.status,'playing');assert.equal(b.seat,1);
 assert.deepEqual(await duel(outsider,'join',code,other),{ok:false,reason:'unavailable'});
 const actor=b.turn===0?alice:bob,waiting=b.turn===0?bob:alice;
 const unchanged=await duel(waiting,'move',code,null,'strike',b.rev);assert.equal(unchanged.rev,b.rev);
 assert.equal((await duel(actor,'move',code,null,'art:3',b.rev)).rev,b.rev,'insufficient focus cannot use mega');
 assert.equal((await duel(actor,'move',code,null,'move:99',b.rev)).rev,b.rev,'forged move denied');
 assert.equal((await duel(actor,'move',code,null,'master:1',b.rev)).rev,b.rev,'campaign mastery unavailable in normalized duel');
 const first=await duel(actor,'move',code,null,'strike',b.rev);assert.equal(first.rev,b.rev+1);assert.equal(first.focus[b.turn],4);assert.equal(first.last.move,'strike');
 assert.equal(first.last.events[0].kind,'hit');assert.ok(first.last.events[0].damage>0);
 assert.equal((await duel(actor,'move',code,null,'strike',b.rev)).rev,first.rev,'stale/idempotent submission');
 assert.deepEqual((await duel(waiting,'resume')).teams,first.teams);
 const guarded=await duel(waiting,'move',code,null,'guard',first.rev);assert.equal(guarded.rev,first.rev+1);assert.equal(guarded.focus[1-b.turn],5);
 const swap=await duel(actor,'move',code,null,'swap:1',guarded.rev);assert.equal(swap.active[b.turn],1);assert.equal(swap.rev,guarded.rev+1);
 const leave=await duel(waiting,'leave',code);assert.equal(leave.status,'complete');assert.equal(leave.winner,b.turn);
 assert.equal((await duel(waiting,'leave',code)).rev,leave.rev);
 assert.equal((await duel(actor,'state',code)).winner,b.turn);
 const next=await duel(alice,'create',null,roster),joined=await duel(bob,'join',next.code,other);
 await db.query("update rb_evolution_online.duels set state=jsonb_set(state,'{deadline}','1') where code=$1",[next.code]);
 const expired=await duel(alice,'state',next.code);assert.equal(expired.status,'complete');assert.equal(expired.winner,1-joined.turn);
 const privateRead=()=>db.transaction(async tr=>{await tr.exec('set local role authenticated');await tr.query('select * from rb_evolution_online.duels');});
 await assert.rejects(privateRead(),/permission denied/);
 // Real cloud RPC and two independent authenticated account checkpoints.
 const payload=(id,xp)=>{const p=e.starterProgress();p.xp[id]=xp;return {progress:p,expedition:{version:1,records:{}}};};
 const originalA=payload('iron-vesper',36),originalB=payload('azure-oath',64);
 assert.equal((await save(alice,0,originalA)).revision,1);assert.equal((await save(bob,0,originalB)).revision,1);
 assert.deepEqual(await trade(alice,'create',null,'gold-sentinel','azure-oath'),{ok:false,reason:'ineligible'});
 assert.deepEqual(await trade(alice,'create',null,'azure-oath','iron-vesper'),{ok:false,reason:'ineligible'});
 let t=await trade(alice,'create',null,'iron-vesper','azure-oath');
 assert.equal(t.status,'waiting');assert.equal(t.offeredXp,36);assert.equal(t.requestedXp,null);assert.equal((await trade(alice,'confirm',t.code,null,null,t.rev)).status,'waiting');
 assert.deepEqual(await trade(outsider,'state',t.code),{ok:false,reason:'unavailable'});
 assert.deepEqual(await trade(outsider,'join',t.code),{ok:false,reason:'save-first'});
 t=await trade(bob,'join',t.code);assert.equal(t.status,'confirm');assert.equal(t.offeredXp,36);assert.equal(t.requestedXp,64);assert.deepEqual(t.confirmed,[false,false]);
 assert.equal((await trade(alice,'confirm',t.code,null,null,t.rev-1)).rev,t.rev,'stale confirmation');
 t=await trade(alice,'confirm',t.code,null,null,t.rev);assert.deepEqual(t.confirmed,[true,false]);
 assert.deepEqual((await save(alice)).state,originalA,'single confirmation must not transfer');
 t=await trade(bob,'confirm',t.code,null,null,t.rev);assert.equal(t.status,'complete');
 const afterA=await save(alice),afterB=await save(bob);assert.equal(afterA.revision,2);assert.equal(afterB.revision,2);
 assert.equal(afterA.state.progress.xp['azure-oath'],64);assert.equal(afterB.state.progress.xp['iron-vesper'],36);
 assert.equal(afterA.state.progress.xp['iron-vesper'],undefined);assert.equal(afterB.state.progress.xp['azure-oath'],undefined);
 assert.deepEqual(afterA.blocked_species,['iron-vesper']);assert.deepEqual(afterB.blocked_species,['azure-oath']);
 assert.equal((await trade(bob,'confirm',t.code,null,null,t.rev)).rev,t.rev);assert.equal((await save(bob)).revision,2);
 assert.equal((await save(alice,1,originalA)).accepted,false,'stale prior revision');
 const forged=structuredClone(afterA.state);forged.progress.xp['iron-vesper']=36;
 assert.equal((await save(alice,2,forged)).accepted,false,'fresh revision cannot resurrect traded creature');
 // A changed revision after first confirmation forces fresh mutual consent.
 let back=await trade(alice,'create',null,'azure-oath','iron-vesper');back=await trade(bob,'join',back.code);
 back=await trade(alice,'confirm',back.code,null,null,back.rev);
 const updated=structuredClone(afterA.state);updated.progress.xp['gold-sentinel']=2;assert.equal((await save(alice,2,updated)).revision,3);
 const reset=await trade(bob,'confirm',back.code,null,null,back.rev);assert.equal(reset.reason,'save-changed');assert.deepEqual(reset.confirmed,[false,false]);
 back=await trade(bob,'confirm',back.code,null,null,reset.rev);back=await trade(alice,'confirm',back.code,null,null,back.rev);
 assert.equal(back.status,'complete');assert.deepEqual((await save(alice)).blocked_species,['azure-oath']);assert.equal((await save(alice)).state.progress.xp['iron-vesper'],36);
 assert.equal((await save(alice)).state.progress.xp['gold-sentinel'],2);
 const cancelled=await trade(alice,'create',null,'iron-vesper','azure-oath');assert.equal((await trade(alice,'cancel',cancelled.code)).status,'cancelled');
 // Earned modes use only own saved roster and server-derived stats.
 const trained=(id,op,code=null,team=null,move=null,rev=null)=>duel(id,'trained-'+op,code,team,move,rev);
 const trainedPayload=(id,xp,path=false)=>{const progress=e.chooseStarter(id);progress.xp[id]=xp;if(path)progress.paths={[id]:'guardian'};return {progress,expedition:{version:1,records:{}}};};
 const allLevels=[1,17,18,36,37,64,65,90,91,95,100];
 for(const level of allLevels){
  const p={...e.starterProgress(),xp:Object.fromEntries(e.ROSTER.map(s=>[s.id,level-1])),paths:level>=37?Object.fromEntries(e.MONSTER_STARTERS.map(id=>[id,'guardian'])):undefined};
  await db.query("insert into rb_evolution_cloud.progress(user_id,revision,state) values($1,1,$2) on conflict(user_id) do update set state=excluded.state",[outsider,{progress:p,expedition:{version:1,records:{}}}]);
  await db.query("select set_config('request.jwt.claim.sub',$1,false)",[outsider]);
  const units=(await db.query("with roster as (select id,meta,rb_evolution_online.trained_team(array[id],$1::uuid)->0 as unit from rb_evolution_online.catalog) select id,unit,(select jsonb_object_agg(cmd,move) from (select cmd,rb_evolution_online.trained_move(unit,meta,cmd) as move from unnest(array['strike','guard','signature','move:1','move:2','move:3','move:4','art:1','art:2','art:3','master:1','master:2','master:3']) cmd) a where move is not null) moves from roster",[outsider])).rows;
  assert.equal(units.length,60);
  for(const row of units){
   const u=e.makePartnerUnit(p,row.id),spec=e.species(row.id);assert.deepEqual(row.unit,u,row.id+' level '+level+' exact earned stats');
   const expected=['strike','guard','signature'];
   for(const slot of e.TECHNIQUE_SLOTS){const m=e.techniqueFor(spec,slot,u.path);if(u.stage>=m.stage){expected.push('move:'+slot);const move=row.moves['move:'+slot];for(const k of ['cost','power','pierce','effects'])assert.deepEqual(move[k],m[k]);assert.equal(move.name,m.shortName);}}
   for(const tier of [1,2,3])if(u.stage>=tier){expected.push('art:'+tier);const m=e.artFor(spec,tier,u.path),move=row.moves['art:'+tier];for(const k of ['cost','power','pierce','effects'])assert.deepEqual(move[k],m[k]);assert.equal(move.name.split(' · ').at(-1),m.name.split(' · ').at(-1));}
   for(const a of e.masteryArts(row.id,u.path))if(level>=a.xp+1)expected.push('master:'+a.tier);
   assert.deepEqual(Object.keys(row.moves).sort(),expected.sort(),row.id+' level '+level+' exact unlocked arsenal');
  }
 }
 await db.query("select set_config('request.jwt.claim.sub',$1,false)",[alice]);
 assert.equal((await db.query("select rb_evolution_online.trained_team(array['pyre-drake'],$1::uuid) team",[outsider])).rows[0].team,null,'cross-owner snapshot denied');
 // Independent executor: every species can use each of the 3 eligible mastery arts,
 // with exact unlock, one-use and focus enforcement; guard/swap/normal practice retained.
 await db.query("select set_config('request.jwt.claim.sub',$1,false)",[outsider]);
 const masteryUnits=(await db.query("select id,meta,rb_evolution_online.trained_team(array[id],$1::uuid)->0 unit from rb_evolution_online.catalog",[outsider])).rows;
 for(const row of masteryUnits){
  const target=masteryUnits.find(x=>x.id==='gold-sentinel').unit;
  const makeState=(own,focus=6)=>({format:'trained',status:'playing',rev:1,turn:0,teams:[[own],[target]],focus:[focus,6],active:[0,0],deadline:999999,winner:null,last:null});
  for(const tier of [1,2,3]){
   const command='master:'+tier,state=makeState(row.unit);
   const apply=async s=>(await db.query('select rb_evolution_online.act($1,0,$2,123456) x',[s,command])).rows[0].x;
   const out=await apply(state);
   assert.equal(out.rev,2,row.id+' '+command);assert.equal(out.focus[0],6-(3+tier));assert.equal(out.teams[0][0].masterUsed[0],tier);assert.ok(out.teams[1][0].hp<target.hp);assert.match(out.last.label,/Mastery/);
   assert.deepEqual(await apply({...out,turn:0,focus:[6,6]}),{...out,turn:0,focus:[6,6]},'mastery cannot repeat');
   const low=makeState({...row.unit,level:[90,94,99][tier-1]},6);assert.deepEqual(await apply(low),low,'level gate');
   const noFocus=makeState(row.unit,2);assert.deepEqual(await apply(noFocus),noFocus,'focus gate');
  }
 }
 // Actual authenticated requests: new one-creature party, real levels, no arbitrary roster.
 const one=trainedPayload('pyre-drake',99,true),two=trainedPayload('aqua-wyvern',16);
 const trainSave=async(id,payload)=>{const prior=await save(id);const n=structuredClone(prior.state);Object.assign(n.progress.xp,payload.progress.xp);n.progress.party=payload.progress.party;n.progress.paths=payload.progress.paths??{};if(!Object.keys(n.progress.paths).length)delete n.progress.paths;return await save(id,prior.revision,n);};
 assert.equal((await trainSave(alice,one)).accepted,true);assert.equal((await trainSave(bob,two)).accepted,true);
 const checkpointA=await save(alice),checkpointB=await save(bob);
 assert.equal((await trained(alice,'create',null,['unknown'])).reason,'invalid-trained-team');
 assert.equal((await trained(alice,'create',null,['pyre-drake','pyre-drake'])).reason,'invalid-trained-team');
 assert.equal((await trained(bob,'create',null,['dune-fang'])).reason,'invalid-trained-team');
 let td=await trained(alice,'create',null,['pyre-drake']);assert.equal(td.format,'trained');assert.equal(td.teams[0].length,1);assert.equal(td.teams[0][0].level,100);assert.equal(td.teams[0][0].path,'guardian');
 assert.equal((await duel(bob,'join',td.code,other)).reason,'wrong-format');assert.equal((await duel(alice,'resume')).reason,'active-other-mode');assert.equal((await trained(outsider,'state',td.code)).reason,'unavailable');
 td=await trained(bob,'join',td.code,['aqua-wyvern']);assert.equal(td.status,'playing');assert.equal(td.teams[1][0].stage,0);assert.equal(td.teams[1][0].level,17);
 if(td.turn===0)td=await trained(alice,'move',td.code,null,'guard',td.rev);
 assert.equal((await trained(bob,'move',td.code,null,'art:1',td.rev)).rev,td.rev,'rookie art gate');
 assert.equal((await trained(bob,'move',td.code,null,'swap:2',td.rev)).rev,td.rev,'no phantom reserve');
 td=await trained(bob,'move',td.code,null,'guard',td.rev);
 if(td.focus[0]<4){td=await trained(alice,'move',td.code,null,'guard',td.rev);td=await trained(bob,'move',td.code,null,'guard',td.rev);}
 const priorHp=td.teams[1][0].hp;
 td=await trained(alice,'move',td.code,null,'master:1',td.rev);assert.equal(td.teams[0][0].masterUsed[0],1);assert.ok(td.teams[0][0].shield>0);assert.ok(td.teams[1][0].hp<priorHp);
 assert.deepEqual((await trained(alice,'resume')).teams,td.teams);
 await trained(bob,'leave',td.code);
 assert.deepEqual((await save(alice)).state,checkpointA.state);assert.deepEqual((await save(bob)).state,checkpointB.state);
 console.log('EVOLUTION_TRAINED_DB_PASS 660 exact server level stats, 180 mastery abilities, all unlock/focus/reuse gates, Guardian bonds, one-creature roster, ownership, format isolation, actual authenticated turns and untouched checkpoints');
 console.log('EVOLUTION_ONLINE_DB_PASS: 60 exact Mega rosters, 420 technique/art definitions and 600 executed attacks/guards, private RLS/ACL, two accounts, invalid moves, server-owned turns and HP, stale replay, reconnect, timeout, forfeit, mutual cloud trade, revision conflict, tombstones and trade-back');
 { // Real normalized ranked matchmaking, no private invites or fake rivals.
 assert.equal((await ranked(alice,'health')).ready,true);
 assert.equal((await ranked(alice,'health',null,null,null,null,'{"is_anonymous":true}')).reason,'sign-in');
 await assert.rejects(()=>ranked(null,'ladder'));
 for(const t of ['ranked_rating','ranked_queue','ranked_matches'])assert.equal((await db.query("select has_table_privilege('authenticated','rb_evolution_online."+t+"','SELECT') allow")).rows[0].allow,false);
 assert.equal((await ranked(alice,'create',null,['pyre-drake','pyre-drake','aqua-wyvern'])).reason,'invalid-team');
 assert.equal((await ranked(alice,'create',null,roster)).queued,true);
 assert.equal((await ranked(alice,'cancel')).queued,false);
 assert.equal((await ranked(alice,'create',null,roster)).queued,true);
 let rankedMatch=await ranked(bob,'create',null,other);assert.equal(rankedMatch.status,'playing');assert.equal(rankedMatch.ranked,true);assert.equal(rankedMatch.rating,1000);
 const rankedCode=rankedMatch.code;assert.equal((await ranked(alice,'resume')).code,rankedCode);assert.equal((await ranked(outsider,'state',rankedCode)).reason,'unavailable');
 assert.equal((await ranked(alice,'create',null,other)).code,rankedCode);
 const actor=rankedMatch.turn===0?alice:bob,waiting=actor===alice?bob:alice;
 assert.equal((await ranked(waiting,'move',rankedCode,null,'strike',rankedMatch.rev)).rev,rankedMatch.rev);
 const revised=await ranked(actor,'move',rankedCode,null,'strike',rankedMatch.rev);assert.equal(revised.rev,rankedMatch.rev+1);
 assert.ok(revised.teams[1-rankedMatch.turn][0].hp<rankedMatch.teams[1-rankedMatch.turn][0].hp);
 assert.equal((await ranked(actor,'move',rankedCode,null,'strike',rankedMatch.rev)).rev,revised.rev);
 const defeat=await ranked(alice,'leave',rankedCode);assert.equal(defeat.winner,1);assert.equal(defeat.rating,988);assert.equal(defeat.ratingChange,-12);
 const victory=await ranked(bob,'state',rankedCode);assert.equal(victory.rating,1012);assert.equal(victory.ratingChange,12);
 assert.equal((await ranked(alice,'state',rankedCode)).rating,988,'no duplicate rating settlement');
 const board=await ranked(alice,'ladder');assert.equal(board.ladder.length,2);assert.equal(board.ladder[0].rating,1012);assert.equal(board.ladder[0].wins,1);assert.ok(board.ladder.every(x=>/^Trainer-[A-F0-9]{12}$/.test(x.tag)&&!('user_id' in x)));
 assert.deepEqual((await save(alice)).state,checkpointA.state);assert.deepEqual((await save(bob)).state,checkpointB.state);
 assert.equal((await ranked(alice,'create',null,roster)).queued,true);
 assert.equal((await ranked(bob,'create',null,other)).queued,true,'immediate rematch cooldown');
 await ranked(bob,'cancel');
 let next=await ranked(outsider,'create',null,other);assert.equal(next.status,'playing');
 await db.query("update rb_evolution_online.ranked_matches set state=jsonb_set(state,'{deadline}','0'::jsonb) where code=$1",[next.code]);
 const expired=await ranked(alice,'state',next.code);assert.equal(expired.status,'complete');assert.equal(expired.last.move,'timeout');
 assert.equal((await ranked(alice,'state',next.code)).rating,expired.rating);
 assert.equal((await ranked(bob,'create',null,other)).queued,true);
 await db.query("update rb_evolution_online.ranked_queue set expires_at=clock_timestamp()-interval '1 second' where user_id=$1",[bob]);
 assert.equal((await ranked(bob,'state')).reason,'unavailable','expired queue cannot create phantom match');
 console.log('EVOLUTION_RANKED_DB_PASS anonymous and outsider rejection, normalized real pairing, turn/revision protection, reconnect, Elo exactly once, privacy and untouched campaign'); }
 if(process.env.RB_EVO_ONLINE_DB_ONLY==='1')process.exitCode=0;
 else {
  // Real mobile module through two distinct browser contexts. HTTP routes
  // translate the existing Supabase contract to the same isolated DB.
  const {chromium}=require('playwright');
  const harness=`import {mountEvolutionOnline} from './apps/web/src/pages/games/hero-evolution-online.ts';import {starterProgress} from './apps/web/src/pages/games/hero-evolution-engine.ts';import './apps/web/src/pages/games/hero-evolution.css';let progress=starterProgress();const actor=window.fixtureActor;progress.xp[actor==='${mobileA}'?'iron-vesper':'azure-oath']=actor==='${mobileA}'?36:64;const host=document.querySelector('#evoOnline');mountEvolutionOnline(host,{getProgress:()=>progress,onEnter:()=>{},onExit:()=>{},beforeTrade:async()=>{const x=await fetch('/fixture-save',{method:'POST'}).then(r=>r.json());progress=x.state.progress;return true;},onTradeComplete:async()=>{const x=await fetch('/fixture-save',{method:'POST'}).then(r=>r.json());progress=x.state.progress;document.body.dataset.received=Object.keys(progress.xp).join(',');return true;}});`;
  const bundle=await build({stdin:{contents:harness,resolveDir:process.cwd()},bundle:true,write:false,format:'esm',loader:{'.css':'empty'},plugins:[{name:'evo-rpc-fixture',setup(p){
   p.onResolve({filter:/supabase\/client$/},()=>({path:'fixture',namespace:'fixture'}));p.onLoad({filter:/.*/,namespace:'fixture'},()=>({contents:`
   export const supabase={auth:{getUser:async()=>{await new Promise(resolve=>setTimeout(resolve,120));return {data:{user:window.fixtureActor?{id:window.fixtureActor}:null}}},onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})},rpc(name,payload){return{async abortSignal(signal){const r=await fetch('/fixture-rpc',{method:'POST',body:JSON.stringify({name,payload}),signal});return r.ok?{data:await r.json(),error:null}:{data:null,error:true}}}}};`}));
  }}]});
  const css=['apps/web/src/pages/games/hero-evolution.css','apps/web/src/pages/games/hero-evolution-online.css'].map(p=>readFileSync(p,'utf8')).join('\n');
  const errors=[];const origin='https://evo-fixture.invalid';
  browser=await chromium.launch({headless:true,...(process.env.RB_EVO_CHROMIUM?{executablePath:process.env.RB_EVO_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']}: {})});
  async function load(id,width,url='/hero-villain-showdown.html'){
   const ctx=await browser.newContext({viewport:{width,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block',reducedMotion:'reduce'});
   await ctx.addInitScript(who=>{window.fixtureActor=who;},id);
   await ctx.route('**/*',async route=>{
    const req=route.request(),u=new URL(req.url());if(u.origin!==origin)return route.abort();
    if(u.pathname==='/app.js')return route.fulfill({contentType:'text/javascript',body:bundle.outputFiles[0].text});
    if(u.pathname==='/app.css')return route.fulfill({contentType:'text/css',body:css});
    if(u.pathname==='/fixture-save')return route.fulfill({json:await save(id)});
    if(u.pathname==='/fixture-rpc'){const {name,payload:p}=req.postDataJSON();try{return route.fulfill({json:name==='rb_evolution_ranked_v1'?await ranked(id,p.p_op,p.p_code,p.p_team,p.p_move,p.p_revision):name==='rb_evolution_duel_v1'?await duel(id,p.p_op,p.p_code,p.p_team,p.p_move,p.p_revision):await trade(id,p.p_op,p.p_code,p.p_offer,p.p_request,p.p_revision)});}catch(err){return route.fulfill({status:400,json:{message:String(err.message)}});}}
    if(req.resourceType()==='document')return route.fulfill({contentType:'text/html',body:'<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/app.css"><main class="evo-shell"><div id="evoOnline"></div></main><script type="module" src="/app.js"></script>'});
    return route.abort();
   });
   const page=await ctx.newPage();page.setDefaultTimeout(12000);page.on('pageerror',e=>errors.push(e.message));await page.goto(origin+url);await page.locator('#evoTrainerDuel').waitFor();return {page,ctx};
  }
  await save(mobileA,0,originalA);await save(mobileB,0,originalB);
  const x=await load(mobileA,320),y=await load(mobileB,390);
  await x.page.locator('#evoTrainerDuel').tap();await x.page.locator('#eoCreate').tap();
  const dc=await x.page.locator('#eoShareCode').inputValue();assert.match(dc,/^[A-F0-9]{16}$/);
  await y.page.locator('#evoTrainerDuel').tap();await y.page.locator('#eoCode').fill(dc);await y.page.locator('#eoJoin').tap();
  await x.page.locator('.eo-moves').waitFor();await y.page.locator('.eo-moves').waitFor();
  for(const {page} of [x,y]){
   const arena=page.locator('.eo-arena'),top=(await arena.boundingBox()).y;
   assert.ok(await arena.evaluate(el=>{const r=el.getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight+1;}));
   await page.locator('.eo-move-scroll').evaluate(el=>el.scrollTop=el.scrollHeight);
   assert.equal((await arena.boundingBox()).y,top,'online arena stays visible while browsing techniques');
   assert.ok(await page.locator('#eoLeave').evaluate(el=>{const r=el.getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight+1;}));
   await page.locator('.eo-move-scroll').evaluate(el=>el.scrollTop=0);
  }
  console.log('EVOLUTION_ONLINE_PORTRAIT_CONTROLS_PASS actual 320/390px online arena and forfeit stay visible');
  const state=await duel(mobileA,'state',dc);const active=state.turn===0?x:y,passive=state.turn===0?y:x;
  await active.page.locator('[data-eo-move=strike]').tap();await active.page.locator('.eo-fx [data-motion=dash]').waitFor();await passive.page.waitForFunction(()=>document.querySelector('.eo-battle-header b')?.textContent==='YOUR TURN');
  assert.ok(await passive.page.locator('.eo-event').textContent().then(s=>s.includes('Strike')));
  await passive.page.reload();await passive.page.locator('#evoTrainerDuel').tap();await passive.page.locator('[data-eo-move=guard]').tap();await passive.page.locator('.eo-fx [data-motion=guard]').waitFor();
  await active.page.waitForFunction(()=>document.querySelector('.eo-battle-header b')?.textContent==='YOUR TURN');
  assert.ok(await active.page.evaluate(()=>document.documentElement.scrollWidth-innerWidth<=2));assert.ok(await passive.page.evaluate(()=>document.documentElement.scrollWidth-innerWidth<=2));
  await active.page.locator('#eoLeave').tap();await passive.page.locator('#eoNew').waitFor();await active.page.locator('#eoBack').tap();await passive.page.locator('#eoBack').tap();
  await x.page.locator('#evoTrainerTrade').tap();await x.page.locator('#eoOffer').selectOption('iron-vesper');await x.page.locator('#eoRequest').selectOption('azure-oath');await x.page.locator('#eoCreate').tap();const tc=await x.page.locator('#eoShareCode').inputValue();
  await y.page.locator('#evoTrainerTrade').tap();await y.page.locator('#eoCode').fill(tc);await y.page.locator('#eoJoin').tap();
  await x.page.waitForFunction(()=>document.querySelector('#eoBody')?.textContent?.includes('Mega · 64 evolution XP'));
  try{await x.page.locator('#eoConfirm').tap();}catch(e){console.error('TRADE JOIN DIAGNOSTIC',await x.page.locator('#eoStatus').textContent(),await y.page.locator('#eoStatus').textContent(),await trade(mobileA,'state',tc),await x.page.locator('#eoBody').textContent(),await y.page.locator('#eoBody').textContent());throw e;}await y.page.waitForFunction(()=>document.querySelector('#eoBody')?.textContent?.includes('Friend confirmed ✓'));await y.page.locator('#eoConfirm').tap();
  await x.page.waitForFunction(()=>document.body.dataset.received?.includes('azure-oath'));await y.page.waitForFunction(()=>document.body.dataset.received?.includes('iron-vesper'));
  assert.equal(await x.page.locator('.eo-panel h4').textContent(),'Exchange committed');assert.equal(await y.page.locator('.eo-panel h4').textContent(),'Exchange committed');assert.deepEqual(errors,[]);
  await x.page.locator('#eoBack').tap();await y.page.locator('#eoBack').tap();
  assert.equal((await trainSave(mobileA,trainedPayload('pyre-drake',99,true))).accepted,true);
  assert.equal((await trainSave(mobileB,trainedPayload('aqua-wyvern',99))).accepted,true);
  await x.page.locator('#evoTrainedDuel').tap();await x.page.locator('#eoCreate').waitFor();await x.page.locator('#eoTeam0').selectOption('pyre-drake');await x.page.locator('#eoTeam1').selectOption('');await x.page.locator('#eoTeam2').selectOption('');await x.page.locator('#eoCreate').tap();
  const tc2=await x.page.locator('#eoShareCode').inputValue();assert.match(tc2,/^[A-F0-9]{16}$/);
  await y.page.locator('#evoTrainedDuel').tap();await y.page.locator('#eoTeam0').selectOption('aqua-wyvern');await y.page.locator('#eoTeam1').selectOption('');await y.page.locator('#eoTeam2').selectOption('');await y.page.locator('#eoCode').fill(tc2);await y.page.locator('#eoJoin').tap();
  await x.page.locator('.eo-moves').waitFor();await y.page.locator('.eo-moves').waitFor();
  assert.match(await x.page.locator('.evo-combatant.ally .evo-name').innerText(),/LV 100.*MASTERY MEGA.*GUARDIAN/s);
  assert.equal(await x.page.locator('[data-eo-move^=master]').count(),3);
  assert.equal(await x.page.locator('.evo-combatant.ally [data-evolution="4"]').count(),1);
  let mstate=await trained(mobileA,'state',tc2);const lead=mstate.turn===0?x:y,second=mstate.turn===0?y:x;
  await lead.page.locator('[data-eo-move=guard]').tap();
  await second.page.waitForFunction(()=>document.querySelector('.eo-battle-header b')?.textContent==='YOUR TURN');
  await second.page.locator('[data-eo-move=guard]').tap();
  await lead.page.waitForFunction(()=>document.querySelector('.eo-battle-header b')?.textContent==='YOUR TURN');
  await lead.page.locator('[data-eo-move="master:1"]').tap();await lead.page.locator('.eo-fx [data-effect=mega]').waitFor({state:'attached'});
  await second.page.waitForFunction(()=>document.querySelector('.eo-event')?.textContent?.includes('Mastery'));
  const post=await trained(mobileA,'state',tc2);assert.equal(post.teams[mstate.turn][0].masterUsed[0],1);assert.ok(post.teams[1-mstate.turn][0].hp<post.teams[1-mstate.turn][0].maxHp);
  await second.page.reload();await second.page.locator('#evoTrainedDuel').tap();await second.page.locator('.eo-moves').waitFor();assert.match(await second.page.locator('.eo-event').innerText(),/Mastery/);
  await second.page.locator('#eoLeave').tap();await lead.page.locator('#eoNew').waitFor();
  assert.ok(await x.page.evaluate(()=>document.documentElement.scrollWidth-innerWidth<=2));assert.ok(await y.page.evaluate(()=>document.documentElement.scrollWidth-innerWidth<=2));assert.deepEqual(errors,[]);
  console.log('EVOLUTION_TRAINED_BROWSER_PASS actual 320/390px accounts, owned roster, level 100 Guardian and Mastery graphics, guard, real cast and hit, reconnect and forfeit');
  await x.page.locator('#eoBack').tap();await y.page.locator('#eoBack').tap();
  await x.page.locator('#evoRankedDuel').tap();await x.page.locator('#eoCreate').tap();await x.page.locator('#eoQueueCancel').waitFor();
  await y.page.locator('#evoRankedDuel').tap();await y.page.locator('#eoCreate').tap();await x.page.locator('.eo-moves').waitFor();await y.page.locator('.eo-moves').waitFor();
  assert.equal(await x.page.locator('#eoShareCode').count(),0);assert.match(await x.page.locator('.eo-ranked-score').innerText(),/1000 RP/);
  const activeRank=await ranked(mobileA,'resume'),rankActor=activeRank.turn===activeRank.seat?x:y,rankPassive=rankActor===x?y:x;
  await rankActor.page.locator('[data-eo-move=strike]').tap();await rankPassive.page.waitForFunction(()=>document.querySelector('.eo-battle-header b')?.textContent==='YOUR TURN');
  await rankPassive.page.reload();await rankPassive.page.locator('#evoRankedDuel').tap();await rankPassive.page.locator('.eo-moves').waitFor();
  await rankPassive.page.locator('#eoLeave').tap();await rankActor.page.locator('#eoNew').waitFor();assert.match(await rankActor.page.locator('.eo-ranked-score').innerText(),/1012 RP/);
  await rankActor.page.locator('#eoNew').tap();await rankActor.page.locator('.eo-ladder').waitFor();await rankActor.page.waitForFunction(()=>document.querySelector('.eo-ladder')?.textContent?.includes('1012 RP'));
  assert.ok(await x.page.evaluate(()=>document.documentElement.scrollWidth-innerWidth<=2));assert.ok(await y.page.evaluate(()=>document.documentElement.scrollWidth-innerWidth<=2));assert.deepEqual(errors,[]);
  console.log('EVOLUTION_RANKED_BROWSER_PASS two actual 320/390px identities find opponent without code, strike, reconnect, forfeit and see persisted ladder');
  await x.ctx.close();await y.ctx.close();
  console.log('EVOLUTION_ONLINE_BROWSER_PASS: two mobile identities create/join/play/guard/reload/resume/forfeit, then mutually confirm and receive their account creatures; 320/390px no overflow');
 }
}finally{await browser?.close();await db.close();}
