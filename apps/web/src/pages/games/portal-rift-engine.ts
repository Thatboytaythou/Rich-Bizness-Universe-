/** Portal Room Rush: deterministic, bounded labyrinth simulation shared by solo and co-op. */
export const RIFT_SIZE=11;
export const RIFT_THEMES=[
 {name:'Obsidian Transit',tag:'ABANDONED REACTOR',color:'#41f5cf',dark:'#071923',accent:'#f8d275'},
 {name:'Frost Meridian',tag:'CRYOGENIC VAULT',color:'#70cfff',dark:'#0a1b37',accent:'#c4efff'},
 {name:'Crimson Crucible',tag:'MOLTEN REFINERY',color:'#ff7954',dark:'#321319',accent:'#ffcb73'},
 {name:'Prism Expanse',tag:'FRACTURED DIMENSION',color:'#c19cff',dark:'#21132f',accent:'#ff8be4'},
 {name:'Crown Singularity',tag:'GRAVITY CORE',color:'#f7d66b',dark:'#231b0a',accent:'#66ffbf'}
] as const;
export const GLYPHS=['▲','◆','●','✦'] as const;
export type Direction='up'|'down'|'left'|'right';
export type RiftAction={type:'move'|'phase';dir:Direction}|{type:'pulse'}|{type:'glyph';glyph:number}|{type:'gate'};
export type Seat='host'|'guest';
export type RiftState={seed:number;stage:number;mode:'expedition'|'endless'|'trial'|'coop';difficulty:number;map:number[];shards:number[];collected:number[];hazards:number[];gate:number;code:number[];entered:number[];players:Record<Seat,number>;health:number;energy:number;score:number;time:number;elapsed:number;freeze:number;invincible:number;status:'running'|'paused'|'won'|'lost';revision:number};
const MAX=RIFT_SIZE*RIFT_SIZE;
const clamp=(v:number,min:number,max:number)=>Math.min(max,Math.max(min,v));
const next=(i:number,d:Direction,n=1)=>{const x=i%RIFT_SIZE,y=Math.floor(i/RIFT_SIZE);const nx=x+(d==='left'?-n:d==='right'?n:0),ny=y+(d==='up'?-n:d==='down'?n:0);return nx<0||ny<0||nx>=RIFT_SIZE||ny>=RIFT_SIZE?-1:ny*RIFT_SIZE+nx};
const dirs:Direction[]=['up','down','left','right'];
function random(seed:number){let n=seed>>>0;return()=>{n=(Math.imul(n,1664525)+1013904223)>>>0;return n/4294967296}}
function distance(map:number[],start:number){const dist=Array(MAX).fill(-1) as number[],queue=[start];dist[start]=0;for(let k=0;k<queue.length;k++){const at=queue[k]!;for(const d of dirs){const n=next(at,d);if(n>=0&&map[n]===0&&dist[n]===-1){dist[n]=dist[at]!+1;queue.push(n)}}}return dist}
export function createRift(seed:number,stage=1,mode:RiftState['mode']='expedition',difficulty=2):RiftState{
 seed=(Number.isSafeInteger(seed)?seed:1)>>>0;stage=clamp(Math.floor(stage)||1,1,9999);difficulty=clamp(Math.floor(difficulty)||2,1,3);const rnd=random((seed+Math.imul(stage,2654435761))>>>0);
 const map=Array(MAX).fill(1) as number[],start=RIFT_SIZE+1;map[start]=0;const stack=[start];
 while(stack.length){const at=stack.at(-1)!;const options=dirs.filter(d=>{const n=next(at,d,2);return n>RIFT_SIZE&&n<MAX-RIFT_SIZE&&n%RIFT_SIZE>0&&n%RIFT_SIZE<RIFT_SIZE-1&&map[n]===1});if(!options.length){stack.pop();continue}const d=options[Math.floor(rnd()*options.length)]!,mid=next(at,d),n=next(at,d,2);map[mid]=map[n]=0;stack.push(n)}
 // Additional cross passages create alternate routes instead of single-file corridors.
 for(let i=0;i<8;i++){const x=2+Math.floor(rnd()*7),y=2+Math.floor(rnd()*7),at=y*RIFT_SIZE+x;if(map[at]&&((map[at-1]===0&&map[at+1]===0)||(map[at-RIFT_SIZE]===0&&map[at+RIFT_SIZE]===0)))map[at]=0}
 const dist=distance(map,start),walk=Array.from({length:MAX},(_,i)=>i).filter(i=>dist[i]!>0).sort((a,b)=>dist[a]!-dist[b]!||a-b);
 const gate=walk.at(-1)!,shards=[walk[Math.floor(walk.length*.22)]!,walk[Math.floor(walk.length*.48)]!,walk[Math.floor(walk.length*.72)]!];
 const hazards=walk.filter(i=>!shards.includes(i)&&i!==gate&&dist[i]!>3).sort((a,b)=>((Math.imul(a,seed|1)>>>0)%137)-((Math.imul(b,seed|1)>>>0)%137)||a-b).slice(0,Math.min(15,4+difficulty+stage));
 const code=Array.from({length:3},()=>Math.floor(rnd()*4));
 return {seed,stage,mode,difficulty,map,shards,collected:[],hazards,gate,code,entered:[],players:{host:start,guest:start},health:100,energy:100,score:0,time:Math.max(35,(mode==='trial'?62:105)-(stage-1)*5-difficulty*4),elapsed:0,freeze:0,invincible:0,status:'running',revision:0};
}
export function validRiftAction(a:unknown):a is RiftAction{if(!a||typeof a!=='object')return false;const v=a as Record<string,unknown>;return ((v.type==='move'||v.type==='phase')&&dirs.includes(v.dir as Direction))||v.type==='pulse'||v.type==='gate'||(v.type==='glyph'&&Number.isInteger(v.glyph)&&Number(v.glyph)>=0&&Number(v.glyph)<4)}
export const hazardActive=(s:RiftState,at:number)=>s.freeze<=0&&((Math.floor(s.elapsed*2)+at)%6<3);
function contact(s:RiftState,seat:Seat){const at=s.players[seat];if(s.shards.includes(at)&&!s.collected.includes(at)){s.collected.push(at);s.score+=250;s.energy=clamp(s.energy+12,0,100)}if(s.hazards.includes(at)&&hazardActive(s,at)&&s.invincible<=0){s.health=clamp(s.health-(10+s.difficulty*3),0,100);s.invincible=1.1;s.score=Math.max(0,s.score-30);if(s.health===0)s.status='lost'}}
export function tickRift(s:RiftState,seconds:number){if(s.status!=='running'||!Number.isFinite(seconds)||seconds<=0)return;const dt=Math.min(.25,seconds);s.elapsed+=dt;s.time=Math.max(0,s.time-dt);s.energy=clamp(s.energy+dt*4,0,100);s.freeze=Math.max(0,s.freeze-dt);s.invincible=Math.max(0,s.invincible-dt);contact(s,'host');if(s.mode==='coop')contact(s,'guest');if(s.time<=0)s.status='lost'}
export function riftAction(s:RiftState,action:RiftAction,seat:Seat='host'):string{
 if(s.status!=='running'||!validRiftAction(action)||(seat==='guest'&&s.mode!=='coop'))return 'OFFLINE / PAUSED';
 const pos=s.players[seat];
 if(action.type==='move'||action.type==='phase'){
  const n=next(pos,action.dir,action.type==='phase'?2:1);if(n<0||s.map[n]!==0)return 'SOLID BULKHEAD';
  if(action.type==='phase'){if(s.energy<20)return 'NEED 20 ENERGY';s.energy-=20;s.invincible=Math.max(s.invincible,.5)}
  s.players[seat]=n;s.revision++;const before=s.collected.length;contact(s,seat);return s.collected.length>before?'RESONANCE SHARD ACQUIRED':action.type==='phase'?'PHASE SHIFT':'TRAVERSE';
 }
 if(action.type==='pulse'){if(s.energy<32)return 'NEED 32 ENERGY';s.energy-=32;s.freeze=4;s.score+=25;s.revision++;return 'HAZARDS FROZEN · 4 SEC'}
 if(pos!==s.gate)return 'REACH THE EXIT GATE';
 if(s.collected.length!==s.shards.length)return 'COLLECT ALL THREE SHARDS';
 if(action.type==='glyph'){
   if(action.glyph!==s.code[s.entered.length]){s.entered=[];s.time=Math.max(0,s.time-4);s.revision++;return 'LOCK REJECTED · −4 SEC'}
   s.entered.push(action.glyph);s.revision++;return s.entered.length===3?'GATE UNLOCKED':'RELAY ACCEPTED';
 }
 if(s.entered.length!==s.code.length)return 'COMPLETE THE GLYPH RELAY';
 s.score+=1000+Math.floor(s.time)*12+Math.floor(s.health)*3;s.revision++;
 if(s.mode!=='endless'&&s.stage>=5){s.status='won';return 'DIMENSION ESCAPED'}
 const n=createRift(s.seed,s.stage+1,s.mode,s.difficulty);Object.assign(s,n,{score:s.score,health:Math.min(100,s.health+18),energy:Math.min(100,s.energy+30),revision:s.revision});return 'NEXT DIMENSION';
}
export function restoreRift(x:unknown):RiftState|null{
 if(!x||typeof x!=='object')return null;const a=x as RiftState;
 if(!Number.isSafeInteger(a.seed)||a.seed<0||a.seed>4294967295||!Number.isInteger(a.stage)||a.stage<1||a.stage>9999||!['expedition','endless','trial','coop'].includes(a.mode)||![1,2,3].includes(a.difficulty))return null;
 const b=createRift(a.seed,a.stage,a.mode,a.difficulty);
 if(JSON.stringify(a.map)!==JSON.stringify(b.map)||JSON.stringify(a.shards)!==JSON.stringify(b.shards)||JSON.stringify(a.hazards)!==JSON.stringify(b.hazards)||a.gate!==b.gate||JSON.stringify(a.code)!==JSON.stringify(b.code))return null;
 if(!Array.isArray(a.collected)||new Set(a.collected).size!==a.collected.length||!a.collected.every(i=>b.shards.includes(i))||!Array.isArray(a.entered)||a.entered.length>3||!a.entered.every((v,i)=>v===b.code[i]))return null;
 if(!a.players||!(['host','guest'] as Seat[]).every(k=>Number.isInteger(a.players[k])&&a.map[a.players[k]]===0))return null;
 if(![a.health,a.energy,a.score,a.time,a.elapsed,a.freeze,a.invincible,a.revision].every(Number.isFinite)||a.health<0||a.health>100||a.energy<0||a.energy>100||a.score<0||a.score>1e9||a.time<0||a.time>120||a.elapsed<0||a.elapsed>1e6||a.freeze<0||a.freeze>4||a.invincible<0||a.invincible>2||!Number.isSafeInteger(a.revision)||a.revision<0||a.revision>1e7||!['running','paused','won','lost'].includes(a.status))return null;
 return {...b,collected:[...a.collected],entered:[...a.entered],players:{...a.players},health:a.health,energy:a.energy,score:a.score,time:a.time,elapsed:a.elapsed,freeze:a.freeze,invincible:a.invincible,status:a.status,revision:a.revision};
}
