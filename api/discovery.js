import { ROUTES } from '../packages/config/src/route-registry.ts';
import { GAMES } from '../packages/config/src/games.ts';

// Public discovery only: no credentials, account counts, or financial records.
export function discovery(kind) {
 const routes=[...new Set([...Object.values(ROUTES),...GAMES.map(g=>g.route),'/rb-secret-door','/on-the-go-dash'])];
 switch(kind){
 case 'index': return {ok:true};
 case 'health': return {ok:true,app:'Rich Bizness Universe',scope:'api_liveness_only'};
 case 'config': return {ok:true,app:'Rich Bizness Universe',canonical:'https://rich-bizness.com'};
 case 'domains': return {ok:true,canonical:'https://rich-bizness.com',approved:['rich-bizness.com','www.rich-bizness.com']};
 case 'routes': return {ok:true,routes};
 case 'sections': return {ok:true,sections:routes.filter(r=>r!=='/').map(r=>r.slice(1).replace(/\.html$/,''))};
 case 'games': return {ok:true,games:GAMES.map(g=>({slug:g.slug,title:g.title,play_url:g.route}))};
 default:return null;
 }
}
export default function handler(req,res){
 res.setHeader('Cache-Control','no-store');
 res.setHeader('Content-Type','application/json; charset=utf-8');
 const send=(status,body)=>{res.statusCode=status;res.end(JSON.stringify(body));};
 if(req.method!=='GET'){res.setHeader('Allow','GET');return send(405,{ok:false,error:'method_not_allowed'});}
 const kind=req.query?.kind;
 const data=typeof kind==='string'?discovery(kind):null;
 return data?send(200,data):send(404,{ok:false,error:'unknown_discovery_route'});
}
