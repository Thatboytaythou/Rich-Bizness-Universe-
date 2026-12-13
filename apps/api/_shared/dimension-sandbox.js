import Stripe from 'stripe';
import { createClient } from '@supabase/supabase-js';
import { serverConnection } from '../../../packages/config/src/server-connection.js';

const id=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const names=new Map([['on_the_go','On The Go'],['dash_businesses','Dash Businesses'],['private_world','Private World'],['movies','Movies']]);
export function sandbox(env=process.env){
  if(env.RB_DIMENSION_SANDBOX!=='1'||env.VERCEL_ENV==='production'||env.VERCEL_TARGET_ENV==='production')return null;
  const {url,pub,service}=serverConnection(env);
  const key=env.RB_DIMENSION_STRIPE_TEST_KEY,secret=env.RB_DIMENSION_TEST_SIGNING_SECRET;
  const origin=env.RB_DIMENSION_TEST_ORIGIN;
  if(!url||!pub||!service||url!==env.RB_DIMENSION_TEST_DATABASE_ORIGIN||
    url==='https://xfsrqomsiulswbalgknx.supabase.co'||!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url)||
    !/^(sk|rk)_test_[a-zA-Z0-9]+$/.test(key)||!secret?.startsWith('whsec_')||!origin)return null;
  let site;
  try{site=new URL(origin);}catch{return null;}
  if(site.origin!==origin||/(^|\.)rich-bizness\.com\.?$/i.test(site.hostname)||
     !(site.protocol==='https:'||['localhost','127.0.0.1'].includes(site.hostname)))return null;
  const opts={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}};
  const client=createClient(url,service,opts);
  return {
    origin,secret,stripe:new Stripe(key,{maxNetworkRetries:0,timeout:12000}),
    async user(jwt){
      const {data,error}=await createClient(url,pub,opts).auth.getUser(jwt);
      return error||data.user?.is_anonymous?null:data.user?.id;
    },
    async rpc(name,args){
      const {data,error}=await client.rpc(name,args);
      if(error||data==null)throw Error('Request not confirmed');
      return data;
    }
  };
}

export function reply(res,status,body){
  res.statusCode=status;
  res.setHeader('Cache-Control','private, no-store');
  res.setHeader('Content-Type','application/json');
  res.end(JSON.stringify(body));
}

function fields(order,origin){
  const route=origin+'/creator-dimensions.html?dimension='+order.dimension;
  // The random order UUID is stable across retries, including the integration label.
  const suffix=order.order.slice(0,8).split('').map(c=>String.fromCharCode(97+parseInt(c,16))).join('');
  return {
    mode:'payment',client_reference_id:order.order,integration_identifier:'rb_dimensions_'+suffix,
    success_url:route+'&checkout=return',cancel_url:route+'&checkout=cancel',
    metadata:{rb_dimension_order:order.order,rb_dimension_key:order.dimension},
    adaptive_pricing:{enabled:false},
    line_items:[{quantity:1,price_data:{currency:'usd',unit_amount:order.amount,
      product_data:{name:'Creator access · '+names.get(order.dimension)}}}]
  };
}

