import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
const {PGlite}=createRequire(resolve(process.env.RB_SQL_PREFIX??'.','package.json'))('@electric-sql/pglite');
const db=new PGlite();
try{
 await db.exec(`create role anon;create role authenticated;create schema auth;
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 create function auth.jwt() returns jsonb language sql stable as $$select jsonb_build_object('is_anonymous',current_setting('request.jwt.claim.anon',true)='true')$$;`);
 await db.exec(readFileSync('supabase/recovery/20261220095000_samurai_private_pixel_matches.sql','utf8'));
 const a='00000000-0000-4000-8000-000000000001',b='00000000-0000-4000-8000-000000000002',c='00000000-0000-4000-8000-000000000003';
 const call=async (user,action,code=null,anonymous=false)=>{
  await db.exec('set role authenticated');
  try{await db.query("select set_config('request.jwt.claim.sub',$1,false),set_config('request.jwt.claim.anon',$2,false)",[user,String(anonymous)]);
   return (await db.query('select public.rb_samurai_pixel_seat($1,$2) as r',[action,code])).rows[0].r;
  }finally{await db.exec('reset role')}
 };
 assert.equal((await call(a,'create',null,true)).error,'signin_required');
 const host=await call(a,'create');
 assert.equal(host.seat,'host');
 assert.match(host.code,/^[A-F0-9]{12}$/);
 assert.equal((await call(a,'create')).id,host.id);
 assert.equal((await call(c,'seat',host.code)).error,'unavailable','seat lookup cannot claim an invite');
 const guest=await call(b,'join',host.code);
 assert.equal(guest.seat,'guest');assert.equal(guest.id,host.id);
 assert.equal((await call(c,'join',host.code)).error,'unavailable');
 const recoveredHost=await call(a,'seat',host.code),recoveredGuest=await call(b,'seat',host.code);
 assert.deepEqual([recoveredHost.id,recoveredHost.code,recoveredHost.seat],[host.id,host.code,'host']);
 assert.deepEqual([recoveredGuest.id,recoveredGuest.code,recoveredGuest.seat],[host.id,host.code,'guest']);
 assert.equal((await call(c,'seat',host.code)).error,'unavailable');
 await db.exec('set role authenticated');
 await assert.rejects(db.query('select * from rb_samurai_net.matches'),/permission denied/);
 await assert.rejects(db.query('update rb_samurai_net.matches set guest_id=null'),/permission denied/);
 await db.exec('reset role;set role anon');
 await assert.rejects(db.query("select public.rb_samurai_pixel_seat('create',null)"),/permission denied/);
 await db.exec('reset role');
 await db.query('update rb_samurai_net.matches set expires_at=now()-interval \'1 second\' where id=$1',[host.id]);
 assert.equal((await call(b,'seat',host.code)).error,'unavailable');
 assert.equal((await call(a,'seat',host.code)).error,'unavailable');
 console.log('SAMURAI_PIXEL_SEATS_PASS: authenticated private two-seat invite, existing-seat refresh, outsider/anon denial, expiration and no direct table write.');
}finally{await db.close();}
