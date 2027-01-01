/** Only an admitted pair with live presence can enter an unranked score relay. */
export function portalDashPeer(owner:string,members:readonly unknown[],present:readonly string[]):string|null{
 const ids=new Set<string>();
 for(const row of members){
  if(!row||typeof row!=='object')continue;const m=row as Record<string,unknown>;
  if(typeof m.user_id==='string'&&(m.role==='host'||m.role==='player')&&(m.status==='active'||m.status==='ready'))ids.add(m.user_id);
 }
 if(!owner||ids.size!==2||!ids.has(owner)||!present.includes(owner))return null;
 const peer=[...ids].find(id=>id!==owner);return peer&&present.includes(peer)?peer:null;
}
export function portalDashRelayMode(mode:unknown):mode is 'online'|'combat-online'{return mode==='online'||mode==='combat-online';}
export function portalDashRelayScore(score:unknown):score is number{return typeof score==='number'&&Number.isSafeInteger(score)&&score>=0&&score<=100000000;}
