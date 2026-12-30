/** Deterministic virtual sports game: no exercise advice, no real-world fitness reward. */
export type Exercise='squat'|'bench'|'deadlift'|'ropes'|'crown';
export type Control='down'|'up'|'left'|'right'|'rest';
export type Phase='first'|'second'|'rope';
export type Mode='career'|'survival'|'practice'|'local'|'online';
export const STATIONS:ReadonlyArray<{id:Exercise;name:string;subtitle:string;reps:number;seconds:number;load:number}>=Object.freeze([
 {id:'squat',name:'Power Squat',subtitle:'Depth • drive • lockout',reps:4,seconds:32,load:185},
 {id:'bench',name:'Bench Press',subtitle:'Control the descent • press',reps:4,seconds:32,load:135},
 {id:'deadlift',name:'Deadlift',subtitle:'Lift from floor • controlled return',reps:4,seconds:32,load:225},
 {id:'ropes',name:'Battle Ropes',subtitle:'Alternating rhythm • two waves per rep',reps:5,seconds:25,load:0},
 {id:'crown',name:'Crown Circuit',subtitle:'Change stance after each full rep',reps:4,seconds:36,load:265},
]);
export const RIVALS=[{name:'MASON',title:'STEADY TECHNICIAN',color:'#57d3ff',cadence:1.22},{name:'ONYX',title:'POWER SPECIALIST',color:'#a49dff',cadence:.96},{name:'ATLAS',title:'IRON CAPTAIN',color:'#ffae62',cadence:.78}] as const;
export const STEP=1/120;
const clamp=(v:number,min:number,max:number)=>Math.max(min,Math.min(max,v));
const CONTROL_LABEL:Record<Control,string>={down:'LOWER',up:'DRIVE',left:'LEFT WAVE',right:'RIGHT WAVE',rest:'RECOVER'};
const SPECS={squat:{speed:1.03,returnSpeed:.91,cost:7,green:.32},bench:{speed:1.23,returnSpeed:1.05,cost:6,green:.25},deadlift:{speed:.92,returnSpeed:1.11,cost:9,green:.38},ropes:{speed:2.7,returnSpeed:2.7,cost:3,green:.18}} as const;
export type Upgrade='form'|'stamina'|'power'|'crown';
export class IronWorkout{
 mode:Mode;difficulty:number;station=0;totalScore=0;reps=0;totalReps=0;energy=100;form=100;combo=0;bestCombo=0;perfect=0;misses=0;seconds=32;elapsed=0;phase:Phase='first';motion=0;held:Control|null=null;holdTime=0;endpoint=0;ropeSide:'left'|'right'='left';quality=0;firstQuality=0;charge=0;boostReps=0;recoveries=0;rested=0;status='READY';done=false;failed=false;roundReady=false;lastEvent=0;finishedStations=0;stationScores:number[]=[];stationStartScore=0;upgrade:Set<string>;practiceIndex:number;
 constructor(mode:Mode,difficulty=2,upgrades:Iterable<string>=[],practiceIndex=0){this.mode=mode;this.difficulty=clamp(difficulty,1,3);this.upgrade=new Set(upgrades);this.practiceIndex=clamp(Math.floor(practiceIndex),0,4);if(mode==='practice')this.station=this.practiceIndex;this.resetStation();}
 get spec(){return STATIONS[this.station%STATIONS.length]!;}
 get exercise():Exclude<Exercise,'crown'>{if(this.spec.id==='crown')return (['squat','bench','deadlift','ropes'] as const)[this.reps%4]!;return this.spec.id;}
 get target(){return this.spec.reps+(this.mode==='survival'?Math.min(3,Math.floor(this.station/5)):0);}
 get load(){return this.spec.load+(this.spec.load?25*(this.difficulty-1)+10*Math.floor(this.station/5):0);}
 get expected():Control{if(this.exercise==='ropes')return this.ropeSide;if(this.exercise==='deadlift')return this.phase==='first'?'up':'down';return this.phase==='first'?'down':'up';}
 get cue(){return CONTROL_LABEL[this.expected];}
 get limit(){return this.mode==='practice'?1:this.mode==='survival'?60:5;}
 get gold(){const spec=SPECS[this.exercise];return this.motion>=.999&&this.endpoint>=spec.green*.66&&this.endpoint<=spec.green*1.7+(this.upgrade.has('form')?.12:0);}
 get rangePercent(){return this.motion<1?this.motion*76:Math.min(100,76+this.endpoint/SPECS[this.exercise].green*12);}
 get goldBounds(){const green=SPECS[this.exercise].green;return [76+.66*12,Math.min(100,76+(1.7+(this.upgrade.has('form')?.12/green:0))*12)] as const;}
 get position(){if(this.exercise==='ropes')return this.motion;if(this.exercise==='deadlift')return this.phase==='first'?this.motion:1-this.motion;return this.phase==='first'?this.motion:1-this.motion;}
 resetStation(){this.reps=0;this.seconds=this.spec.seconds+(this.difficulty===1?7:this.difficulty===3?-3:0);this.stationStartScore=this.totalScore;this.phase=this.exercise==='ropes'?'rope':'first';this.motion=0;this.held=null;this.holdTime=this.endpoint=0;this.ropeSide='left';this.firstQuality=0;this.roundReady=false;this.status='HOLD '+this.cue;}
 private resetRep(){this.phase=this.exercise==='ropes'?'rope':'first';this.motion=0;this.held=null;this.holdTime=this.endpoint=0;this.ropeSide='left';this.firstQuality=0;}
 press(control:Control){if(this.done||this.roundReady||this.held!==null)return false;
  if(control==='rest'){if(this.motion>0||this.phase==='second'||this.ropeSide==='right'){this.misses++;this.combo=0;this.resetRep();}this.held='rest';this.holdTime=0;this.status='RECOVERING';return true;}
  if(control!==this.expected){this.status='WRONG MOTION · '+this.cue;return false;}
  if(this.energy<5){this.status='ENERGY LOW · RECOVER';return false;}
  this.held=control;this.holdTime=0;this.endpoint=0;this.status='HOLD '+this.cue;return true;}
 cancel(){const resting=this.held==='rest';this.held=null;if(!resting){this.resetRep();this.status='INPUT CANCELLED';}this.holdTime=this.endpoint=0;}
 private judge(){const s=SPECS[this.exercise],target=s.green,window=this.upgrade.has('form')?.12:0;const error=Math.abs(this.endpoint-target);return clamp(1-error/(target*2.2+.18+window),.25,1);}
 release(control:Control){if(this.held!==control)return false;this.held=null;if(control==='rest'){this.status='REST COMPLETE';this.holdTime=0;return true;}
  if(this.done||this.roundReady)return false;
  if(this.motion<.999){this.misses++;this.form=clamp(this.form-8,20,100);this.combo=0;this.resetRep();this.status='SHORT RANGE · NO REP';this.lastEvent++;return false;}
  if(this.endpoint>SPECS[this.exercise].green*3.7+.45){this.misses++;this.form=clamp(this.form-12,20,100);this.combo=0;this.resetRep();this.status='OVERHOLD · NO REP';this.lastEvent++;return false;}
  const q=this.judge();this.quality=q;
  if(this.exercise==='ropes'){if(this.ropeSide==='left'){this.ropeSide='right';this.firstQuality=q;this.motion=this.endpoint=this.holdTime=0;this.status='RIGHT WAVE';return true;}this.completeRep((q+this.firstQuality)/2);return true;}
  if(this.phase==='first'){this.firstQuality=q;this.phase='second';this.motion=this.endpoint=this.holdTime=0;this.status='HOLD '+this.cue;return true;}
  this.completeRep((q+this.firstQuality)/2);return true;
 }
 private completeRep(q:number){this.quality=q;this.reps++;this.totalReps++;this.combo=q>=.8?this.combo+1:0;this.bestCombo=Math.max(this.bestCombo,this.combo);if(q>=.92)this.perfect++;this.form=clamp(this.form+(q-.68)*15,20,100);let points=Math.round(160+q*500+Math.min(8,this.combo)*35+(this.upgrade.has('power')?50:0));if(this.boostReps>0){points=Math.round(points*1.35);this.boostReps--;}this.totalScore+=points;this.charge=clamp(this.charge+Math.round(19*q),0,100);this.lastEvent++;this.resetRep();this.status=q>=.92?'PERFECT REP ✦':q>=.75?'CLEAN REP':'REP COMPLETE';
  if(this.reps>=this.target){this.stationEnd(true);}
 }
 activate(){if(this.done||this.roundReady||this.held||this.motion>0||this.phase==='second'||this.ropeSide==='right'||this.charge<100||this.boostReps>0)return false;this.charge=0;this.boostReps=this.upgrade.has('crown')?4:3;this.status='IRON SURGE · COMPLETE REPS';return true;}
 private stationEnd(passed:boolean){if(this.done||this.roundReady)return;this.held=null;this.stationScores.push(this.totalScore-this.stationStartScore);this.finishedStations++;
  if(!passed){this.failed=true;this.status='TIME EXPIRED';if(this.mode==='survival'){this.done=true;return;}}
  if(this.finishedStations>=this.limit){this.done=true;this.status=passed?'CHAMPIONSHIP COMPLETE':'WORKOUT COMPLETE';return;}
  this.roundReady=true;this.status=passed?'STATION COMPLETE':'STATION TIMEOUT';}
 advance(){if(!this.roundReady||this.done)return false;this.station++;this.energy=clamp(this.energy+22,0,100);this.form=clamp(this.form+5,20,100);this.resetStation();return true;}
 tick(dt:number){if(this.done||this.roundReady||!Number.isFinite(dt)||dt<=0)return;
  dt=Math.min(dt,.1);this.elapsed+=dt;this.seconds=Math.max(0,this.seconds-dt);if(this.seconds===0){this.stationEnd(false);return;}
  if(this.held==='rest'){this.holdTime+=dt;this.energy=clamp(this.energy+dt*(this.upgrade.has('stamina')?17:13),0,100);this.form=clamp(this.form+dt*2,20,100);this.rested+=dt;return;}
  if(!this.held){this.energy=clamp(this.energy+.65*dt,0,100);return;}
  const s=SPECS[this.exercise];this.holdTime+=dt;const speed=(this.phase==='second'?s.returnSpeed:s.speed)*(this.energy<22?.79:1);
  const was=this.motion;this.motion=clamp(this.motion+speed*dt,0,1);if(was>=1)this.endpoint+=dt;
  const drain=s.cost*(this.upgrade.has('stamina')?.83:1)*(1+.09*(this.difficulty-1));
  this.energy=clamp(this.energy-drain*dt,0,100);
  if(this.motion>=1)this.status=this.gold?'RELEASE • GOLD':this.endpoint>s.green*1.7+(this.upgrade.has('form')?.12:0)?'LATE RELEASE':'HOLD THE LOCKOUT';
  if(this.energy===0){this.misses++;this.form=clamp(this.form-10,20,100);this.combo=0;this.resetRep();this.status='FATIGUE · RECOVER';this.lastEvent++;}
 }
}
/** Rival is not a synthetic score clock. It executes the same controls, ranges and energy rules. */
export class IronRival{
 delay=.7;advanceDelay=0;workout:IronWorkout;style:number;constructor(workout:IronWorkout,style=1){this.workout=workout;this.style=style;}
 tick(dt:number){const w=this.workout;if(w.done)return;if(w.roundReady){this.advanceDelay+=dt;if(this.advanceDelay>1.1){w.advance();this.advanceDelay=0;this.delay=.6;}return;}w.tick(dt);
  if(w.held==='rest'){if(w.energy>65||w.holdTime>3){w.release('rest');this.delay=.4;}return;}
  if(w.held){const target=SPECS[w.exercise].green*(this.style===0?1.5:this.style===2?.97:1.18);if(w.motion>=1&&w.endpoint>=target){w.release(w.held);this.delay=(RIVALS[this.style]?.cadence??1)*.25;}return;}
  this.delay-=dt;if(this.delay>0)return;if(w.energy<24&&w.motion===0&&w.phase!=='second'&&w.ropeSide==='left'){w.press('rest');return;}
  if(w.energy<5){w.press('rest');return;}w.press(w.expected);
 }
}
