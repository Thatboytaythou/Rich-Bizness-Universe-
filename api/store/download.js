import {createClient} from '@supabase/supabase-js';
import {serverConnection} from '../../packages/config/src/server-connection.js';

const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const FILE=/^[A-Za-z0-9_-]{1,80}[.]zip$/;
export const PRIVATE_BUCKET='rb-store-private-downloads';
export const LINK_SECONDS=30;

export async function authorizeStoreDownload(io,token,order,origin){
 if(typeof token!=='string'||!token||token.length>10000)return {status:401,error:'sign_in_required'};
 if(typeof order!=='string'||!UUID.test(order))return {status:400,error:'invalid_order'};
 const buyer=await io.verify(token);
 if(typeof buyer!=='string'||!UUID.test(buyer))return {status:401,error:'sign_in_required'};
 const file=await io.resolve(buyer,order);
 if(!file)return {status:404,error:'download_not_available'};
 if(typeof file.filename!=='string'||!FILE.test(file.filename)||typeof file.object_name!=='string')throw Error('invalid_download_mapping');
 const [product,filename,extra]=file.object_name.split('/');
 if(typeof product!=='string'||!UUID.test(product)||filename!==file.filename||extra!==undefined)throw Error('invalid_download_mapping');
 const raw=await io.sign(file.object_name,file.filename);
 const signed=new URL(raw);
 if(signed.origin!==origin||signed.username||signed.password||signed.hash||signed.pathname!=='/storage/v1/object/sign/'+PRIVATE_BUCKET+'/'+file.object_name||!signed.searchParams.get('token')||signed.searchParams.get('download')!==file.filename)throw Error('invalid_download_destination');
 return {status:200,url:signed.href,filename:file.filename,expiresIn:LINK_SECONDS};
}

export default async function handler(req,res){
 res.setHeader('Content-Type','application/json; charset=utf-8');
 res.setHeader('Cache-Control','private, no-store, max-age=0');
 res.setHeader('Vary','Authorization');
 const send=({status,...body})=>{res.statusCode=status;res.end(JSON.stringify(body));};
 if(req.method!=='GET'){res.setHeader('Allow','GET');return send({status:405,error:'method_not_allowed'});}
 const match=/^Bearer ([^\s]+)$/.exec(String(req.headers.authorization??''));
 if(!match)return send({status:401,error:'sign_in_required'});
 const order=req.query?.order;
 if(typeof order!=='string'||!UUID.test(order))return send({status:400,error:'invalid_order'});
 const {url,pub,service}=serverConnection();
 if(!url||!pub||!service)return send({status:503,error:'download_unavailable'});
 try{
  const opts={auth:{persistSession:false,autoRefreshToken:false},global:{fetch:(input,init)=>fetch(input,{...init,signal:AbortSignal.timeout(7000)})}};
  const auth=createClient(url,pub,opts),admin=createClient(url,service,opts);
  const io={
   verify:async token=>{const {data,error}=await auth.auth.getUser(token);if(error){if(error.status===401||error.status===403||error.status===400)return null;throw error;}return data.user?.id;},
   resolve:async(buyer,id)=>{const {data,error}=await admin.rpc('rb_store_resolve_private_download',{p_buyer_id:buyer,p_order_id:id});if(error)throw error;return data;},
   sign:async(name,filename)=>{const {data,error}=await admin.storage.from(PRIVATE_BUCKET).createSignedUrl(name,LINK_SECONDS,{download:filename});if(error||!data?.signedUrl)throw Error('storage_download_unavailable');return data.signedUrl;}
  };
  return send(await authorizeStoreDownload(io,match[1],order,url));
 }catch{return send({status:503,error:'download_unavailable'});}
}
