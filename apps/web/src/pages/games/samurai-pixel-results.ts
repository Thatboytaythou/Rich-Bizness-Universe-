import {supabase} from '../../core/supabase/client';
import {fetchJsonWithTimeout} from '../../core/lifecycle/browser-capabilities';

export type PixelResultState='pending'|'agreed'|'disputed'|'room_recorded';
export type PixelResultConfirmation={state:PixelResultState;counted?:boolean};
export type PixelMatchHistory={match_id:string;run:number;round:number;queue_kind:'public'|'private';counted:boolean;recorded_at:string;my_hp:number;opponent_hp:number;outcome:'win'|'loss'|'draw';opponent_alias:string};
export type PixelStanding={alias:string;wins:number;losses:number;draws:number;points:number;rank:number;mine?:boolean};
export type PixelStandings={standings:PixelStanding[];mine:PixelStanding|null};
export const PIXEL_STANDINGS_NOTE='Provisional casual standings. Both players confirm a result; 3 points for a win, 1 for a draw. One public result per room and per opponent each UTC day counts. Private results stay in your history. Not cheat-proof, no XP or cash rewards.';
const idPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const aliasPattern=/^RIFT-[0-9A-F]{32}$/;
const int=(v:unknown,min:number,max:number):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=min&&v<=max;
const obj=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const historyItem=(v:unknown):v is PixelMatchHistory=>obj(v)&&typeof v.match_id==='string'&&idPattern.test(v.match_id)&&int(v.run,1,0xffffffff)&&int(v.round,1,1e6)&&(v.queue_kind==='public'||v.queue_kind==='private')&&typeof v.counted==='boolean'&&typeof v.recorded_at==='string'&&Number.isFinite(Date.parse(v.recorded_at))&&int(v.my_hp,0,100)&&int(v.opponent_hp,0,100)&&['win','loss','draw'].includes(String(v.outcome))&&typeof v.opponent_alias==='string'&&aliasPattern.test(v.opponent_alias);
const standingItem=(v:unknown):v is PixelStanding=>obj(v)&&typeof v.alias==='string'&&aliasPattern.test(v.alias)&&[v.wins,v.losses,v.draws,v.points].every(n=>int(n,0,Number.MAX_SAFE_INTEGER))&&int(v.rank,1,Number.MAX_SAFE_INTEGER)&&(v.mine===undefined||typeof v.mine==='boolean');

// Compact display only. Full random public aliases are retained by the API for
// identity and are not account UUIDs. No account identity is sent to peers.
export function pixelStandingName(alias:string){return aliasPattern.test(alias)?alias.slice(0,17):'Rift fighter';}
async function request(body:Record<string,unknown>,signal?:AbortSignal){
 const {data:{session}}=await supabase.auth.getSession();
 if(!session)throw Error('Sign in to record online results or see the casual standings.');
 const {response,payload}=await fetchJsonWithTimeout('/api/games/samurai-pixel-results',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+session.access_token},body:JSON.stringify(body),signal:signal??null},12000);
 if(response.status===401)throw Error('Sign in again to view your online records.');
 if(response.status===403)throw Error('This result is unavailable or your online room has expired.');
 if(!response.ok||!obj(payload)||payload.ok!==true)throw Error('Online records are unavailable. Retry later.');
 return payload;
}
export async function confirmPixelResult(matchId:string,hostHp:number,guestHp:number,run:number,round:number,signal?:AbortSignal):Promise<PixelResultConfirmation>{
 if(!idPattern.test(matchId)||!Number.isFinite(hostHp)||!Number.isFinite(guestHp)||hostHp<0||hostHp>100||guestHp<0||guestHp>100||!int(run,1,0xffffffff)||!int(round,1,1e6))throw Error('Invalid completed match.');
 const r=await request({action:'confirm',matchId,hostHp:Math.round(hostHp),guestHp:Math.round(guestHp),run,round},signal);
 if(r.state==='agreed'&&typeof r.counted==='boolean')return {state:r.state,counted:r.counted};
 if(r.state==='pending'||r.state==='disputed'||r.state==='room_recorded')return {state:r.state};
 throw Error('Invalid confirmation response.');
}
export async function getPixelHistory(signal?:AbortSignal):Promise<PixelMatchHistory[]>{
 const r=await request({action:'history'},signal);
 if(!Array.isArray(r.history)||r.history.length>40||!r.history.every(historyItem))throw Error('Invalid history response.');
 return r.history;
}
export async function getPixelStandings(signal?:AbortSignal):Promise<PixelStandings>{
 const r=await request({action:'standings'},signal);
 if(!Array.isArray(r.standings)||r.standings.length>50||!r.standings.every(standingItem)||r.mine!==null&&!standingItem(r.mine))throw Error('Invalid standings response.');
 return {standings:r.standings,mine:r.mine as PixelStanding|null};
}
