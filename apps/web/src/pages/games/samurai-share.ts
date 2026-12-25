import {copyReleaseUrl,openReleaseShare} from '../../features/upload/release-share.ts';

export const SAMURAI_PUBLIC_URL='https://rich-bizness.com/rich-samurais-son-ninja';
const GAME_PATH='/rich-samurais-son-ninja';
const INVITE=/^[A-Fa-f0-9]{12}$/;
export type SamuraiShareKind='game'|'invite';
export type SamuraiShareResult={kind:'shared'|'copied'|'cancelled'|'manual';url:string};
type InviteLocation=Pick<Location,'origin'|'pathname'|'search'|'hash'>;
type InviteHistory=Pick<History,'state'|'replaceState'>;
type InviteStorage=Pick<Storage,'getItem'|'setItem'|'removeItem'>;
const INVITE_KEY='rb-samurai-invite-sign-in-v1';
const INVITE_TTL=15*60*1000;

export function rememberSamuraiInviteForSignIn(code:string,storage?:InviteStorage,now=Date.now()):boolean{
  try{
    const store=storage??sessionStorage;
    if(!INVITE.test(code)){store.removeItem(INVITE_KEY);return false;}
    store.setItem(INVITE_KEY,JSON.stringify({code:code.toUpperCase(),expires:now+INVITE_TTL}));
    return true;
  }catch{return false;}
}

function takeSignInInvite(storage?:InviteStorage,now=Date.now()):string|null{
  try{
    const store=storage??sessionStorage,raw=store.getItem(INVITE_KEY);
    store.removeItem(INVITE_KEY); // One-time, same tab only.
    if(!raw||raw.length>120)return null;
    const value=JSON.parse(raw);
    return typeof value?.code==='string'&&INVITE.test(value.code)&&Number.isSafeInteger(value.expires)&&value.expires>now&&value.expires<=now+INVITE_TTL?value.code.toUpperCase():null;
  }catch{return null;}
}

export function samuraiShareUrl(kind:SamuraiShareKind,code?:string,loc?:Pick<Location,'origin'|'pathname'>):string {
  if(kind==='game')return SAMURAI_PUBLIC_URL;
  if(typeof code!=='string'||!INVITE.test(code))throw new RangeError('A valid private match code is required.');
  const canonical=new URL(SAMURAI_PUBLIC_URL);
  // Private invites must stay on the deployment hosting that match. On production,
  // normalize the two public hosts; local and protected previews remain separate.
  if(loc&&loc.origin!==canonical.origin&&loc.origin!=='https://www.rich-bizness.com'){
    try{
      const origin=new URL(loc.origin);
      if(origin.origin!==loc.origin||!['https:','http:'].includes(origin.protocol))throw new Error('Invalid game origin');
      canonical.host=origin.host;canonical.protocol=origin.protocol;
      // Keep the explicit HTML route when a local/static server requires it.
      canonical.pathname=loc.pathname===GAME_PATH+'.html'?GAME_PATH+'.html':GAME_PATH;
    }catch{throw new RangeError('The current game address cannot be shared.');}
  }
  // Fragments are never sent to Vercel/preview crawlers or as HTTP referrers.
  canonical.hash='invite='+code.toUpperCase();
  return canonical.href;
}

export function takeSamuraiInvite(loc:InviteLocation,hist:InviteHistory,storage?:InviteStorage,now=Date.now()):string|null {
  const pending=takeSignInInvite(storage,now);
  if(!loc.hash.startsWith('#invite='))return pending;
  const raw=loc.hash.slice('#invite='.length);
  // Remove the invitation from the address bar before playing. Never auto-join:
  // the receiver chooses a fighter and explicitly presses Join invite.
  try{hist.replaceState(hist.state,'',loc.pathname+loc.search);}catch{/* Invite is still usable if history writes are denied. */}
  return INVITE.test(raw)?raw.toUpperCase():null;
}

export async function shareSamurai(kind:SamuraiShareKind,code?:string):Promise<SamuraiShareResult>{
  const url=samuraiShareUrl(kind,code,location);
  const title=kind==='invite'?'Havoc · Private Duel':"Rich Samurai's Son Ninja · Havoc";
  const text=kind==='invite'?'Choose your fighter and join my private Havoc duel.':'Battle in Havoc on Rich Bizness. Play on phone or PC.';
  // Initiate the share directly on the click. Never copy on native cancellation.
  const result=await openReleaseShare({title,text,url});
  if(result==='handled')return {kind:'shared',url};
  if(result==='cancelled')return {kind:'cancelled',url};
  return {kind:await copyReleaseUrl(url)?'copied':'manual',url};
}

export function showSamuraiShareResult(result:SamuraiShareResult,status:HTMLElement,manual:HTMLInputElement):void{
  manual.hidden=result.kind!=='manual';
  manual.value=manual.hidden?'':result.url;
  status.textContent=result.kind==='shared'?'Share sheet opened.':result.kind==='copied'?'Link copied. Paste it in any app or message.':result.kind==='cancelled'?'Sharing cancelled.':'Select and copy this link to share it.';
  if(!manual.hidden){manual.focus();manual.select();}
}
