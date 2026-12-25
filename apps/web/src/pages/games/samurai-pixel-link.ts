/** Host-defined connection fence. Not an authorization secret: LiveKit seats
 * authenticate the peer; this only rejects stale input across reconnects/rounds. */
export type PixelLink=[run:number,round:number,fence:number,hold:0|1];
export const PIXEL_HEARTBEAT_MS=950;
export function validPixelLink(v:unknown):v is PixelLink{
 const int=(x:unknown,min:number,max:number)=>typeof x==='number'&&Number.isInteger(x)&&x>=min&&x<=max;
 return Array.isArray(v)&&v.length===4&&int(v[0],1,0xffffffff)&&int(v[1],0,1e6)&&int(v[2],1,1e7)&&(v[3]===0||v[3]===1);
}
export function samePixelLink(a:PixelLink|undefined|null,b:PixelLink|undefined|null){return !!a&&!!b&&a[0]===b[0]&&a[1]===b[1]&&a[2]===b[2];}
export function nextPixelLink(run=crypto.getRandomValues(new Uint32Array(1))[0]||1):PixelLink{return [run,0,1,1];}
export function fencePixelLink(link:PixelLink,newRound=false):PixelLink{return [link[0],link[1]+Number(newRound),link[2]+1,1];}
export function stalePixelLink(next:PixelLink,prior:PixelLink){return next[0]===prior[0]&&(next[1]<prior[1]||next[1]===prior[1]&&next[2]<prior[2]);}
