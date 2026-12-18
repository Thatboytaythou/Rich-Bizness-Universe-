const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {PGlite} = require(process.env.RB_PGLITE_PATH || '@electric-sql/pglite');
const id = value => '00000000-0000-4000-8000-' + String(value).padStart(12,'0');

(async () => {
  const db = await PGlite.create('memory://');
  try {
    await db.exec(`
      create role anon nologin; create role authenticated nologin; create role service_role nologin;
      create table public.profiles(
        id uuid primary key, display_name text, username text, avatar_url text,
        account_status text, email text, balance_cents integer
      );
      create table public.user_settings(user_id uuid primary key,profile_visibility text);
      alter table public.profiles enable row level security;
      alter table public.user_settings enable row level security;
      create function public.rb_profile_universe_snapshot(uuid) returns jsonb
        language sql stable as $$ select '{"owner_only":true}'::jsonb $$;
      revoke all on function public.rb_profile_universe_snapshot(uuid) from public;
      grant execute on function public.rb_profile_universe_snapshot(uuid) to authenticated;
    `);
    for(const n of [1,2,3,4,5,6,7]){
      await db.query('insert into public.profiles values ($1,$2,$3,$4,$5,$6,$7)',[id(n),'Demo '+n,n===6?' ':'demo'+n,'/demo.png',n===5?'disabled':'active','private@example.invalid',2000]);
    }
    for(const [n,visibility] of [[1,'public'],[2,'followers'],[3,'private'],[5,'public'],[6,'public'],[7,null]]){
      await db.query('insert into public.user_settings values($1,$2)',[id(n),visibility]);
    }
    await db.exec(fs.readFileSync(path.join(__dirname,'public-card-proposal.sql'),'utf8'));
    const browse = (role,n) => db.transaction(async tx=>{
      await tx.exec('set local role '+role);
      return (await tx.query('select public.rb_shared_profile_card($1) as card',[id(n)])).rows[0].card;
    });
    for(const role of ['anon','authenticated']){
      assert.deepEqual(await browse(role,1),{display_name:'Demo 1',username:'demo1',avatar_url:'/demo.png'});
      for(const n of [2,3,4,5,6,7,8]) assert.equal(await browse(role,n),null);
    }
    const {rows:[acl]}=await db.query(`select
      has_function_privilege('anon','public.rb_profile_universe_snapshot(uuid)','execute') as guest_full,
      has_function_privilege('authenticated','public.rb_profile_universe_snapshot(uuid)','execute') as member_full,
      has_table_privilege('anon','public.user_settings','select') as guest_settings,
      has_function_privilege('service_role','public.rb_shared_profile_card(uuid)','execute') as service_card`);
    assert.deepEqual(acl,{guest_full:false,member_full:true,guest_settings:false,service_card:false});
    await db.query("update public.user_settings set profile_visibility='private' where user_id=$1",[id(1)]);
    assert.equal(await browse('anon',1),null);
    console.log('Profile Share SQL PASS: three public fields only, protection for private/followers/inactive/missing settings, immediate visibility change, unchanged full-profile ACL.');
  } finally { await db.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
