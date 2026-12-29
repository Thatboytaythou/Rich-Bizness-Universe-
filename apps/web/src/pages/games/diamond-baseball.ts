export type Side='bat'|'field';
export type Result='ball'|'strike'|'foul'|'single'|'double'|'triple'|'homer'|'out';
export type Match={side:Side;inning:number;innings:number;outs:number;balls:number;strikes:number;bases:number;you:number;rival:number;hits:number;atBats:number;homers:number;catches:number;steals:number;throwOuts:number;strikeouts:number;walks:number;pitches:number;done:boolean;derby:boolean};
export function newMatch(innings=1,derby=false):Match{return {side:'bat',inning:1,innings,outs:0,balls:0,strikes:0,bases:0,you:0,rival:0,hits:0,atBats:0,homers:0,catches:0,steals:0,throwOuts:0,strikeouts:0,walks:0,pitches:0,done:false,derby}}
function runs(m:Match,n:number){if(m.side==='bat')m.you+=n;else m.rival+=n}
function advance(m:Match,n:number){let next=0,scored=0;for(let base=0;base<3;base++)if(m.bases&(1<<base)){if(base+n>=3)scored++;else next|=1<<(base+n)}if(n===4)scored++;else next|=1<<(n-1);m.bases=next;runs(m,scored);return scored}
function walk(m:Match){if(m.bases&1){if(m.bases&2){if(m.bases&4)runs(m,1);m.bases|=4}m.bases|=2}m.bases|=1;if(m.side==='bat')m.walks++}
function endPA(m:Match){m.balls=0;m.strikes=0;if(m.outs===3){m.outs=0;m.bases=0;if(m.side==='bat')m.side='field';else if(m.inning>=m.innings)m.done=true;else {m.inning++;m.side='bat'}}}
export function applyResult(m:Match,result:Result){if(m.done)return; m.pitches++;
 if(m.derby){if(result==='homer'){m.homers++;m.you++;m.hits++}else if(['single','double','triple'].includes(result))m.hits++;m.atBats++;m.done=m.pitches>=10;return}
 const batting=m.side==='bat';
 if(result==='ball'){if(++m.balls>=4){walk(m);endPA(m)}return}
 if(result==='foul'){m.strikes=Math.min(2,m.strikes+1);return}
 if(result==='strike'){if(++m.strikes>=3){m.outs++;if(batting)m.atBats++;else m.strikeouts++;endPA(m)}return}
 if(batting)m.atBats++;
 if(result==='out'){m.outs++;endPA(m);return}
 if(batting){m.hits++;if(result==='homer')m.homers++}
 advance(m,{single:1,double:2,triple:3,homer:4}[result]);endPA(m)
}
export const PITCH_KINDS=['fastball','curve','changeup','slider','sinker','cutter'] as const;
export type PitchKind=typeof PITCH_KINDS[number];
const repertoire:Record<PitchKind,{duration:number;curve:number;drop:number}>={fastball:{duration:1.18,curve:0,drop:0},curve:{duration:1.46,curve:125,drop:42},changeup:{duration:1.72,curve:26,drop:24},slider:{duration:1.30,curve:100,drop:15},sinker:{duration:1.39,curve:45,drop:72},cutter:{duration:1.24,curve:-72,drop:12}};
export function pitchShape(kind:PitchKind){return repertoire[kind]}
export function pitchSpec(index:number,difficulty:number,random=Math.random){const kind=PITCH_KINDS[index%PITCH_KINDS.length]!;const shape=pitchShape(kind),outside=(index%5===4||index%5===1),side=random()<.5?-1:1;return {kind,target:640+side*(outside?145:22+random()*34),duration:shape.duration-(difficulty-1)*.12,curve:side*shape.curve,drop:shape.drop}}
export function pitchPosition(p:{target:number;curve:number;drop?:number},t:number){return{x:640+(p.target-640)*t+p.curve*Math.sin(t*Math.PI),y:230+390*t-(p.drop??0)*Math.sin(t*Math.PI)}}
export function hitQuality(t:number,x:number,batX:number,power:boolean,vision:boolean){return Math.max(0,1-Math.abs(t-1)/(power?.14:.23)) * Math.max(0,1-Math.abs(x-batX)/(vision?120:95))}
export function defensivePitch(aim:number,kind:PitchKind,timing:number,index:number){const target=640+aim*170,accuracy=Math.max(0,1-Math.abs(timing-.6)/.42);const inZone=Math.abs(target-640)<78&&accuracy>.42;const pattern=(index+PITCH_KINDS.indexOf(kind))%4;return {target,inZone,result:(!inZone?'ball':pattern===3?'contact':'strike') as 'ball'|'strike'|'contact'}}
export function stealBase(m:Match,t:number,kind:PitchKind):'safe'|'out'|'unavailable'{
 if(m.done||m.derby||m.side!=='bat'||t<.15||t>.78)return 'unavailable';
 const from=(m.bases&2)&&!(m.bases&4)?1:(m.bases&1)&&!(m.bases&2)?0:-1;
 if(from<0)return 'unavailable';
 m.bases&=~(1<<from);
 const window=kind==='changeup'||kind==='curve'||kind==='sinker' ? .50 : .39;
 if(t<=window&&t>=.22){m.bases|=1<<(from+1);m.steals++;return 'safe'}
 m.outs++;if(m.outs===3)endPA(m);return 'out'
}
export function throwQuality(t:number,distance:number,glove:boolean){return Math.max(0,1-Math.abs(t-.52)/(glove?.32:.24))*Math.max(.35,1-distance/850)}
