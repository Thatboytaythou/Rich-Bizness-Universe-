/** Deterministic, serializable city economy. UI, rival and battle use the same rules. */
export const WIDTH=8,HEIGHT=6,SIZE=WIDTH*HEIGHT,CAPITAL=20,RIVAL_CAPITAL=11;
export const BUILDINGS={
 hq:{name:'Citadel',cost:0,ore:0,desc:'Capital • taxation & population'},
 bank:{name:'Treasury',cost:180,ore:25,desc:'Gold income'},
 farm:{name:'Granary Farm',cost:120,ore:0,desc:'Food for citizens and troops'},
 mine:{name:'Crystal Mine',cost:160,ore:0,desc:'Ore for construction'},
 barracks:{name:'Barracks',cost:220,ore:55,desc:'Unlocks infantry recruitment'},
 tower:{name:'Watchtower',cost:260,ore:65,desc:'Defends adjacent districts'},
 lab:{name:'Academy',cost:320,ore:60,desc:'Research and energy'},
 mill:{name:'Watermill',cost:145,ore:25,desc:'Boosts nearby farms & food'},
 forge:{name:'Foundry',cost:240,ore:65,desc:'Converts ore into energy; siege units'},
 market:{name:'Trade Port',cost:210,ore:35,desc:'Trade food for gold; trade caravans'},
 outpost:{name:'Stronghold',cost:200,ore:45,desc:'Fortifies territory & cavalry'},
} as const;
export type Building=keyof typeof BUILDINGS|'empty';
export type Construct=Exclude<Building,'empty'|'hq'>;
export type Faction='player'|'enemy'|'neutral';
export type Tile={type:Building;level:number;owner:Faction};
export type Mode='campaign'|'skirmish'|'local'|'online';
export type Resource='gold'|'food'|'ore'|'power';
export type Units={infantry:number;cavalry:number;siege:number};
export type Unit=keyof Units;
export const RESEARCH={
 agriculture:{name:'Irrigation',cost:55,requires:[],desc:'+35% farm food production'},
 logistics:{name:'Trade Routes',cost:65,requires:[],desc:'+30% gold income'},
 metallurgy:{name:'Steelworks',cost:80,requires:[],desc:'+30% ore, unlock siege engines'},
 fortify:{name:'Fortification',cost:90,requires:['metallurgy'],desc:'+40% defensive strength'},
 cavalry:{name:'Mounted Corps',cost:85,requires:['agriculture'],desc:'Unlock cavalry training'},
 command:{name:'Imperial Doctrine',cost:130,requires:['logistics','fortify','cavalry'],desc:'+25% army strength, +1 action'},
} as const;
export type Research=keyof typeof RESEARCH;
export const UNIT_RULES={infantry:{name:'Infantry',gold:45,food:30,ore:0,strength:3},cavalry:{name:'Cavalry',gold:90,food:55,ore:12,strength:6},siege:{name:'Siege engines',gold:120,food:25,ore:65,strength:9}} as const;
export type Tactic='assault'|'flank'|'siege';
export type State={version:2;board:Tile[];gold:number;food:number;ore:number;power:number;army:number;armyPosition:number;units:Units;turn:number;score:number;mode:Mode;difficulty:1|2|3;actions:number;research:Research[];enemyGold:number;enemyArmy:number;phase:'active'|'won'|'lost';capital:number;rivalCapital:number;legacy:boolean;mission:number;history:string[];seed:number};
export type Action={type:'build';tile:number;building:Construct}|{type:'upgrade';tile:number}|{type:'research';skill:Research}|{type:'recruit';unit:Unit}|{type:'attack';tile:number;tactic:Tactic}|{type:'trade';kind:'food'|'ore'}|{type:'fortify';tile:number}|{type:'march';tile:number}|{type:'turn'};
export type Result={ok:boolean;state:State;message:string};
const finite=(n:unknown,low=0,high=9999999):n is number=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=low&&n<=high;
const isKey=<T extends object>(obj:T,key:unknown):key is keyof T=>typeof key==='string'&&Object.hasOwn(obj,key);
const total=(u:Units)=>u.infantry+u.cavalry+u.siege;
const maxActions=(s:State)=>3+(s.research.includes('command')?1:0);
const owns=(s:State,i:number)=>s.board[i]?.owner==='player';
export function adjacent(i:number):number[]{if(!finite(i,0,SIZE-1))return [];const x=i%WIDTH,y=Math.floor(i/WIDTH);return [x>0?i-1:-1,x<WIDTH-1?i+1:-1,y>0?i-WIDTH:-1,y<HEIGHT-1?i+WIDTH:-1].filter(n=>n>=0);}
/** Shortest genuine connected friendly route. No diagonal or hostile teleporting. */
export function armyPath(s:State,target:number):number[]{
 const start=s.armyPosition;if(!owns(s,start)||!owns(s,target))return [];
 const queue:number[][]=[[start]],seen=new Set([start]);
 while(queue.length){const path=queue.shift()!,i=path.at(-1)!;if(i===target)return path;
 for(const j of adjacent(i))if(owns(s,j)&&!seen.has(j)){seen.add(j);queue.push([...path,j]);}}
 return [];
}
export function attackPath(s:State,target:number):number[]{
 const routes=adjacent(target).filter(i=>owns(s,i)).map(i=>armyPath(s,i)).filter(x=>x.length).sort((a,b)=>a.length-b.length||a.at(-1)!-b.at(-1)!);
 return routes[0]?[...routes[0],target]:s.legacy&&adjacent(target).some(i=>owns(s,i))?[adjacent(target).find(i=>owns(s,i))!,target]:[];
}
export function terrain(i:number):'forest'|'ridge'|'river'|'plain'{return [4,5,13,14,22,23,30,31,38,39,46].includes(i)?'river':[0,1,7,8,9,15,16,24,32,40,41,47].includes(i)?'ridge':[2,3,10,17,18,25,26,33,34,42,43].includes(i)?'forest':'plain';}
export function newEmpire(mode:Mode='campaign',difficulty:1|2|3=2):State{
 const board:Tile[]=Array.from({length:SIZE},()=>({type:'empty',level:0,owner:'neutral'}));
 board[CAPITAL]={type:'hq',level:1,owner:'player'};
 board[RIVAL_CAPITAL]={type:'hq',level:difficulty,owner:'enemy'};
 board[12]={type:'bank',level:1,owner:'enemy'};board[19]={type:'barracks',level:1,owner:'enemy'};
 board[3]={type:'farm',level:1,owner:'enemy'};
 if(difficulty>=2)board[10]={type:'tower',level:1,owner:'enemy'};
 if(difficulty===3)board[2]={type:'mine',level:2,owner:'enemy'};
 return {version:2,board,gold:900,food:500,ore:320,power:100,army:4,armyPosition:CAPITAL,units:{infantry:4,cavalry:0,siege:0},turn:1,score:0,mode,difficulty,actions:3,research:[],enemyGold:360,enemyArmy:4+difficulty*2,phase:'active',capital:CAPITAL,rivalCapital:RIVAL_CAPITAL,legacy:false,mission:0,history:['Found your empire. Build around the citadel.'],seed:173+difficulty};
}
export const countType=(s:State,b:Building,owner:Faction='player')=>s.board.reduce((n,t)=>n+(t.owner===owner&&t.type===b?t.level:0),0);
export function economy(s:State){
 const q=(b:Building)=>countType(s,b);
 const bonuses=(b:Building,resource:ReturnType<typeof terrain>)=>s.board.reduce((n,t,i)=>n+(t.owner==='player'&&t.type===b&&terrain(i)===resource?t.level:0),0);
 const water=s.board.reduce((n,t,i)=>n+(t.owner==='player'&&t.type==='farm'&&adjacent(i).some(j=>s.board[j]?.type==='mill'&&owns(s,j))?15*t.level:0),0);
 const gold=Math.floor((65+30*q('hq')+70*q('bank')+55*q('market'))*(s.research.includes('logistics')?1.3:1));
 const food=Math.floor((35+52*q('farm')+18*q('mill')+14*bonuses('farm','forest')+water)*(s.research.includes('agriculture')?1.35:1));
 const ore=Math.floor((20+42*q('mine')+16*bonuses('mine','ridge'))*(s.research.includes('metallurgy')?1.3:1));
 const conversion=Math.min(s.ore+ore,12*q('forge'));
 const power=8+20*q('lab')+Math.floor(conversion*1.5);
 const upkeep=total(s.units)*3+s.units.cavalry*2+s.units.siege*2;
 return {gold,food:food-upkeep,ore:ore-conversion,power,upkeep,foodGross:food,conversion};
}
export const controlled=(s:State,f:Faction)=>s.board.filter(t=>t.owner===f).length;
export const armyStrength=(s:State)=>Math.floor((s.units.infantry*3+s.units.cavalry*6+s.units.siege*9)*(s.research.includes('command')?1.25:1));
export function forecast(s:State,i:number,tactic:Tactic='assault'){
 const t=s.board[i];if(!t||t.owner!=='enemy')return null;
 const border=adjacent(i).filter(j=>owns(s,j)&&(s.legacy||armyPath(s,j).length>0)).length;
 const support=adjacent(i).reduce((n,j)=>n+(s.board[j]?.owner==='enemy'&&s.board[j]?.type==='tower'?(s.board[j]?.level??0)*3:0),0);
 const defense=t.level*(t.type==='hq'?9:t.type==='tower'||t.type==='outpost'?7:5)+s.difficulty*2+support+Math.floor(s.enemyArmy/3)+(terrain(i)==='ridge'?3:0);
 const strength=Math.floor(armyStrength(s)*(tactic==='flank'&&border>=2?1.35:tactic==='siege'&&s.units.siege>0?1.15:1))+(tactic==='siege'&&s.units.siege>0?s.units.siege*3:0);
 const cost=tactic==='assault'?25:tactic==='flank'?35:45;
 const eligible=attackPath(s,i).length>1&&border>0&&(tactic!=='flank'||border>=2)&&(tactic!=='siege'||s.units.siege>0);
 const win=eligible&&strength>=defense;
 return {strength,defense,cost,eligible,win,losses:win?Math.max(1,Math.ceil(defense/15)):Math.max(1,Math.ceil(defense/9)),border};
}
export function objective(s:State){
 if(s.mode!=='campaign')return {name:'Conquer the rival citadel',ready:s.board[s.rivalCapital]?.owner==='player',detail:'Secure territory, raise an army, capture the rival capital.'};
 if(s.mission===0)return {name:'I. Founders’ Dawn',ready:countType(s,'farm')>0&&countType(s,'bank')>0&&countType(s,'mine')>0,detail:'Build a farm, treasury and mine.'};
 if(s.mission===1)return {name:'II. Golden Age',ready:controlled(s,'player')>=8&&s.research.length>=2&&countType(s,'barracks')>0,detail:'Control 8 districts, research 2 technologies and establish barracks.'};
 return {name:'III. Crown of the Realm',ready:s.board[s.rivalCapital]?.owner==='player'&&controlled(s,'player')>=12,detail:'Control 12 districts and capture the rival citadel.'};
}
function addHistory(s:State,t:string){s.history=[t,...s.history].slice(0,6);}
function settle(s:State){s.army=total(s.units);if(s.board[s.capital]?.owner!=='player'||s.food<=0){s.phase='lost';return;}
 if(!owns(s,s.armyPosition))s.armyPosition=s.capital;
 if(s.legacy){if(controlled(s,'enemy')===0&&controlled(s,'player')>=12)s.phase='won';return;}
 if(s.mode==='campaign'){while(s.mission<2&&objective(s).ready){s.mission++;s.score+=300;s.gold+=150;s.power+=30;addHistory(s,'Chapter complete! +150 gold, +30 energy.');}if(s.mission===2&&objective(s).ready)s.phase='won';}
 else if(objective(s).ready)s.phase='won';
}
function removeUnits(s:State,n:number){for(const k of ['infantry','cavalry','siege'] as const){const q=Math.min(n,s.units[k]);s.units[k]-=q;n-=q;if(!n)break;}}
function rival(s:State){
 const income=70+30*countType(s,'bank','enemy')+20*countType(s,'mine','enemy');s.enemyGold=Math.min(999999,s.enemyGold+income);
 if(s.mode==='local'||s.mode==='online')return;
 if(countType(s,'barracks','enemy')>0&&s.enemyGold>=75){s.enemyArmy+=s.difficulty;s.enemyGold-=75;}
 // A contiguous rival frontier prioritizes economic needs and then capital pressure.
 const frontier=s.board.map((t,i)=>({t,i})).filter(({t,i})=>t.owner==='neutral'&&adjacent(i).some(j=>s.board[j]?.owner==='enemy'));
 const rank=(i:number)=>Math.abs(i%WIDTH-s.capital%WIDTH)+Math.abs(Math.floor(i/WIDTH)-Math.floor(s.capital/WIDTH));
 if(frontier.length&&s.enemyGold>=120){
  const choice=frontier.sort((a,b)=>rank(a.i)-rank(b.i)||a.i-b.i)[0]!;
  const type:Construct=countType(s,'farm','enemy')<2?'farm':countType(s,'bank','enemy')<2?'bank':countType(s,'barracks','enemy')<2?'barracks':s.turn%3===0?'tower':'outpost';
  s.board[choice.i]={type,level:1,owner:'enemy'};s.enemyGold-=120;addHistory(s,'Rival expanded with '+BUILDINGS[type].name+'.');
 }
 if(s.turn<4||s.enemyArmy<5)return;
 const targets=s.board.map((t,i)=>({t,i})).filter(({t,i})=>t.owner==='player'&&adjacent(i).some(j=>s.board[j]?.owner==='enemy'));
 const defense=(i:number)=>{const t=s.board[i]!;return t.level*6+(t.type==='hq'?12:0)+adjacent(i).reduce((n,j)=>n+(owns(s,j)&&s.board[j]?.type==='tower'?(s.board[j]?.level??0)*5:0),0)+(s.research.includes('fortify')?5:0)+Math.floor(armyStrength(s)/4);};
 const target=targets.sort((a,b)=>defense(a.i)-defense(b.i)||rank(a.i)-rank(b.i))[0];
 if(target&&s.turn%Math.max(2,5-s.difficulty)===0&&s.enemyArmy*2.4>defense(target.i)){
  // An assault spends troops; defender can prevent capture by upgrading/fortifying adjacent districts.
  s.enemyArmy=Math.max(0,s.enemyArmy-Math.ceil(defense(target.i)/7));if(target.t.level>1){target.t.level--;addHistory(s,'Rival damaged '+BUILDINGS[target.t.type as Construct]?.name+'.');}
  else {target.t.owner='enemy';addHistory(s,'Rival captured district '+(target.i+1)+'.');}
 }else if(s.enemyGold>=125&&s.turn%3===0){const strong=s.board.find(t=>t.owner==='enemy'&&t.type!=='empty'&&t.level<3);if(strong){strong.level++;s.enemyGold-=125;addHistory(s,'Rival upgraded a fortification.');}}
}
function fail(s:State,message:string):Result{return {ok:false,state:s,message};}
export function applyAction(old:State,a:Action):Result{
 if(old.phase!=='active')return fail(old,'This empire has ended.');
 if(a.type!=='turn'&&old.actions<=0)return fail(old,'No orders left. End your turn.');
 const s:State=structuredClone(old);let message='';
 const tile='tile'in a&&finite(a.tile,0,SIZE-1)?s.board[a.tile]:undefined;
 switch(a.type){
 case 'build':{
  if(!tile||!isKey(BUILDINGS,a.building)||!tile||tile.type!=='empty'||tile.owner==='enemy')return fail(old,'Choose an undeveloped neutral district.');
  if(!s.legacy&&!adjacent(a.tile).some(i=>owns(s,i))&&tile.owner!=='player')return fail(old,'Expansion must connect to your territory.');
  const b=BUILDINGS[a.building];if(s.gold<b.cost||s.ore<b.ore)return fail(old,'Insufficient gold or ore.');
  s.gold-=b.cost;s.ore-=b.ore;s.board[a.tile]={type:a.building,level:1,owner:'player'};s.score+=b.cost;message=b.name+' constructed.';break;}
 case 'upgrade':case 'fortify':{
  if(!tile||tile.owner!=='player'||tile.type==='empty'||tile.level>=5)return fail(old,'Select a developed district below level 5.');
  const gold=120*tile.level,ore=35*tile.level;if(s.gold<gold||s.ore<ore)return fail(old,'Insufficient gold or ore.');
  s.gold-=gold;s.ore-=ore;tile.level++;s.score+=gold*2;message=BUILDINGS[tile.type].name+' upgraded to level '+tile.level+'.';break;}
 case 'research':{
  if(!isKey(RESEARCH,a.skill)||s.research.includes(a.skill))return fail(old,'Technology already unlocked or invalid.');
  const r=RESEARCH[a.skill];if(!countType(s,'lab'))return fail(old,'Build an academy to research.');
  if(!r.requires.every(k=>s.research.includes(k)))return fail(old,'Research prerequisites required.');
  if(s.power<r.cost)return fail(old,'Not enough research energy.');
  s.power-=r.cost;s.research.push(a.skill);s.score+=r.cost*4;message=r.name+' unlocked.';break;}
 case 'recruit':{
  if(!isKey(UNIT_RULES,a.unit)||!countType(s,'barracks'))return fail(old,'Build barracks first.');
  if(a.unit==='cavalry'&&(!s.research.includes('cavalry')||!countType(s,'outpost')))return fail(old,'Mounted Corps research and a stronghold required.');
  if(a.unit==='siege'&&(!s.research.includes('metallurgy')||!countType(s,'forge')))return fail(old,'Steelworks research and a foundry required.');
  const r=UNIT_RULES[a.unit];if(s.gold<r.gold||s.food<r.food||s.ore<r.ore)return fail(old,'Insufficient recruitment resources.');
  s.gold-=r.gold;s.food-=r.food;s.ore-=r.ore;s.units[a.unit]+=a.unit==='infantry'?2:1;s.score+=60;message=r.name+' recruited.';break;}
 case 'trade':{
  if(!countType(s,'market'))return fail(old,'Build a trade port first.');
  const resource=a.kind;if((resource!=='food'&&resource!=='ore')||s[resource]<60)return fail(old,'Trade requires 60 surplus resources.');
  s[resource]-=60;s.gold+=resource==='food'?100:145;message='Caravan delivered gold.';break;}
 case 'march':{
  if(!tile||tile.owner!=='player'||!s.army||a.tile===s.armyPosition||armyPath(s,a.tile).length<2)return fail(old,'Choose a reachable owned district for your army.');
  s.armyPosition=a.tile;message='Army marched to district '+(a.tile+1)+'.';break;}
 case 'attack':{
  if(!tile||tile.owner!=='enemy'||!['assault','flank','siege'].includes(a.tactic))return fail(old,'Choose a rival district.');
  const f=forecast(s,a.tile,a.tactic);if(!f?.eligible)return fail(old,'Requires adjacent territory and the selected tactical condition.');
  if(s.food<f.cost||!total(s.units))return fail(old,'Not enough food or troops.');
  s.food-=f.cost;removeUnits(s,f.losses);
  if(f.win){tile.owner='player';s.armyPosition=a.tile;s.enemyArmy=Math.max(0,s.enemyArmy-Math.ceil(f.defense/7));s.score+=550+tile.level*160;message=BUILDINGS[tile.type as Construct].name+' captured!';}
  else {const route=attackPath(s,a.tile);if(route.length>1)s.armyPosition=route[route.length-2]!;s.enemyArmy=Math.max(0,s.enemyArmy-1);message='Attack repelled. Recruit or surround before attacking.';}break;}
 case 'turn':{
  const e=economy(s);for(const k of ['gold','food','ore','power'] as const)s[k]=Math.max(0,Math.min(9999999,s[k]+e[k]));s.turn++;s.actions=maxActions(s);s.score+=Math.max(0,e.gold+e.food+e.ore);rival(s);message='Turn '+s.turn+' • production collected.';break;}
 }
 if(a.type!=='turn')s.actions--;s.seed=(s.seed*48271)%2147483647;addHistory(s,message);settle(s);return {ok:true,state:s,message};
}
/** Old local saves are never overwritten. Recover their exact board and economy into v2. */
export function decodeEmpire(raw:unknown):State|null{
 if(!raw||typeof raw!=='object')return null;const r=raw as Partial<State>;
 if(!Array.isArray(r.board)||r.board.length!==SIZE||!r.board.every(t=>t&&['player','enemy','neutral'].includes(t.owner)&&(t.type==='empty'||isKey(BUILDINGS,t.type))&&finite(t.level,0,5)&&(t.type==='empty'?t.level===0:t.level>=1)))return null;
 for(const k of ['gold','food','ore','power','army','turn','score'] as const)if(!finite(r[k],k==='turn'?1:0))return null;
 const board=r.board.map(t=>({...t}));const capital=board.findIndex(t=>t.type==='hq'&&t.owner==='player');
 if(r.version!==2){
  if(capital<0)return null;
  const s=newEmpire();return {...s,board,gold:r.gold!,food:r.food!,ore:r.ore!,power:r.power!,army:r.army!,units:{infantry:r.army!,cavalry:0,siege:0},turn:r.turn!,score:r.score!,capital,rivalCapital:board.findIndex(t=>t.owner==='enemy'),armyPosition:capital,legacy:true,history:['Recovered your original empire. Your districts and resources are intact.']};
 }
 if(!['campaign','skirmish','local','online'].includes(r.mode??'')||![1,2,3].includes(r.difficulty??0)||!['active','won','lost'].includes(r.phase??'')||!finite(r.capital,0,SIZE-1)||!finite(r.rivalCapital,r.legacy?-1:0,SIZE-1)||typeof r.legacy!=='boolean'||!finite(r.mission,0,2)||!finite(r.actions,0,4)||!finite(r.enemyGold)||!finite(r.enemyArmy)||!finite(r.seed,1,2147483647))return null;
 if(!r.units||!Object.keys(UNIT_RULES).every(k=>finite(r.units?.[k as Unit]))||total(r.units)!==r.army||!Array.isArray(r.research)||!r.research.every(k=>isKey(RESEARCH,k))||new Set(r.research).size!==r.research.length||!Array.isArray(r.history)||r.history.length>6||!r.history.every(x=>typeof x==='string'&&x.length<=300))return null;
 if(r.phase==='active'&&board[r.capital]?.owner!=='player')return null;
 const armyPosition=r.armyPosition===undefined?r.capital:r.armyPosition;
 if(!finite(armyPosition,0,SIZE-1)||(r.phase==='active'&&board[armyPosition]?.owner!=='player'))return null;
 return {...r,armyPosition,board,units:{...r.units},research:[...r.research],history:[...r.history]} as State;
}
