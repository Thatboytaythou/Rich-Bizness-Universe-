/** Unranked score display requires exactly two admitted, connected seats. */
export function studioRelayPeer(owner:string,members:readonly unknown[],present:readonly string[]):string|null{
 const players=new Set<string>();
 for(const row of members){
  if(!row||typeof row!=='object')continue;
  const m=row as Record<string,unknown>;
  if(typeof m.user_id==='string'&&(m.role==='host'||m.role==='player')&&(m.status==='active'||m.status==='ready'))players.add(m.user_id);
 }
 if(!owner||players.size!==2||!players.has(owner)||!present.includes(owner))return null;
 const peer=[...players].find(id=>id!==owner);
 return peer&&present.includes(peer)?peer:null;
}
export function studioRelayScore(value:unknown):value is number{return typeof value==='number'&&Number.isSafeInteger(value)&&value>=0&&value<=100000000;}
