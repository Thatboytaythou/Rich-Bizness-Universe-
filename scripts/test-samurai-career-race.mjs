import pg from 'pg';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
const opt={host:'127.0.0.1',port:5432,user:'postgres',password:process.env.PGPASSWORD,database:'rb_havoc_career_fixture'};
const admin=new pg.Client(opt),a=new pg.Client(opt),b=new pg.Client(opt),owner='00000000-0000-4000-8000-000000000003';
try{
 await Promise.all([admin.connect(),a.connect(),b.connect()]);
 assert.equal((await admin.query('select current_database() as name')).rows[0].name,'rb_havoc_career_fixture');
 await admin.query('insert into auth.users(id) values($1)',[owner]);
 for(const db of [a,b]){await db.query("select set_config('request.jwt.claim.sub',$1,false)",[owner]);await db.query('set role authenticated');}
 const call=async(db,action,school=null,node=null,id=null)=>(await db.query('select public.rb_samurai_career_sync($1,$2,$3,$4,$5) as r',[owner,action,school,node,id])).rows[0].r;
 const duplicate=randomUUID();await Promise.all([call(a,'battle','fire',null,duplicate),call(b,'battle','fire',null,duplicate)]);
 for(let i=0;i<9;i++)await Promise.all([call(a,'battle','fire',null,randomUUID()),call(b,'battle','fire',null,randomUUID())]);
 await call(a,'battle','fire',null,randomUUID());
 let r=await call(b,'read');assert.equal(r.state.schools.fire.battles,20,'Concurrent rounds accumulate and duplicate credits once');
 await Promise.all([call(a,'learn','fire',0,randomUUID()),call(b,'learn','fire',0,randomUUID())]);
 r=await call(a,'read');assert.equal(r.state.schools.fire.skills,1,'Simultaneous same node spends only one point');
 const responses=await Promise.all([call(a,'learn','fire',1,randomUUID()),call(b,'learn','fire',2,randomUUID())]);
 assert.equal(responses.filter(x=>x.accepted).length,1,'Only one remaining point may be spent');
 r=await call(b,'read');assert.ok([3,5].includes(r.state.schools.fire.skills));
 console.log('SAMURAI_CAREER_CONCURRENT_DB_PASS distinct rounds, idempotent event, same-node race, final-point race');
}finally{await Promise.allSettled([admin.end(),a.end(),b.end()]);}
