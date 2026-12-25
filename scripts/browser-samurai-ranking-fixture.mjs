import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {validResultBody} from '../api/games/samurai-pixel-results.js';

const fixture='https://rb-browser-fixture.invalid';
const ids=['98fa0222-1111-4111-8111-111111111111','98fa0333-1111-4111-8111-111111111111'];
const setup=`create role anon; create role authenticated; create schema auth;
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 create function auth.jwt() returns jsonb language sql stable as $$select jsonb_build_object('is_anonymous',false)$$;`;
export async function createRankingFixture(origin,matchId,code){
 const {PGlite}=createRequire(resolve(process.env.RB_SQL_PREFIX??process.env.RB_BROWSER_PREFIX??'.','package.json'))('@electric-sql/pglite');
 const db=new PGlite(),sessions=ids.map(uid=>{
  const user={id:uid,aud:'authenticated',role:'authenticated',app_metadata:{},user_metadata:{}},exp=Math.floor(Date.now()/1000)+3600;
  const token=[{alg:'HS256',typ:'JWT'},{sub:uid,role:'authenticated',exp}].map(v=>Buffer.from(JSON.stringify(v)).toString('base64url')).join('.')+'.fixture';
  return {user,token,exp};
 });
 await db.exec(setup);
 for(const sql of ['20261220095000_samurai_private_pixel_matches.sql','20261224191800_samurai_public_matchmaking.sql','20261224203000_samurai_casual_results.sql'])await db.exec(readFileSync('supabase/recovery/'+sql,'utf8'));
 // Test fixture only: canonical public room with exact two admitted browser IDs.
 await db.query("insert into rb_samurai_net.matches(id,code,host_id,guest_id,queue_kind) values($1,$2,$3,$4,'public')",[matchId,code,...ids]);
 const requests=[];
 return {
  async seed(page,index){await page.addInitScript(({user,token,exp})=>localStorage.setItem('rich-bizness-auth',JSON.stringify({user,access_token:token,token_type:'bearer',refresh_token:'offline-fixture',expires_at:exp,expires_in:3600})),sessions[index]);},
  async route(route,index){
   const req=route.request(),u=new URL(req.url()),{user,token}=sessions[index];
   if(u.origin===origin&&u.pathname==='/api/games/samurai-pixel-results'){
    const body=req.postDataJSON();
    assert.equal(req.method(),'POST');assert.equal(req.headers().authorization,'Bearer '+token);assert.ok(validResultBody(body));
    const args=[body.action,body.matchId??null,body.hostHp??null,body.guestHp??null,body.run??null,body.round??null];
    if(body.action==='confirm')assert.equal(body.matchId,matchId);
    const response=await db.transaction(async tx=>{
     await tx.exec('set local role authenticated');
     await tx.query("select set_config('request.jwt.claim.sub',$1,true)",[user.id]);
     return (await tx.query('select public.rb_samurai_pixel_results($1,$2,$3,$4,$5,$6) as r',args)).rows[0].r;
    });
    requests.push({index,body,response});
    return route.fulfill({json:{ok:!response.error,...response},status:response.error?403:200});
   }
   if(u.origin===fixture){
    const reply=(json,status=200)=>route.fulfill({json,status,headers:{'access-control-allow-origin':origin,'access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,OPTIONS'}});
    if(req.method()==='OPTIONS')return reply({});
    if(u.pathname==='/auth/v1/user')return reply(user);
    const fn=u.pathname.split('/').pop();
    if(fn==='profiles')return reply({id:user.id,username:'fixture',display_name:'Fixture'});
    if(fn==='rb_samurai_career_sync')return reply({owner:user.id,state:{version:1,schools:{},focus:'fire'},revision:0,accepted:true});
    return reply([]);
   }
   return null;
  },
  async verify(){
   const rows=(await db.query('select * from rb_samurai_net.result_receipts')).rows;assert.equal(rows.length,1);
   assert.equal(rows[0].match_id,matchId);assert.equal(rows[0].queue_kind,'public');assert.equal(rows[0].counted,true);
   const votes=requests.filter(x=>x.body.action==='confirm');
   assert.equal(votes.length,3);assert.deepEqual(votes.map(v=>v.index),[0,1,0]);
   assert.deepEqual(votes.map(v=>v.response.state),['pending','agreed','agreed']);
   for(const v of votes.slice(1))assert.deepEqual(v.body,votes[0].body,'same exact wire result and round');
   assert.equal(rows[0].host_hp,0);assert.ok(rows[0].guest_hp>0);
  },
  close:()=>db.close()
 };
}
