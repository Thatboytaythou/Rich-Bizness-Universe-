// Server-only configuration. Never serialize this object or expose keys to the browser.
const value=(env,name)=>typeof env[name]==='string'?env[name].trim():'';
const first=(env,names)=>names.map(name=>value(env,name)).find(Boolean)||'';
export function serverConnection(env=process.env){
 const candidates=['SUPABASE_URL','NEXT_PUBLIC_SUPABASE_URL','VITE_SUPABASE_URL'].map(name=>value(env,name)).filter(Boolean);
 let url='';
 try{
  const origins=candidates.map(candidate=>{const parsed=new URL(candidate);if(parsed.protocol!=='https:'||parsed.username||parsed.password||parsed.search||parsed.hash||parsed.pathname!=='/')throw Error('invalid_database_origin');return parsed.origin;});
  if(origins.length&&new Set(origins).size===1)url=origins[0];
 }catch{/* Fail closed rather than send identity or settlement to another project. */}
 return {url,pub:first(env,['SUPABASE_PUBLISHABLE_KEY','NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY','NEXT_PUBLIC_SUPABASE_ANON_KEY','VITE_SUPABASE_PUBLISHABLE_KEY','VITE_SUPABASE_ANON_KEY']),service:value(env,'SUPABASE_SERVICE_ROLE_KEY'),stripe:value(env,'STRIPE_SECRET_KEY'),webhook:value(env,'STRIPE_WEBHOOK_SECRET')};
}
export function paymentConfigured(connection){return Boolean(connection.url&&connection.pub&&connection.service&&/^(sk|rk)_live_/.test(connection.stripe)&&connection.webhook);}
