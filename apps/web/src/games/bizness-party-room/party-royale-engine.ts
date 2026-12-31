export const TILES=['start','cash','event','cash','trap','shop','cash','crown','cash','portal','trap','cash','event','cash','shop','cash','crown','trap','cash','portal','cash','event','cash','trap'] as const;
export const MINI=['Cash Scramble','Portal Tag','Beat Burst','Crown Control','Gem Memory','Skyline Sprint','Treasure Hunt','Color Match','Gem Courier','Meteor Catch','Harbor Hoops','Workshop Rush','Relay Rumble','Twin Shield','Fusion Rhythm','Crown Heist'] as const;
export const WORLDS=[{name:'Crown Island',subtitle:'Tropical treasure trail',offset:0},{name:'Neon Skyline',subtitle:'Midnight rooftop circuit',offset:5},{name:'Frost Kingdom',subtitle:'Snowbound royal expedition',offset:11},{name:'Sunset Harbor',subtitle:'Golden port and island bridges',offset:17}] as const;
export const RULES=['Grab green cash or the bigger gold bonus.','Tag the moving portal before it jumps.','Tap the center when the beat flashes.','Hold the crown when safe; release when danger appears.','Watch the pattern, then tap the same tile when it disappears.','Pick the open lane to dodge the falling obstacle.','Find the treasure under the marked chest.','Match the displayed symbol to its tile.','Move one square at a time to collect gems.','Move your catcher into the meteor lane before impact.','Shoot into the matching hoop when the aim ring turns gold.','Watch three symbols in order, then repeat the pattern.','Tag your relay pad in your part of the cycle. Both partners must complete the same lap.','Match your shield sector before the impact. Both shields must connect.','Strike your assigned beat in sequence. Two perfectly timed strikes create a fusion.','Scout memorizes the key; the raider matches the vault seal. Both must succeed.'] as const;
export const COLORS=['#4cf4a3','#ffcc53','#60c7ff','#fa77cc','#acffb8','#ffeab1','#a0dcff','#f6b1f0'] as const;
export const TEAMS=['Emerald Crew','Golden Crew','Sapphire Crew','Ruby Crew'] as const;
// A server-seeded tournament deck offers different skill tests each cup and
// never repeats a minigame until the pool is exhausted. Tag rounds remain spaced.
export function championshipDeck(seed:number,tag:boolean){let n=seed>>>0;const shuffle=(list:number[])=>{for(let i=list.length-1;i>0;i--){n=(Math.imul(n,1664525)+1013904223)>>>0;const j=n%(i+1);[list[i],list[j]]=[list[j]!,list[i]!]}return list};const solo=shuffle(Array.from({length:12},(_,i)=>i));if(!tag)return solo;const pair=shuffle([12,13,14,15]);return pair.flatMap((k,i)=>[k,solo[i]!]).concat(solo.slice(4))}
export type Seat={name:string;bot:boolean;pos:number;coins:number;crowns:number;boost:boolean;shield:boolean;last:number};
export type Phase='roll'|'shop'|'crown'|'portal'|'minigame'|'results'|'finished';
export type Choice='buy'|'shield'|'warp'|'skip';
export class PartyRoyale {
 seats:Seat[]; round=1; active=0; phase:Phase='roll'; rollValue=0; message='Roll to start your adventure.'; miniSeat=0; miniScores:number[]=[]; miniSeed=0; miniMarks:number[][]=[]; miniOrder?:number[];
 seed:number; turns:number; world:number; relaxed:boolean; teams:boolean; tagMode:boolean;
 constructor(seed:number,turns:number,humans:number,world=0,relaxed=false,teams=false,capacity=4,tagMode=false){this.tagMode=tagMode;this.seed=seed;this.turns=turns;this.world=world;this.relaxed=relaxed;this.teams=teams;if(!WORLDS[world])throw Error('invalid world');if(![5,10,15,20].includes(turns)||!Number.isInteger(humans)||humans<1||humans>capacity||![4,6,8].includes(capacity)||typeof teams!=='boolean')throw Error('invalid party');this.seats=Array.from({length:capacity},(_,i)=>({name:i<humans?'Player '+(i+1):['Ace','Mira','Nova','Vex','Echo','Sol','Luna','Jet'][i]!,bot:i>=humans,pos:0,coins:10,crowns:0,boost:false,shield:false,last:0}));}
 random(){this.seed=(Math.imul(this.seed,1664525)+1013904223)>>>0;return this.seed/4294967296}
 get current(){return this.seats[this.active]!}
 get capacity(){return this.seats.length}
 get crewCount(){return this.capacity/2}
 teamOf(i:number){return i%this.crewCount}
 roleOf(i:number){return Math.floor(i/this.crewCount)}
 get mini(){if(this.miniOrder?.length)return this.miniOrder[(this.round-1)%this.miniOrder.length]!;return this.teams&&(this.capacity>4||this.tagMode)?([12,0,13,8,14,3,15,1,5,6,7,9,10,11,4,2][(this.round-1)%16]??0):(this.round-1)%12}
 get tiles(){return TILES.map((t,i)=>i===0?'start':i===7||i===16?'crown':TILES[1+((i-1+WORLDS[this.world]!.offset)%23)]==='crown'?'cash':TILES[1+((i-1+WORLDS[this.world]!.offset)%23)]!)}
 credit(s:Seat,n:number){s.coins=Math.max(0,s.coins+n)}
 roll(){if(this.phase!=='roll')return false;const s=this.current;this.rollValue=1+Math.floor(this.random()*6)+(s.boost?3:0);s.boost=false;s.pos=(s.pos+this.rollValue)%TILES.length;const t=this.tiles[s.pos];this.message=s.name+' rolled '+this.rollValue+' · '+t!.toUpperCase();switch(t){
 case 'cash':this.credit(s,5);this.message+=' +5 coins';break;
 case 'trap':if(s.shield){s.shield=false;this.message+=' · shield blocked trap!'}else{this.credit(s,-4);this.message+=' −4 coins'}break;
 case 'event':{const n=this.random()<.5?8:-3;this.credit(s,n);this.message+=' '+(n>0?'+':'')+n+' coins';break}
 case 'portal':this.phase='portal';return true;
 case 'shop':this.phase='shop';return true;
 case 'crown':this.phase='crown';return true;
 case 'start':this.credit(s,3);break;
 }this.advance();return true}
 choose(choice:Choice){const s=this.current;if(this.phase==='shop'){if(choice==='buy'){if(s.coins<5||s.boost)return false;this.credit(s,-5);s.boost=true;this.message=s.name+' bought a dice boost.'}else if(choice==='shield'){if(s.coins<4||s.shield)return false;this.credit(s,-4);s.shield=true;this.message=s.name+' equipped a trap shield.'}else if(choice!=='skip')return false;}
 else if(this.phase==='crown'){if(choice==='buy'){if(s.coins<20)return false;this.credit(s,-20);s.crowns++;this.message=s.name+' claimed a Royal Crown!'}else if(choice!=='skip')return false;}
 else if(this.phase==='portal'){if(choice==='warp'){s.pos=(s.pos+4)%TILES.length;this.message=s.name+' took the express bridge · +4 spaces.'}else if(choice==='skip'){this.credit(s,4);this.message=s.name+' took the scenic route · +4 coins.'}else return false;}
 else return false;this.advance();return true}
 purchase(buy:boolean){return this.choose(buy?'buy':'skip')}
 botChoice():Choice{const b=this.current;if(this.phase==='portal'){const distance=(7-b.pos+24)%24;const next=(16-b.pos+24)%24;return Math.min(distance,next)>4?'warp':'skip'}if(this.phase==='crown')return b.coins>=20?'buy':'skip';if(this.phase==='shop'){if(b.coins>=5&&!b.boost)return 'buy';if(b.coins>=4&&!b.shield)return 'shield'}return 'skip'}
 advance(){if(this.active<this.capacity-1){this.active++;this.phase='roll';return}this.phase='minigame';this.miniSeat=0;this.miniScores=[];this.miniMarks=[];this.miniSeed=Math.floor(this.random()*4294967296);this.message=MINI[this.mini]+' · '+(this.teams?'crew scores count together.':'everyone competes.')}
 submitMini(score:number,marks:number[]=[]){if(this.phase!=='minigame'||!Number.isInteger(score)||score<0||score>1200)return false;this.miniScores.push(score);this.miniMarks.push([...new Set(marks)]);this.seats[this.miniSeat]!.last=score;if(++this.miniSeat<this.capacity)return true;
 if(this.teams){const totals=Array.from({length:this.crewCount},(_,i)=>this.mini>=12?200*(this.miniMarks[i]??[]).filter(slot=>this.miniMarks[i+this.crewCount]?.includes(slot)).length:this.miniScores[i]!+this.miniScores[i+this.crewCount]!);const best=Math.max(...totals);for(let i=0;i<this.capacity;i++){const team=this.teamOf(i),rank=totals.filter(x=>x>totals[team]!).length;if(totals[team]!>0&&this.miniScores[i]!>0)this.credit(this.seats[i]!,this.capacity===4&&!this.tagMode?(totals[0]===totals[1]?8:rank===0?12:5):[12,8,5,2][rank]!);if(this.mini>=12)this.seats[i]!.last=totals[team]!/2}const winners=totals.map((x,i)=>x===best?TEAMS[i]:null).filter(Boolean);this.message=best===0?'No crew completed the challenge. No round coins.':winners.length>1?'Crews tied · '+winners.join(' / '):winners[0]+' won the round!'}
 else{const places=this.seats.map((_,i)=>i).sort((a,b)=>this.miniScores[b]!-this.miniScores[a]!||a-b);for(let i=0;i<this.capacity;i++){const rank=places.filter(j=>this.miniScores[j]!>this.miniScores[places[i]!]!).length;if(this.miniScores[places[i]!]!>0)this.credit(this.seats[places[i]!]!,[12,8,4,2,2,2,2,2][rank]!)}this.message=this.miniScores.some(n=>n>0)?MINI[this.mini]+' · round rewards awarded.':'No successful plays. No round coins.'}
 this.phase='results';return true}
 next(){if(this.phase!=='results')return false;if(this.round>=this.turns){this.phase='finished';return true}this.round++;this.active=0;this.phase='roll';this.rollValue=0;this.message='Round '+this.round+' · roll the dice.';return true}
 standings(){return this.seats.map((s,i)=>({...s,i})).sort((a,b)=>b.crowns-a.crowns||b.coins-a.coins||a.i-b.i)}
 crewStandings(){return Array.from({length:this.crewCount},(_,i)=>({i,name:TEAMS[i]!,crowns:this.seats[i]!.crowns+this.seats[i+this.crewCount]!.crowns,coins:this.seats[i]!.coins+this.seats[i+this.crewCount]!.coins,last:this.seats[i]!.last+this.seats[i+this.crewCount]!.last})).sort((a,b)=>b.crowns-a.crowns||b.coins-a.coins||a.i-b.i)}
 winnerSeats(){if(this.phase!=='finished')return [];const ranked=this.teams?this.crewStandings():this.standings();const top=ranked[0]!,second=ranked[1]!;if(top.crowns===second.crowns&&top.coins===second.coins)return [];return this.teams?[top.i,top.i+this.crewCount]:[top.i]}

}
export class MiniTrial{
 elapsed=0;score=0;done=false;hits=0;misses=0;slot=0;pressed=false;target=0;held=false;crownExact=0;position=4;lane=-1;sequence:number[]=[];sequenceStep=0;lastMove=-1;private seed:number;kind:number;duration:number;relaxed:boolean;
 marks:number[]=[]; role:number;
 constructor(kind:number,seed:number,relaxed=false,role=0){if(!MINI[kind])throw Error('invalid challenge');this.kind=kind;this.role=role;this.seed=seed;this.relaxed=relaxed;this.duration=relaxed?18:12;this.newTarget()}
 get period(){return (this.kind>=12?2:this.kind===1?.9:this.kind===4||this.kind===6?2.4:this.kind===5?1.5:this.kind===8?2:this.kind===9?1.5:this.kind===10?1.8:this.kind===11?3:1.2)*(this.relaxed?1.5:1)}
 get progress(){return this.elapsed%this.period/this.period}
 get reveal(){return this.progress<.44}
 get tagTarget(){return (this.target+this.role*4)%9}
 get tagWindow(){const p=this.progress;return this.kind===12?(this.role===0?p<.43:p>=.52&&p<.96):this.kind===13?p>=.45&&p<.96:this.kind===14?Math.abs(p-(this.role===0?.34:.73))<(this.relaxed?.19:.14):p>=.48&&p<.96}
 get tagVisible(){return this.kind===15?this.reveal:this.tagWindow}
 get safeLane(){return this.target%3}
 get symbol(){return this.target%3}
 get choice(){return this.kind===5||this.kind===9||this.kind===10?6+this.safeLane:this.target}
 get perfect(){return Math.abs(this.progress-.5833)<(this.relaxed?.22:.16)}
 get sequenceFlash(){return this.reveal?this.sequence[Math.min(2,Math.floor(this.progress/.44*3))]:undefined}
 get neighbors(){return Array.from({length:9},(_,i)=>i).filter(i=>Math.abs(i%3-this.position%3)+Math.abs(Math.floor(i/3)-Math.floor(this.position/3))===1)}
 random(){this.seed=(Math.imul(this.seed,1664525)+1013904223)>>>0;return this.seed/4294967296}
 newTarget(){this.target=Math.floor(this.random()*9);if(this.kind===8&&this.target===this.position)this.target=(this.target+1)%9;if(this.kind===11){this.sequence=[this.target,Math.floor(this.random()*9),Math.floor(this.random()*9)];this.sequenceStep=0}}
 award(n:number){this.score=Math.min(1200,this.score+n);this.hits++}
 miss(){this.misses++;this.score=Math.max(0,this.score-20)}
 tick(dt:number){if(this.done)return;const end=Math.min(this.duration,this.elapsed+Math.max(0,dt));while(this.elapsed<end-1e-9){const boundary=Math.min(end,(this.slot+1)*this.period);const step=boundary-this.elapsed;if(this.kind===3&&this.held){this.crownExact=Math.max(0,Math.min(1200,this.crownExact+(this.target%2===0?100:-40)*step));this.score=Math.round(this.crownExact)}this.elapsed=boundary;if(this.elapsed+1e-8>=(this.slot+1)*this.period){if(this.kind===9){if(this.lane===this.safeLane)this.award(120);else this.miss()}this.slot++;this.newTarget();this.pressed=false}}if(this.elapsed>=this.duration-1e-8){this.elapsed=this.duration;this.done=true;this.held=false}}
 hold(active:boolean){if(this.kind!==3||this.done)return;this.held=active}
 tap(index:number){
 if(this.kind===3||this.done||!Number.isInteger(index)||index<0||index>8)return false;
 if(this.kind>=12){if(this.pressed||!this.tagWindow)return false;this.pressed=true;if(index!==this.tagTarget){this.miss();return false}this.marks.push(this.slot);this.award(150);return true}
 if(this.kind===8){if(this.elapsed-this.lastMove<.14||!this.neighbors.includes(index))return false;this.lastMove=this.elapsed;this.position=index;if(index===this.target){this.award(100);this.newTarget()}return true}
 if(this.kind===9){if(index<6||this.elapsed-this.lastMove<.1)return false;this.lastMove=this.elapsed;this.lane=index-6;return true}
 if(this.pressed)return false;
 if(this.kind===11){if(this.reveal||this.elapsed-this.lastMove<.13)return false;this.lastMove=this.elapsed;if(index!==this.sequence[this.sequenceStep]){this.miss();this.pressed=true;return false}this.sequenceStep++;if(this.sequenceStep===3){this.award(300);this.pressed=true}return true}
 if(this.kind===10&&!this.perfect)return false;
 this.pressed=true;const beat=this.progress;const ok=this.kind===2?index===4&&Math.abs(beat-.5833)<.18:this.kind===0?index===this.target||index===(this.target+4)%9:this.kind===4||this.kind===6?!this.reveal&&index===this.target:this.kind===5||this.kind===10?index===this.choice:this.kind===7?index%3===this.symbol:index===this.target;
 if(ok)this.award(this.kind===0?(index===this.target?70:110):this.kind===10?150:100);else this.miss();return ok
 }
}
export function botTrialResult(kind:number,seed:number,seat:number,relaxed=false,role=0){const m=new MiniTrial(kind,seed,relaxed,role);let seed2=(seed+seat*12345)>>>0;let last=-1;const skill=(relaxed?[.64,.70,.76,.82]:[.76,.82,.86,.9])[seat%4]!;const chance=()=>{seed2=(Math.imul(seed2,1664525)+1013904223)>>>0;return seed2/4294967296<skill};let crownSlot=-1,crownWillHold=false;for(let i=0;i<Math.ceil(m.duration/.05);i++){
 if(kind===3){if(m.slot!==crownSlot){crownSlot=m.slot;crownWillHold=chance()}m.hold(crownWillHold&&m.target%2===0&&m.progress>.12&&m.progress<.94);}m.tick(.05);if(m.done||kind===3)continue;
 if(kind>=12){if(m.tagWindow&&!m.pressed&&m.slot!==last){last=m.slot;m.tap(chance()?m.tagTarget:(m.tagTarget+1)%9)}continue}
 if(kind===8){if(i%5===0){const target=m.target;const neighbors=m.neighbors.sort((a,b)=>Math.abs(a%3-target%3)+Math.abs(Math.floor(a/3)-Math.floor(target/3))-(Math.abs(b%3-target%3)+Math.abs(Math.floor(b/3)-Math.floor(target/3))));m.tap(neighbors[chance()?0:neighbors.length-1]!)}continue}
 if(kind===9){if(m.slot!==last&&m.progress>.35){last=m.slot;m.tap(6+(chance()?m.safeLane:(m.safeLane+1)%3))}continue}
 if(kind===11){if(!m.reveal&&!m.pressed&&i%4===0)m.tap(chance()?m.sequence[m.sequenceStep]!:(m.sequence[m.sequenceStep]!+1)%9);continue}
 if(m.slot!==last&&m.progress>.57){last=m.slot;if(chance())m.tap(kind===2?4:m.choice);else m.tap(kind===2?3:kind===5||kind===10?6+(m.safeLane+1)%3:(m.target+1)%9)}
 }return {score:m.score,marks:m.marks}}
export function botTrial(kind:number,seed:number,seat:number,relaxed=false){return botTrialResult(kind,seed,seat,relaxed).score}
