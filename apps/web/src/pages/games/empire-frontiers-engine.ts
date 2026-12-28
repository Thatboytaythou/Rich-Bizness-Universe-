/** Fixed-step real-time strategy simulation. Rendering cannot award resources or damage. */
export const FW=16,FH=12,FN=FW*FH,TICK_MS=100;
export type Team=0|1|2;
export type Terrain='grass'|'forest'|'ore'|'river'|'bridge'|'hill'|'berries';
export type Structure='hq'|'bank'|'farm'|'mine'|'barracks'|'tower'|'lab'|'mill'|'forge'|'market'|'outpost'|'village';
export type Resource='gold'|'food'|'wood'|'ore';
export type Wallet=Record<Resource,number>;
export type UnitKind='worker'|'infantry'|'archer'|'cavalry'|'siege';
export type Stance='march'|'assault'|'guard'|'gather';
export type Tech='irrigation'|'logistics'|'steel'|'archery'|'cavalry'|'doctrine';
export type District={terrain:Terrain;owner:Team|-1;building:Structure|null;hp:number;maxHp:number;level:number;buildUntil:number;deposit:number;lastHit:number};
export type Squad={id:number;team:Team;kind:UnitKind;count:number;hp:number;tile:number;next:number;progress:number;path:number[];target:number;stance:Stance;cooldown:number;lastHit:number;strikeTile:number;strikeTick:number;carry:number;gatherTile:number;gatherResource:Resource|null;home:number;returning:boolean};
export type Job={team:Team;kind:UnitKind;tile:number;until:number};
export type TechJob={tech:Tech;until:number};
export type Frontier={version:1;tick:number;seed:number;difficulty:1|2|3;tiles:District[];squads:Squad[];wallet:Wallet[];capitals:number[];tech:Tech[];research:TechJob|null;queue:Job[];nextId:number;score:number;phase:'live'|'victory'|'defeat';notice:string;history:string[];selected:number[];revealed:boolean[]};
export const STRUCTURES:Record<Structure,{name:string;hp:number;cost:Wallet;seconds:number;income?:Partial<Wallet>;desc:string}>={
 hq:{name:'Imperial citadel',hp:1050,cost:{gold:0,food:0,wood:0,ore:0},seconds:0,income:{gold:16,food:4},desc:'Capital • defend at all costs'},
 bank:{name:'Treasury',hp:160,cost:{gold:100,food:0,wood:90,ore:25},seconds:4,income:{gold:16},desc:'Generates gold'},
 farm:{name:'Granary farm',hp:140,cost:{gold:55,food:0,wood:70,ore:0},seconds:3,income:{food:17},desc:'Feeds the army'},
 mine:{name:'Crystal mine',hp:180,cost:{gold:90,food:0,wood:75,ore:15},seconds:4,income:{ore:13},desc:'Supplies ore'},
 barracks:{name:'Barracks',hp:240,cost:{gold:130,food:0,wood:95,ore:40},seconds:5,desc:'Trains infantry & ranged troops'},
 tower:{name:'Watchtower',hp:260,cost:{gold:140,food:0,wood:90,ore:65},seconds:5,desc:'Automatically fires at nearby enemies'},
 lab:{name:'Academy',hp:175,cost:{gold:180,food:0,wood:110,ore:55},seconds:6,desc:'Unlocks six military & economic technologies'},
 mill:{name:'Watermill',hp:155,cost:{gold:90,food:0,wood:75,ore:20},seconds:4,income:{wood:15},desc:'Produces timber and supports construction'},
 forge:{name:'Foundry',hp:240,cost:{gold:185,food:0,wood:100,ore:65},seconds:6,desc:'Trains siege engines'},
 market:{name:'Trade port',hp:170,cost:{gold:125,food:0,wood:90,ore:35},seconds:4,income:{gold:10},desc:'Trade surplus stockpiles for gold'},
 outpost:{name:'Stronghold',hp:300,cost:{gold:140,food:0,wood:100,ore:55},seconds:5,desc:'Cavalry training and defensive rally point'},
 village:{name:'Independent village',hp:130,cost:{gold:0,food:0,wood:0,ore:0},seconds:0,income:{food:6,wood:6},desc:'Capture with a nearby army'}
};
export const UNITS:Record<UnitKind,{name:string;size:number;hp:number;damage:number;range:number;speed:number;cooldown:number;cost:Wallet;seconds:number;desc:string}>={
 worker:{name:'Workers',size:2,hp:27,damage:2,range:1.13,speed:1.22,cooldown:10,cost:{gold:40,food:45,wood:0,ore:0},seconds:2,desc:'Gather deposits and return to stockpile'},
 infantry:{name:'Infantry',size:3,hp:40,damage:7,range:1.2,speed:1.38,cooldown:8,cost:{gold:55,food:65,wood:0,ore:15},seconds:3,desc:'Frontline shields and melee'},
 archer:{name:'Archers',size:3,hp:27,damage:6,range:3.15,speed:1.22,cooldown:10,cost:{gold:75,food:45,wood:45,ore:0},seconds:4,desc:'Ranged support'},
 cavalry:{name:'Cavalry',size:2,hp:58,damage:13,range:1.3,speed:2.05,cooldown:9,cost:{gold:115,food:85,wood:0,ore:25},seconds:5,desc:'Fast flanking and raiding'},
 siege:{name:'Siege engines',size:1,hp:95,damage:27,range:3.4,speed:.82,cooldown:15,cost:{gold:155,food:25,wood:95,ore:75},seconds:6,desc:'Heavy structure damage'}
};
export const TECHNOLOGIES:Record<Tech,{name:string;cost:Wallet;seconds:number;requires:Tech[];desc:string}>={
 irrigation:{name:'Irrigation',cost:{gold:80,food:0,wood:50,ore:15},seconds:4,requires:[],desc:'+35% farm yield'},
 logistics:{name:'Trade routes',cost:{gold:95,food:0,wood:40,ore:20},seconds:5,requires:[],desc:'+30% gold yield'},
 steel:{name:'Steelworks',cost:{gold:120,food:0,wood:55,ore:60},seconds:6,requires:[],desc:'+20% military damage; siege unlocked'},
 archery:{name:'Longbow corps',cost:{gold:80,food:30,wood:45,ore:20},seconds:4,requires:[],desc:'Train archers'},
 cavalry:{name:'Mounted corps',cost:{gold:100,food:75,wood:30,ore:25},seconds:5,requires:['irrigation'],desc:'Train cavalry'},
 doctrine:{name:'Imperial doctrine',cost:{gold:170,food:65,wood:60,ore:90},seconds:8,requires:['steel','logistics','archery'],desc:'+25% army speed and +20% damage'}
};
const keys=['gold','food','wood','ore'] as const,teams=[0,1,2] as const;
const validIndex=(i:number)=>Number.isInteger(i)&&i>=0&&i<FN;
const fin=(x:unknown,a=0,b=99999999):x is number=>typeof x==='number'&&Number.isFinite(x)&&x>=a&&x<=b;
const whole=(x:unknown,a=0,b=99999999):x is number=>fin(x,a,b)&&Number.isInteger(x);
export const coord=(i:number)=>({x:i%FW,y:Math.floor(i/FW)});
export const index=(x:number,y:number)=>y*FW+x;
export const distance=(a:number,b:number)=>{const x=coord(a),y=coord(b);return Math.hypot(x.x-y.x,x.y-y.y);};
export function around(i:number):number[]{if(!validIndex(i))return [];const {x,y}=coord(i);return [x>0?i-1:-1,x<FW-1?i+1:-1,y>0?i-FW:-1,y<FH-1?i+FW:-1].filter(x=>x>=0);}
export const passable=(t:District)=>t.terrain!=='river';
const neutral=(terrain:Terrain,deposit=0):District=>({terrain,owner:-1,building:null,hp:0,maxHp:0,level:0,buildUntil:0,deposit,lastHit:-999});
const has=(s:Frontier,team:Team,b:Structure)=>s.tiles.some(t=>t.owner===team&&t.building===b&&t.hp>0&&t.buildUntil<=s.tick);
const afford=(s:Frontier,team:Team,c:Wallet)=>keys.every(k=>s.wallet[team]![k]>=c[k]);
const spend=(s:Frontier,team:Team,c:Wallet)=>{for(const k of keys)s.wallet[team]![k]-=c[k];};
const earn=(s:Frontier,team:Team,k:Resource,v:number)=>{s.wallet[team]![k]=Math.min(1000000,s.wallet[team]![k]+Math.max(0,v));};
function notify(s:Frontier,msg:string){s.notice=msg;s.history=[msg,...s.history].slice(0,8);}
function setBuilding(s:Frontier,tile:number,team:Team|-1,b:Structure,until=0){const t=s.tiles[tile]!,r=STRUCTURES[b];t.owner=team;t.building=b;t.hp=r.hp;t.maxHp=r.hp;t.level=1;t.buildUntil=until;}
function makeSquad(s:Frontier,team:Team,kind:UnitKind,tile:number,count=UNITS[kind].size):Squad{
 const u:Squad={id:s.nextId++,team,kind,count,hp:count*UNITS[kind].hp,tile,next:-1,progress:0,path:[],target:-1,stance:'guard',cooldown:0,lastHit:-999,strikeTile:-1,strikeTick:-999,carry:0,gatherTile:-1,gatherResource:null,home:s.capitals[team]!,returning:false};s.squads.push(u);return u;
}
export function pathTo(s:Frontier,from:number,to:number):number[]{
 if(!validIndex(from)||!validIndex(to)||!passable(s.tiles[to]!))return [];
 if(from===to)return [from];const visited=new Int16Array(FN);visited.fill(-1);visited[from]=from;const q=[from];
 for(let p=0;p<q.length;p++){const i=q[p]!;for(const j of around(i)){if(visited[j]!==-1||!passable(s.tiles[j]!))continue;visited[j]=i;if(j===to){const path=[j];for(let k=i;k!==from;k=visited[k]!)path.push(k);return [from,...path.reverse()];}q.push(j);}}
 return [];
}
function route(s:Frontier,u:Squad,to:number){const path=pathTo(s,u.next>=0?u.next:u.tile,to);if(!path.length)return false;u.path=path.slice(1);if(u.next<0){u.next=u.path.shift()??-1;u.progress=0;}return true;}
export function newFrontier(difficulty:1|2|3=2,seed=381):Frontier{
 const tiles:District[]=Array.from({length:FN},(_,i)=>{const{x,y}=coord(i);if(x===7)return neutral(y===3||y===8?'bridge':'river');const hash=((i*137+seed*53)%997+997)%997;return hash%11===0?neutral('ore',540):hash%7===0?neutral('forest',640):hash%9===0?neutral('berries',480):hash%13===0?neutral('hill'):neutral('grass');});
 const capitals=[index(2,9),index(2,2),index(13,5)],s:Frontier={version:1,tick:0,seed,difficulty,tiles,squads:[],wallet:[{gold:650,food:550,wood:450,ore:350},{gold:220,food:180,wood:180,ore:100},{gold:240,food:190,wood:190,ore:120}],capitals,tech:[],research:null,queue:[],nextId:1,score:0,phase:'live',notice:'Found the Emerald Dominion. Send workers, build your forces and conquer two rival citadels.',history:[],selected:[],revealed:Array(FN).fill(false)};
 for(const team of teams){const cap=capitals[team]!;for(const p of [cap,...around(cap),...around(cap).flatMap(around)]){if(p===index(7,3)||p===index(7,8)||coord(p).x===7)continue;s.tiles[p]=neutral('grass');s.tiles[p]!.owner=team;}setBuilding(s,cap,team,'hq');setBuilding(s,cap-1,team,'farm');setBuilding(s,cap+1,team,'barracks');if(team!==0){setBuilding(s,cap+FW,team,'tower');if(difficulty===3){const d=s.tiles[cap+FW]!;d.level=2;d.hp=d.maxHp=350;}}}
 // Real geography: guaranteed deposits near the player, three neutral villages, two crossings.
 for(const [x,y,t,n] of [[0,8,'forest',800],[5,10,'forest',850],[4,8,'ore',720],[1,11,'berries',700],[9,2,'forest',640],[11,9,'ore',600],[6,5,'forest',500],[10,7,'berries',480]] as const)s.tiles[index(x,y)]=neutral(t,n);
 for(const i of [index(5,4),index(10,3),index(10,10)]){s.tiles[i]=neutral('grass');setBuilding(s,i,-1,'village');}
 const workers=makeSquad(s,0,'worker',capitals[0]!);const miners=makeSquad(s,0,'worker',capitals[0]!);
 const infantry=makeSquad(s,0,'infantry',index(3,9));makeSquad(s,0,'infantry',index(3,10));makeSquad(s,0,'cavalry',index(2,8),2);
 s.selected=[infantry.id];
 for(const t of [1,2] as const){makeSquad(s,t,'infantry',capitals[t]!+1,2+difficulty);makeSquad(s,t,t===1?'cavalry':'archer',capitals[t]!,difficulty);}
 // Initial visible routes let players choose to redirect real workers immediately.
 reveal(s);orderGather(s,[workers.id],index(0,8));orderGather(s,[miners.id],index(4,8));return s;
}
function squadIds(s:Frontier,ids:number[],kind?:UnitKind){const set=new Set(ids);return s.squads.filter(u=>u.team===0&&u.hp>0&&set.has(u.id)&&(!kind||u.kind===kind));}
export function orderMove(s:Frontier,ids:number[],tile:number,stance:'march'|'assault'|'guard'='march'):boolean{
 if(s.phase!=='live'||!validIndex(tile)||!passable(s.tiles[tile]!))return false;let n=0;
 for(const u of squadIds(s,ids)){if(stance==='assault'&&u.kind==='worker')continue;if(route(s,u,tile)){u.stance=stance;u.target=tile;u.gatherTile=-1;if(u.carry===0)u.gatherResource=null;u.returning=false;n++;}}
 if(n)notify(s,n+' squad'+(n>1?'s':'')+' '+(stance==='assault'?'attacking':stance==='guard'?'defending':'moving')+' district '+(tile+1)+'.');return n>0;
}
const harvestResource=(t:District):Resource|null=>t.terrain==='forest'?'wood':t.terrain==='ore'?'ore':t.terrain==='berries'?'food':null;
export function orderGather(s:Frontier,ids:number[],tile:number):boolean{
 if(s.phase!=='live'||!validIndex(tile)||!s.revealed[tile])return false;const t=s.tiles[tile]!,resource=harvestResource(t);if(!resource||t.deposit<=0)return false;
 // A loaded worker must deliver existing cargo as its original resource.
 // The new deposit is remembered independently by gatherTile; no save schema change.
 let n=0;for(const u of squadIds(s,ids,'worker')){const deliver=u.carry>0&&(u.returning||u.carry>=40||(u.gatherResource!==null&&u.gatherResource!==resource));if(route(s,u,deliver?u.home:tile)){u.stance='gather';u.target=tile;u.gatherTile=tile;if(!deliver||u.gatherResource===null)u.gatherResource=resource;u.returning=deliver;n++;}}
 if(n)notify(s,'Workers assigned to '+resource+' deposit.');return n>0;
}
export function splitSquad(s:Frontier,id:number):number|null{
 if(s.phase!=='live'||s.squads.length>=40)return null;const u=s.squads.find(x=>x.id===id&&x.team===0&&x.kind!=='worker');if(!u||u.count<2||u.hp<2)return null;
 const count=Math.floor(u.count/2),hp=Math.max(1,Math.floor(u.hp*count/u.count)),v:Squad={...u,id:s.nextId++,count,hp,path:[...u.path]};
 u.count-=count;u.hp-=hp;s.squads.push(v);s.selected=[u.id,v.id];notify(s,'Squad split into two independent commands.');return v.id;
}
export function buildFrontier(s:Frontier,tile:number,b:Structure):boolean{
 if(s.phase!=='live'||!validIndex(tile)||!Object.hasOwn(STRUCTURES,b)||b==='hq'||b==='village')return false;const t=s.tiles[tile]!;
 if(!s.revealed[tile]||!['grass','hill'].includes(t.terrain)||t.building||t.owner>0||!(t.owner===0||around(tile).some(i=>s.tiles[i]?.owner===0))||!afford(s,0,STRUCTURES[b].cost))return false;
 spend(s,0,STRUCTURES[b].cost);setBuilding(s,tile,0,b,s.tick+STRUCTURES[b].seconds*10);notify(s,STRUCTURES[b].name+' construction begun.');return true;
}
export function upgradeFrontier(s:Frontier,i:number):boolean{
 const t=s.tiles[i];if(s.phase!=='live'||!t||t.owner!==0||!t.building||t.level>=3||t.buildUntil>s.tick||t.hp<=0)return false;const cost={gold:80*t.level,food:0,wood:65*t.level,ore:35*t.level};if(!afford(s,0,cost))return false;spend(s,0,cost);t.level++;t.maxHp+=Math.round(STRUCTURES[t.building].hp*.35);t.hp=Math.min(t.maxHp,t.hp+Math.round(STRUCTURES[t.building].hp*.35));t.buildUntil=s.tick+24;notify(s,'Level '+t.level+' upgrade underway.');return true;
}
function trainer(s:Frontier,k:UnitKind):number{
 const which:Structure=k==='worker'?'hq':k==='siege'?'forge':k==='cavalry'?'outpost':'barracks';
 if(k==='archer'&&!s.tech.includes('archery')||k==='siege'&&!s.tech.includes('steel')||k==='cavalry'&&!s.tech.includes('cavalry'))return -1;
 return s.tiles.map((t,i)=>({t,i})).filter(({t})=>t.owner===0&&t.building===which&&t.hp>0&&t.buildUntil<=s.tick).sort((a,b)=>s.queue.filter(j=>j.tile===a.i).length-s.queue.filter(j=>j.tile===b.i).length||a.i-b.i)[0]?.i??-1;
}
export function repairFrontier(s:Frontier,i:number):boolean{const d=s.tiles[i];if(s.phase!=='live'||!d||d.owner!==0||!d.building||d.hp<=0||d.hp>=d.maxHp||d.buildUntil>s.tick)return false;const cost={gold:25,food:0,wood:45,ore:15};if(!afford(s,0,cost))return false;spend(s,0,cost);d.hp=Math.min(d.maxHp,d.hp+180);notify(s,'District repaired.');return true;}
export function trainFrontier(s:Frontier,k:UnitKind):boolean{
 if(s.phase!=='live'||!Object.hasOwn(UNITS,k)||s.squads.filter(u=>u.team===0).length+s.queue.filter(j=>j.team===0).length>=20)return false;
 const at=trainer(s,k);if(at<0||!afford(s,0,UNITS[k].cost))return false;const same=s.queue.filter(j=>j.team===0&&j.tile===at);if(same.length>=5)return false;spend(s,0,UNITS[k].cost);const until=Math.max(s.tick,...same.map(j=>j.until))+UNITS[k].seconds*10;s.queue.push({team:0,kind:k,tile:at,until});notify(s,UNITS[k].name+' training.');return true;
}
export function researchFrontier(s:Frontier,k:Tech):boolean{
 if(s.phase!=='live'||!Object.hasOwn(TECHNOLOGIES,k)||s.research||s.tech.includes(k)||!has(s,0,'lab'))return false;
 const r=TECHNOLOGIES[k];if(!r.requires.every(t=>s.tech.includes(t))||!afford(s,0,r.cost))return false;spend(s,0,r.cost);s.research={tech:k,until:s.tick+r.seconds*10};notify(s,r.name+' research started.');return true;
}
export function tradeFrontier(s:Frontier,k:'food'|'wood'|'ore'):boolean{
 if(s.phase!=='live'||!['food','wood','ore'].includes(k)||!has(s,0,'market')||s.wallet[0]![k]<60)return false;s.wallet[0]![k]-=60;earn(s,0,'gold',k==='ore'?105:80);notify(s,'Caravan exchanged '+k+' for gold.');return true;
}
export function buyFrontier(s:Frontier,k:'food'|'wood'|'ore'):boolean{const price=k==='ore'?150:120;if(s.phase!=='live'||!['food','wood','ore'].includes(k)||!has(s,0,'market')||s.wallet[0]!.gold<price)return false;s.wallet[0]!.gold-=price;earn(s,0,k,60);notify(s,'Trade caravan imported '+k+'.');return true;}
export function unitPosition(u:Squad){const a=coord(u.tile);if(u.next<0)return {x:a.x,y:a.y};const b=coord(u.next);return {x:a.x+(b.x-a.x)*u.progress,y:a.y+(b.y-a.y)*u.progress};}
function nearUnit(a:Squad,b:Squad){const x=unitPosition(a),y=unitPosition(b);return Math.hypot(x.x-y.x,x.y-y.y);}
function nearTile(u:Squad,i:number){const a=unitPosition(u),b=coord(i);return Math.hypot(a.x-b.x,a.y-b.y);}
function hitUnit(s:Frontier,u:Squad,amt:number,killer?:Team){u.hp=Math.max(0,u.hp-amt);u.lastHit=s.tick;if(u.hp>0)u.count=Math.min(u.count,Math.ceil(u.hp/UNITS[u.kind].hp));else{u.count=0;if(killer===0&&u.team!==0)s.score+=80;}}
function hitBuilding(s:Frontier,i:number,amt:number,team:Team){const d=s.tiles[i]!;d.hp=Math.max(0,d.hp-amt);d.lastHit=s.tick;if(!d.hp){const was=d.owner,name=d.building?STRUCTURES[d.building].name:'District';if(d.building==='hq'){d.owner=team;notify(s,(team===0?'You conquered ':'Rival conquered ')+name+'!');if(team===0)s.score+=1200;}else{d.owner=team;d.building=null;d.maxHp=0;d.level=0;d.buildUntil=0;if(team===0){s.score+=120;notify(s,name+' destroyed; territory captured.');}}if(was===0&&team!==0)s.score=Math.max(0,s.score-40);}}
function gather(s:Frontier,u:Squad){
 if(u.stance!=='gather'||u.kind!=='worker'||u.gatherTile<0||!u.gatherResource||u.next>=0)return;
 if(u.returning){if(u.tile===u.home){earn(s,u.team,u.gatherResource,u.carry);if(u.team===0)s.score+=u.carry;u.carry=0;u.returning=false;const target=s.tiles[u.gatherTile]!,resource=harvestResource(target);if(resource&&target.deposit>0){u.gatherResource=resource;route(s,u,u.gatherTile);}else{u.stance='guard';u.gatherResource=null;notify(s,'Deposit exhausted. Assign workers to another resource.');}}else route(s,u,u.home);return;}
 if(u.tile!==u.gatherTile){route(s,u,u.gatherTile);return;}
 if(s.tick%5===u.id%5){const d=s.tiles[u.gatherTile]!,n=Math.min(6*u.count,d.deposit,40-u.carry);d.deposit-=n;u.carry+=n;if(u.carry>=40||d.deposit<=0){u.returning=true;route(s,u,u.home);}}
}
function move(s:Frontier,u:Squad){if(u.next<0)return;const speed=UNITS[u.kind].speed*(u.team===0&&s.tech.includes('doctrine')?1.25:1);u.progress+=speed/10;if(u.progress>=1){u.tile=u.next;u.next=u.path.shift()??-1;u.progress=u.next>=0?u.progress-1:0;if(u.kind!=='worker'&&u.stance==='assault'&&s.tiles[u.tile]!.owner!==u.team&&!s.tiles[u.tile]!.building&&!s.squads.some(v=>v.team!==u.team&&v.hp>0&&nearTile(v,u.tile)<1.1)){const was=s.tiles[u.tile]!.owner;s.tiles[u.tile]!.owner=u.team;if(u.team===0&&was>=0){s.score+=20;notify(s,'District '+(u.tile+1)+' reclaimed.');}}if(u.team===0&&u.kind!=='worker'&&s.tiles[u.tile]!.owner===-1&&s.tiles[u.tile]!.building==='village'){s.tiles[u.tile]!.owner=0;s.score+=100;notify(s,'Independent village joined your empire.');}}}
function combat(s:Frontier,u:Squad):boolean{
 if(u.kind==='worker'||u.stance==='march'||u.stance==='gather')return false;const r=UNITS[u.kind],range=r.range;
 const enemy=s.squads.filter(v=>v.team!==u.team&&v.hp>0&&nearUnit(u,v)<=range).sort((a,b)=>nearUnit(u,a)-nearUnit(u,b)||a.id-b.id)[0];
 const target=validIndex(u.target)?s.tiles[u.target]:undefined,building=target&&target.owner>=0&&target.owner!==u.team&&target.building&&target.hp>0&&nearTile(u,u.target)<=range;
 if(!enemy&&!building)return false;
 if(u.cooldown<=s.tick){const bonus=u.team===0?(s.tech.includes('steel')?1.2:1)*(s.tech.includes('doctrine')?1.2:1):1;const damage=Math.max(1,Math.round(r.damage*u.count*bonus));
 const siegeTarget=u.kind==='siege'&&building;u.strikeTile=enemy&&!siegeTarget?enemy.tile:u.target;u.strikeTick=s.tick;if(enemy&&!siegeTarget)hitUnit(s,enemy,damage,u.team);else if(building)hitBuilding(s,u.target,u.kind==='siege'?Math.round(damage*1.4):damage,u.team);u.cooldown=s.tick+r.cooldown;}
 return true;
}
function enemyOrders(s:Frontier,team:1|2){
 const own=s.squads.filter(u=>u.team===team&&u.hp>0);
 if(s.tick%(104-s.difficulty*10)===0&&s.tick>=100&&own.length<2+Math.min(2,s.difficulty)&&s.tiles[s.capitals[team]!]!.owner===team){
  const k:UnitKind=team===1?(s.tick%80===0?'cavalry':'infantry'):(s.tick%120===0?'siege':'archer');
  if(afford(s,team,UNITS[k].cost)){spend(s,team,UNITS[k].cost);makeSquad(s,team,k,s.capitals[team]!);}
 }
 if(s.tick%55===team&&s.tick>60&&s.tiles[s.capitals[team]!]!.owner===team){
  const b:Structure=!has(s,team,'mill')?'mill':!has(s,team,'bank')?'bank':!has(s,team,'farm')?'farm':team===1?'outpost':'tower';
  const nearby=s.tiles.map((t,i)=>({t,i})).find(({t,i})=>!t.building&&t.owner<=-1&&['grass','hill'].includes(t.terrain)&&around(i).some(j=>s.tiles[j]!.owner===team)&&distance(i,s.capitals[team]!)<5);
  if(nearby&&afford(s,team,STRUCTURES[b].cost)){spend(s,team,STRUCTURES[b].cost);setBuilding(s,nearby.i,team,b,s.tick+STRUCTURES[b].seconds*10);}
 }
 if(s.tick<(s.difficulty===1?250:s.difficulty===2?180:120)||s.tick%15!==team)return;
 for(const u of own){if(u.next>=0||u.path.length||u.target>=0&&s.tiles[u.target]?.owner!==team&&s.tiles[u.target]?.owner!==-1&&(s.tiles[u.target]?.hp??0)>0)continue;
  const target=s.tiles.map((t,i)=>({t,i})).filter(({t})=>t.owner!==team&&t.owner!==-1&&t.building&&t.hp>0).sort((a,b)=>distance(u.tile,a.i)-distance(u.tile,b.i)||a.i-b.i)[0];
  if(target&&route(s,u,target.i)){u.stance='assault';u.target=target.i;}
 }
}
export function reveal(s:Frontier){for(let i=0;i<FN;i++){if(s.tiles[i]!.owner===0||around(i).some(j=>s.tiles[j]!.owner===0)||s.squads.some(u=>u.team===0&&u.hp>0&&nearTile(u,i)<=3.1))s.revealed[i]=true;}}
export function stepFrontier(s:Frontier,n=1):void{
 for(let z=0;z<Math.max(0,Math.min(1000,Math.floor(n)))&&s.phase==='live';z++){
  s.tick++;
  if(s.research&&s.tick>=s.research.until){s.tech.push(s.research.tech);notify(s,TECHNOLOGIES[s.research.tech].name+' unlocked.');s.score+=100;s.research=null;}
  for(const j of s.queue.filter(j=>j.until<=s.tick)){if(s.tiles[j.tile]?.owner===j.team&&(s.tiles[j.tile]?.hp??0)>0){makeSquad(s,j.team,j.kind,j.tile);if(j.team===0)notify(s,UNITS[j.kind].name+' ready.');}}s.queue=s.queue.filter(j=>j.until>s.tick);
  if(s.tick%10===0){for(const t of s.tiles){if(t.owner===-1||!t.building||t.hp<=0||t.buildUntil>s.tick)continue;const inc=STRUCTURES[t.building].income;if(inc)for(const k of keys){const v=(inc[k]??0)*t.level*(t.owner===0&&k==='food'&&s.tech.includes('irrigation')?1.35:t.owner===0&&k==='gold'&&s.tech.includes('logistics')?1.3:1);earn(s,t.owner,k,Math.floor(v));}}for(const team of teams){const army=s.squads.filter(u=>u.team===team&&u.kind!=='worker');const upkeep=Math.ceil(army.reduce((n,u)=>n+u.count,0)/4);s.wallet[team]!.food=Math.max(0,s.wallet[team]!.food-upkeep);if(!s.wallet[team]!.food)for(const u of army)hitUnit(s,u,1);}}
  for(const u of s.squads){if(u.hp<=0)continue;gather(s,u);if(!combat(s,u))move(s,u);}
  if(s.tick%8===0){for(let i=0;i<FN;i++){const d=s.tiles[i]!;if(d.building!=='tower'||d.owner===-1||d.hp<=0||d.buildUntil>s.tick)continue;const victim=s.squads.find(u=>u.team!==d.owner&&u.hp>0&&nearTile(u,i)<=3.1);if(victim)hitUnit(s,victim,20*d.level,d.owner);}}
  enemyOrders(s,1);enemyOrders(s,2);s.squads=s.squads.filter(u=>u.hp>0);s.selected=s.selected.filter(id=>s.squads.some(u=>u.id===id&&u.team===0));if(s.tick%5===0)reveal(s);
  if(s.tiles[s.capitals[0]!]!.owner!==0||s.tiles[s.capitals[0]!]!.hp<=0){s.phase='defeat';notify(s,'Your citadel has fallen.');}
  else if(s.capitals.slice(1).every(i=>s.tiles[i]!.owner===0||s.tiles[i]!.hp===0)){s.phase='victory';notify(s,'Empire victorious. Both rival citadels have fallen.');s.score+=2500;}
 }
}
export function decodeFrontier(raw:unknown):Frontier|null{
 if(!raw||typeof raw!=='object')return null;const s=raw as Frontier;
 if(s.version!==1||!whole(s.tick,0,1000000)||!whole(s.seed,0,9999999)||![1,2,3].includes(s.difficulty)||!['live','victory','defeat'].includes(s.phase)||!whole(s.nextId,1)||!whole(s.score)||!Array.isArray(s.tiles)||s.tiles.length!==FN||!Array.isArray(s.capitals)||s.capitals.length!==3||new Set(s.capitals).size!==3||!s.capitals.every(validIndex)||!Array.isArray(s.wallet)||s.wallet.length!==3||!s.wallet.every(w=>w&&keys.every(k=>whole(w[k],0,1000000))))return null;
 if(!s.tiles.every(t=>t&&['grass','forest','ore','river','bridge','hill','berries'].includes(t.terrain)&&[-1,0,1,2].includes(t.owner)&&(t.building===null||Object.hasOwn(STRUCTURES,t.building))&&whole(t.hp,0,3000)&&whole(t.maxHp,t.hp,3000)&&whole(t.level,0,3)&&whole(t.buildUntil,0,1000100)&&whole(t.deposit,0,2000)&&fin(t.lastHit,-1000,1000000)))return null;
 if(!Array.isArray(s.squads)||s.squads.length>40||new Set(s.squads.map(u=>u.id)).size!==s.squads.length||!s.squads.every(u=>u&&whole(u.id,1,s.nextId-1)&&[0,1,2].includes(u.team)&&Object.hasOwn(UNITS,u.kind)&&whole(u.count,1,8)&&fin(u.hp,1,u.count*UNITS[u.kind].hp)&&validIndex(u.tile)&&(u.next===-1||validIndex(u.next))&&fin(u.progress,0,1)&&Array.isArray(u.path)&&u.path.length<=FN&&u.path.every(validIndex)&&['march','assault','guard','gather'].includes(u.stance)&&(u.target===-1||validIndex(u.target))&&whole(u.cooldown,0,1000100)&&fin(u.lastHit,-1000,1000000)&&(u.strikeTile===-1||validIndex(u.strikeTile))&&fin(u.strikeTick,-1000,1000000)&&whole(u.carry,0,40)&&(u.gatherTile===-1||validIndex(u.gatherTile))&&(u.gatherResource===null||keys.includes(u.gatherResource))&&validIndex(u.home)&&typeof u.returning==='boolean'))return null;
 if(!Array.isArray(s.tech)||!s.tech.every(k=>Object.hasOwn(TECHNOLOGIES,k))||new Set(s.tech).size!==s.tech.length||s.research&&(!Object.hasOwn(TECHNOLOGIES,s.research.tech)||!whole(s.research.until,s.tick,1000100))||!Array.isArray(s.queue)||s.queue.length>20||!s.queue.every(j=>j&&[0,1,2].includes(j.team)&&Object.hasOwn(UNITS,j.kind)&&validIndex(j.tile)&&whole(j.until,s.tick,1000100))||!Array.isArray(s.selected)||!s.selected.every(x=>whole(x,1,s.nextId-1))||!Array.isArray(s.revealed)||s.revealed.length!==FN||!s.revealed.every(x=>typeof x==='boolean')||typeof s.notice!=='string'||s.notice.length>300||!Array.isArray(s.history)||s.history.length>8||!s.history.every(x=>typeof x==='string'&&x.length<300))return null;
 return structuredClone(s);
}
