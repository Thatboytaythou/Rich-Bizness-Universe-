import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import {createClient} from "npm:@supabase/supabase-js@2.57.4";
import {createChessMatchHandler} from "./handler.mjs";
const url=Deno.env.get('SUPABASE_URL');
const anon=Deno.env.get('SUPABASE_ANON_KEY');
const service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
const options={auth:{persistSession:false,autoRefreshToken:false}};
if(!url||!anon||!service)throw new Error('Chess service configuration is incomplete');
const identity=createClient(url,anon,options),db=createClient(url,service,options);
const origins=new Set(['https://rich-bizness.com','https://www.rich-bizness.com',...(Deno.env.get('RB_CHESS_ALLOWED_ORIGINS')??'').split(',').map(s=>s.trim()).filter(Boolean)]);
Deno.serve(createChessMatchHandler({
 origins,
 authenticate:async(token:string)=>{
   const {data,error}=await identity.auth.getUser(token);
   return error?null:data.user?.id??null;
 },
 rpc:async(args:Record<string,unknown>)=>{
   const {data,error}=await db.rpc('rb_chess_invite_server',args);
   if(error||!data)throw new Error('Chess room request failed');
   return data;
 }
}));
