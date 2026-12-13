// Only runs against a freshly created database on loopback. No external auth,
// Stripe calls, live project credentials or production data.
import {readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {Readable} from 'node:stream';
import assert from 'node:assert/strict';
import pg from 'pg';
import Stripe from 'stripe';
import {action,webhook} from '../../apps/api/_shared/dimension-sandbox.js';

export const fees={on_the_go:5000,dash_businesses:7500,private_world:10000,movies:12500};
export const creator=randomUUID(),reviewer=randomUUID(),support=randomUUID(),stranger=randomUUID();
export async function fixture(){
  const connection={host:'127.0.0.1',port:Number(process.env.RB_DIMENSION_FIXTURE_PORT||5432),
    user:'postgres',password:'fixture_only',database:'rb_dimension_fixture'};
  const db=new pg.Client(connection);
  await db.connect();
  const query=(sql,args)=>db.query(sql,args);
  const rows=async(sql,args)=>(await query(sql,args)).rows;
  const recovery=file=>readFileSync('supabase/recovery/'+file,'utf8');
  const table=recovery('20260716041742_create_creator_dimension_access.sql').split('create index')[0];
  const rpc=recovery('20260718024331_harden_creator_command_and_dimension_gate.sql')
    .split('create or replace function public.rb_creator_request_dimension')[1].split('revoke all')[0];
  const schema=readFileSync(new URL('sandbox.sql',import.meta.url),'utf8');
  await query(`
    begin;
    create schema auth;
    do $$begin
      if not exists(select from pg_roles where rolname='anon') then create role anon nologin; end if;
      if not exists(select from pg_roles where rolname='authenticated') then create role authenticated nologin; end if;
      if not exists(select from pg_roles where rolname='service_role') then create role service_role nologin; end if;
    end$$;
    create function auth.uid() returns uuid language sql as $$select '${creator}'::uuid$$;
    create table profiles(id uuid primary key,username text,is_creator boolean);
    insert into profiles values ('${creator}','FixtureCreator',true),('${reviewer}','FixtureReviewer',false),('${support}','FixtureSupport',false);
    create table admin_roles(user_id uuid,role_key text,is_active boolean,can_manage_users boolean,can_manage_money boolean);
    insert into admin_roles values ('${reviewer}','operator',true,true,true),('${support}','support',true,false,false),('${creator}','operator',true,true,true);
    create table admin_audit_logs(admin_id uuid,action text,target_table text,target_id uuid,severity text,metadata jsonb);
    create table route_access_rules(route_key text primary key,gate text,required_role text,is_active boolean,entry_cost_cents integer);
    ${table}
    create or replace function public.rb_creator_request_dimension${rpc}
    grant select on admin_roles,profiles,route_access_rules to service_role;
    grant insert on admin_audit_logs to service_role;
    grant select,update on creator_dimension_access to service_role;
    set local rb.dimension_sandbox='isolated';
    ${schema}
    commit;`);
  for(const [key,fee] of Object.entries(fees)){
    await query("insert into route_access_rules values($1,'paid_admin','creator',true,$2)",['dimension_'+key,fee]);
    if(key!=='on_the_go')await query(`insert into creator_dimension_access(user_id,dimension_key,status,metadata)
      values(auth.uid(),$1,'expired','{"request_history":[{"reason":"owner_requested_reset"}]}')`,[key]);
  }
  const pool=new pg.Pool({...connection,options:'-c role=service_role'});
  const orders=new Map(),sessions=new Map();
  const stripe=new Stripe('fixture-only',{maxNetworkRetries:0});
  const config={
    secret:randomUUID(),origin:'https://isolated.invalid',user:async token=>token,
    stripe:{webhooks:stripe.webhooks,checkout:{sessions:{
      async create(input,opts){
        const seen=orders.get(opts.idempotencyKey);
        if(seen){assert.deepEqual(input,seen.input);return seen.session;}
        const id='cs_test_'+(orders.size+1);
        const session={id,url:'https://checkout.stripe.com/c/pay/'+id,mode:input.mode,
          status:'open',livemode:false,payment_status:'unpaid',currency:input.line_items[0].price_data.currency,
          amount_total:input.line_items[0].price_data.unit_amount,client_reference_id:input.client_reference_id,
          metadata:input.metadata};
        orders.set(opts.idempotencyKey,{input,session});sessions.set(id,session);return session;
      },
      async retrieve(id){return sessions.get(id);}
    }}},
    async rpc(name,args){
      const sql=name==='rb_dimension_test_action'?'select rb_dimension_test_action($1,$2,$3) result':'select rb_dimension_test_receipt($1) result';
      const values=name==='rb_dimension_test_action'?[args.p_actor,args.p_action,args.p_input]:[args.p_event];
      return (await pool.query(sql,values)).rows[0].result;
    }
  };
  const response=()=>({setHeader(){},end(value){this.value=JSON.parse(value);}});
  async function call(uid,body,headers={}){
    const res=response();
    await action({method:'POST',headers:{origin:config.origin,'content-type':'application/json',authorization:'Bearer '+uid,...headers},body},res,config);
    return {status:res.statusCode,...res.value};
  }
  async function event(type,object,{id='evt_'+randomUUID().replaceAll('-',''),tamper=false,live=false}={}){
    const payload=JSON.stringify({id,type,livemode:live,data:{object}});
    const req=Readable.from([Buffer.from(payload+(tamper?' ':''))]);
    req.method='POST';
    req.headers={'stripe-signature':stripe.webhooks.generateTestHeaderString({payload,secret:config.secret})};
    const res=response();
    await webhook(req,res,config);return res.statusCode;
  }
  const apply=async key=>(await rows('select rb_creator_request_dimension($1) result',[key]))[0].result.access;
  const read=async key=>(await rows('select to_jsonb(d) a from creator_dimension_access d where dimension_key=$1',[key]))[0]?.a;
  return {query,rows,call,event,read,apply,sessions,config,close:async()=>{await pool.end();await db.end();}};
}