export async function action(req,res,config){
  if(!config)return reply(res,503,{error:'sandbox_disabled'});
  if(req.method!=='POST')return reply(res,405,{error:'post_required'});
  const match=/^Bearer ([^\s]+)$/.exec(req.headers.authorization||'');
  if(!match)return reply(res,401,{error:'sign_in_required'});
  if(req.headers.origin!==config.origin||!/^application\/json\b/i.test(req.headers['content-type']||''))return reply(res,403,{error:'invalid_origin'});
  const actor=await config.user(match[1]);
  if(!actor||!id.test(actor))return reply(res,401,{error:'sign_in_required'});
  const {action:kind,id:requestId,version}=req.body??{};
  const run=(op,input)=>config.rpc('rb_dimension_test_action',{p_actor:actor,p_action:op,p_input:input});
  if(kind==='queue')return reply(res,200,{items:await run('queue',{})});
  if(!id.test(requestId))return reply(res,400,{error:'invalid_request'});
  if(kind==='approve'||kind==='deny'){
    if(typeof version!=='string'||!Number.isFinite(Date.parse(version)))return reply(res,400,{error:'invalid_version'});
    return reply(res,200,await run(kind,{id:requestId,version}));
  }
  if(kind!=='checkout')return reply(res,400,{error:'invalid_action'});
  const order=await run('prepare',{id:requestId});
  if(!id.test(order.order)||!names.has(order.dimension)||!Number.isSafeInteger(order.amount)||order.amount<=0)throw Error('Invalid quote');
  const sessions=config.stripe.checkout.sessions;
  const s=order.session?await sessions.retrieve(order.session):
    await sessions.create(fields(order,config.origin),{idempotencyKey:'rb-dimension-'+order.order});
  if(s.livemode!==false||s.mode!=='payment'||s.status!=='open'||s.payment_status!=='unpaid'||
     !/^cs_test_[a-zA-Z0-9]+$/.test(s.id)||(order.session&&s.id!==order.session)||
     s.client_reference_id!==order.order||s.metadata?.rb_dimension_order!==order.order||
     s.metadata?.rb_dimension_key!==order.dimension||s.currency!=='usd'||s.amount_total!==order.amount||
     new URL(s.url).origin!=='https://checkout.stripe.com')throw Error('Session not available');
  // Bind before returning the redirect. A previous order may have changed in flight.
  await run('bind',{id:requestId,order:order.order,session:s.id});
  return reply(res,200,{url:s.url});
}

export function receipt(event){
  const s=event.data?.object;
  if(event.livemode!==false||!s||s.livemode!==false||event.account||event.context)throw Error('Not a sandbox platform event');
  const base={id:event.id,live:false,intent:s.payment_intent??null};
  if(event.type==='charge.refunded'||event.type==='charge.dispute.created'){
    if(!s.payment_intent)return null;
    return {...base,kind:event.type==='charge.refunded'?'refund':'dispute'};
  }
  if(!['checkout.session.completed','checkout.session.async_payment_succeeded','checkout.session.async_payment_failed','checkout.session.expired'].includes(event.type))return null;
  if(!s.metadata?.rb_dimension_order)return null;
  const order=s.metadata.rb_dimension_order,dimension=s.metadata.rb_dimension_key;
  if(!id.test(order)||!names.has(dimension)||s.client_reference_id!==order||s.mode!=='payment'||
    s.currency!=='usd'||!Number.isSafeInteger(s.amount_total)||s.amount_total<=0||!/^cs_test_[a-zA-Z0-9]+$/.test(s.id))throw Error('Invalid session');
  let kind;
  if(event.type==='checkout.session.expired'&&s.status==='expired'&&s.payment_status==='unpaid')kind='expired';
  else if(event.type==='checkout.session.async_payment_failed'&&s.payment_status==='unpaid')kind='failed';
  else if(s.status==='complete'&&s.payment_status==='paid'&&['checkout.session.completed','checkout.session.async_payment_succeeded'].includes(event.type))kind='paid';
  else if(s.status==='complete'&&event.type==='checkout.session.completed'&&s.payment_status==='unpaid')kind='processing';
  else throw Error('Unconfirmed payment');
  return {...base,order,dimension,kind,session:s.id,currency:s.currency,amount:s.amount_total};
}

export async function webhook(req,res,config){
  if(!config)return reply(res,503,{error:'sandbox_disabled'});
  if(req.method!=='POST')return reply(res,405,{error:'post_required'});
  let facts;
  try{
    const chunks=[];let size=0;
    for await(const chunk of req){
      size+=chunk.length;
      if(size>1048576)throw Error('Oversized event');
      chunks.push(Buffer.from(chunk));
    }
    const event=config.stripe.webhooks.constructEvent(Buffer.concat(chunks),req.headers['stripe-signature'],config.secret,300);
    facts=receipt(event);
  }catch{return reply(res,400,{error:'invalid_event'});}
  if(facts)await config.rpc('rb_dimension_test_receipt',{p_event:facts});
  return reply(res,200,{received:true});
}
